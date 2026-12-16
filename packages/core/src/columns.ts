import type { ColumnDef, ResolvedColumn, PinSide } from './types';

export const DEFAULT_COL_WIDTH = 140;
export const DEFAULT_MIN_WIDTH = 48;
export const DEFAULT_MAX_WIDTH = 4000;

/** `a.b.c` 를 따라 파고들어 값을 꺼낸다. 중간이 없으면 undefined. */
export function getPath(obj: any, path: string): unknown {
  if (obj == null) return undefined;
  if (path.indexOf('.') === -1) return obj[path];
  let cur = obj;
  for (const part of path.split('.')) {
    if (cur == null) return undefined;
    cur = cur[part];
  }
  return cur;
}

/** `a.b.c` 자리에 값을 넣는다. 중간 객체는 만들어 준다. */
export function setPath(obj: any, path: string, value: unknown): void {
  if (obj == null) return;
  if (path.indexOf('.') === -1) { obj[path] = value; return; }
  const parts = path.split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    const p = parts[i];
    if (cur[p] == null || typeof cur[p] !== 'object') cur[p] = {};
    cur = cur[p];
  }
  cur[parts[parts.length - 1]] = value;
}

/** 사람이 읽을 머리글을 만든다: `unitPrice` → `Unit Price`, `user.name` → `Name`. */
export function humanize(field: string): string {
  const last = field.split('.').pop() || field;
  return last
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^./, (c) => c.toUpperCase());
}

let autoId = 0;

/**
 * 열 그룹(children)을 **잎 열 목록**으로 편다. 그룹 정보는 잎에 `group` 으로 남긴다.
 * 코어의 나머지는 잎만 다루고, 2단 머리는 렌더러가 `group` 을 보고 그린다.
 */
export function flattenColumns<T>(defs: ColumnDef<T>[], group?: { id: string; header: string }): (ColumnDef<T> & { group?: { id: string; header: string } })[] {
  const out: (ColumnDef<T> & { group?: { id: string; header: string } })[] = [];
  for (const d of defs) {
    if (d.children && d.children.length) {
      const gid = d.id ?? d.field ?? d.header ?? `grp_${++autoId}`;
      out.push(...flattenColumns(d.children, { id: gid, header: d.header ?? gid }));
    } else {
      out.push(group ? { ...d, group } : d);
    }
  }
  return out;
}

/**
 * 열 정의에 기본값을 채우고 **폭을 확정**한다.
 *
 * flex 는 남는 폭을 나눠 갖는다. 남는 폭이 없으면(합이 이미 넘치면) flex 열은
 * 자기 최소폭을 갖는다 — 이때 가로 스크롤이 생긴다. 억지로 줄여서 글자가 뭉개지는
 * 것보다 스크롤이 낫다.
 */
export function resolveColumns<T>(
  defs: ColumnDef<T>[],
  viewportWidth: number,
  overrides?: Map<string, Partial<ResolvedColumn<T>>>,
): ResolvedColumn<T>[] {
  const cols: ResolvedColumn<T>[] = flattenColumns(defs).map((d, i) => {
    const id = d.id ?? d.field ?? `col_${++autoId}`;
    const ov = overrides?.get(id);
    const minWidth = ov?.minWidth ?? d.minWidth ?? DEFAULT_MIN_WIDTH;
    const maxWidth = ov?.maxWidth ?? d.maxWidth ?? DEFAULT_MAX_WIDTH;
    return {
      ...d,
      ...ov,
      id,
      header: ov?.header ?? d.header ?? (d.field ? humanize(d.field) : id),
      width: clamp(ov?.width ?? d.width ?? DEFAULT_COL_WIDTH, minWidth, maxWidth),
      minWidth,
      maxWidth,
      pinned: (ov?.pinned ?? d.pinned ?? null) as PinSide,
      hidden: ov?.hidden ?? d.hidden ?? false,
      sortable: ov?.sortable ?? d.sortable ?? true,
      resizable: ov?.resizable ?? d.resizable ?? true,
      filterable: ov?.filterable ?? d.filterable ?? true,
      type: ov?.type ?? d.type ?? 'text',
      align: ov?.align ?? d.align ?? (((ov?.type ?? d.type) === 'number') ? 'right' : 'left'),
      left: 0,
      index: i,
    } as ResolvedColumn<T>;
  });

  applyFlex(cols, viewportWidth);
  layout(cols);
  return cols;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(v, hi));
}

/** flex 열들이 남는 폭을 비율대로 나눠 갖게 한다. */
export function applyFlex<T>(cols: ResolvedColumn<T>[], viewportWidth: number): void {
  if (!viewportWidth || viewportWidth <= 0) return;
  const shown = cols.filter((c) => !c.hidden);
  const flexCols = shown.filter((c) => (c.flex ?? 0) > 0);
  if (flexCols.length === 0) return;
  const fixed = shown.filter((c) => !((c.flex ?? 0) > 0))
                     .reduce((s, c) => s + c.width, 0);
  const totalFlex = flexCols.reduce((s, c) => s + (c.flex ?? 0), 0);
  let remaining = viewportWidth - fixed;
  if (remaining <= 0) {
    for (const c of flexCols) c.width = c.minWidth;
    return;
  }
  // 마지막 열에 반올림 오차를 몰아 준다(1px 틈이 생기면 눈에 띈다)
  let used = 0;
  flexCols.forEach((c, i) => {
    const share = i === flexCols.length - 1
      ? remaining - used
      : Math.round(remaining * ((c.flex ?? 0) / totalFlex));
    c.width = clamp(share, c.minWidth, c.maxWidth);
    used += c.width;
  });
}

/** 왼쪽 누적 위치를 다시 잰다. 고정 열은 **자기 그룹 안에서** 0부터 쌓인다. */
export function layout<T>(cols: ResolvedColumn<T>[]): void {
  let l = 0, c = 0, r = 0;
  cols.forEach((col, i) => {
    col.index = i;
    if (col.hidden) { col.left = 0; return; }
    if (col.pinned === 'left') { col.left = l; l += col.width; }
    else if (col.pinned === 'right') { col.left = r; r += col.width; }
    else { col.left = c; c += col.width; }
  });
}

export interface ColumnLayout {
  left: number;
  center: number;
  right: number;
  total: number;
}

export function measure<T>(cols: ResolvedColumn<T>[]): ColumnLayout {
  let left = 0, center = 0, right = 0;
  for (const c of cols) {
    if (c.hidden) continue;
    if (c.pinned === 'left') left += c.width;
    else if (c.pinned === 'right') right += c.width;
    else center += c.width;
  }
  return { left, center, right, total: left + center + right };
}
