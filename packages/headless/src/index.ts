/**
 * **헤드리스 표** — 화면은 쓰는 쪽이 그린다.
 *
 * 우리 렌더러가 주는 모양이 맘에 안 드는 자리가 있다. 디자인 시스템이 이미 있거나,
 * Tailwind 로 다 짜 놨거나, 표가 아니라 카드로 보여 주고 싶은 경우다. 그때 필요한 것은
 * **계산**이지 DOM 이 아니다 — 정렬·거르기·편집·되돌리기·단축키.
 *
 * 🔴 여기에는 `document` 가 한 줄도 없다. 서버에서 돌려도 되고, React Native 에서 써도 된다.
 *    (클립보드처럼 브라우저가 있어야 하는 것은 **글자를 주고받는 함수**로만 둔다.)
 * ⚠️ 상태는 **한 덩이(snapshot)** 로 준다. 조각조각 구독하게 만들면 쓰는 쪽이 무엇이 바뀌었는지
 *    추적하다 시간을 다 쓴다. React 는 `useSyncExternalStore(subscribe, snapshot)` 한 줄이면 된다.
 */
import { GridCore, type ColumnDef, type CellValue, type SortSpec, type FilterSpec, type ResolvedColumn } from '@ggrid/core';

export interface HeadlessOptions<T> {
  columns: ColumnDef<T>[];
  rows: T[];
  getRowId?: (row: T) => string | number;
  /** 처음 정렬·거르기. */
  sort?: SortSpec[];
  filters?: FilterSpec[];
  /** 셀을 고칠 때마다. 서버로 보내는 자리. */
  onEdit?: (change: { rowId: string | number; columnId: string; value: CellValue; row: T }) => void;
}

/** 화면 하나를 그리는 데 필요한 전부. 바뀔 때마다 **새 객체**로 온다(비교가 쉽다). */
export interface Snapshot<T> {
  columns: { id: string; header: string; type?: string; align?: string; sortable: boolean; editable: boolean }[];
  rows: { id: string | number; index: number; data: T; cells: { columnId: string; value: CellValue; text: string }[] }[];
  sort: SortSpec[];
  filters: FilterSpec[];
  quickFilter: string;
  /** 지금 커서가 놓인 칸. */
  focus: { rowIndex: number; columnId: string } | null;
  editing: { rowIndex: number; columnId: string; value: CellValue } | null;
  canUndo: boolean;
  canRedo: boolean;
  /** 거르기 전 줄 수와 거른 뒤 줄 수 — "1,203 중 84" 를 보여 줄 때. */
  total: number;
  shown: number;
  version: number;
}

export interface Headless<T> {
  /** 바뀔 때 부른다. 돌려주는 함수로 끊는다. */
  subscribe(fn: () => void): () => void;
  /** 지금 상태. **같은 상태면 같은 객체**를 돌려준다(React 가 무한히 다시 그리지 않게). */
  snapshot(): Snapshot<T>;

  setRows(rows: T[]): void;
  setColumns(columns: ColumnDef<T>[]): void;
  toggleSort(columnId: string, multi?: boolean): void;
  setFilters(filters: FilterSpec[]): void;
  setQuickFilter(text: string): void;

  focus(rowIndex: number, columnId: string): void;
  moveFocus(dRow: number, dCol: number): void;
  beginEdit(rowIndex?: number, columnId?: string): void;
  setEditValue(value: CellValue): void;
  commitEdit(): void;
  cancelEdit(): void;

  undo(): void;
  redo(): void;

  /**
   * 표준 단축키 한 벌. 눌린 키를 그대로 넘기면 **처리했는지** 돌려준다.
   * 처리했으면 쓰는 쪽이 `preventDefault()` 를 부르면 된다.
   */
  handleKey(e: KeyLike): boolean;

  /** 고른 칸(또는 focus 한 칸)을 탭으로 나뉜 글자로 — 클립보드에 넣을 값. */
  copyText(): string;
  /** 탭으로 나뉜 글자를 지금 자리부터 붙인다. 바꾼 칸 수를 돌려준다. */
  pasteText(text: string): number;

  /** 밑에 깔린 코어. 플러그인이나 고급 계산이 필요할 때. */
  readonly core: GridCore<T>;
  destroy(): void;
}

/** 키 이벤트에서 우리가 보는 것만. `KeyboardEvent` 를 그대로 넘겨도 된다. */
export interface KeyLike {
  key: string;
  shiftKey?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
}

export function createHeadless<T = any>(o: HeadlessOptions<T>): Headless<T> {
  const core = new GridCore<T>({
    columns: o.columns as any, rows: o.rows, getRowId: o.getRowId as any,
  } as any);
  if (o.sort) core.setSort(o.sort);
  if (o.filters) core.setFilters(o.filters);

  const subs = new Set<() => void>();
  let version = 0;
  let snap: Snapshot<T> | null = null;
  let focusCell: { rowIndex: number; columnId: string } | null = null;
  let editing: { rowIndex: number; columnId: string; value: CellValue } | null = null;

  /**
   * 🔴 스냅샷은 **바뀌었을 때만** 새로 만든다. 매번 만들면 React 가 끝없이 다시 그린다.
   * ⚠️ 한 번 고치면 코어는 이벤트를 **여러 번** 낸다(filterChanged + invalidate …).
   *    그때마다 알리면 쓰는 쪽이 한 번 바뀐 것을 두세 번 그린다 — 한 틱으로 모아서 한 번만 알린다.
   */
  let pending = false;
  const bump = () => {
    version++;
    snap = null;
    if (pending) return;
    pending = true;
    queueMicrotask(() => { pending = false; for (const fn of subs) fn(); });
  };

  const offs = [
    core.on('invalidate', bump),
    core.on('sortChanged', bump),
    core.on('filterChanged', bump),
    core.on('columnsChanged', bump),
  ];

  const colInfo = (c: ResolvedColumn<T>) => ({
    id: c.id, header: String(c.header ?? c.field ?? c.id),
    type: c.type, align: c.align,
    sortable: c.sortable !== false,
    editable: !!c.editable,
  });

  function build(): Snapshot<T> {
    const cols = core.visibleColumns;
    const view = core.view;
    const rows = [];
    for (let i = 0; i < view.length; i++) {
      const vr = view[i];
      if (vr.kind !== 'data') continue;     // 묶음 머리 줄은 헤드리스에서는 안 준다
      const cells = cols.map((c) => {
        const value = core.getValue(vr.data, c, i);
        return { columnId: c.id, value, text: core.format(value, c, vr.data, i) };
      });
      rows.push({ id: vr.id, index: i, data: vr.data, cells });
    }
    return {
      columns: cols.map(colInfo),
      rows,
      sort: core.sort,
      filters: core.filters,
      quickFilter: core.quickFilter,
      focus: focusCell,
      editing,
      canUndo: core.canUndo,
      canRedo: core.canRedo,
      total: core.sourceRows.length,
      shown: rows.length,
      version,
    };
  }

  const colIds = () => core.visibleColumns.map((c) => c.id);
  const colAt = (id: string) => core.visibleColumns.find((c) => c.id === id);

  const api: Headless<T> = {
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
    snapshot() { if (!snap) snap = build(); return snap; },

    setRows(rows) { core.setRows(rows); bump(); },
    setColumns(columns) { core.setColumns(columns as any); bump(); },
    toggleSort(columnId, multi) { core.toggleSort(columnId, multi); },
    setFilters(filters) { core.setFilters(filters); },
    setQuickFilter(text) { core.setQuickFilter(text); },

    focus(rowIndex, columnId) { focusCell = { rowIndex, columnId }; bump(); },
    moveFocus(dRow, dCol) {
      const ids = colIds();
      const rows = api.snapshot().rows;
      if (!rows.length || !ids.length) return;
      const cur = focusCell ?? { rowIndex: rows[0].index, columnId: ids[0] };
      const ri = Math.max(0, Math.min(rows.length - 1, rows.findIndex((r) => r.index === cur.rowIndex) + dRow));
      const ci = Math.max(0, Math.min(ids.length - 1, ids.indexOf(cur.columnId) + dCol));
      focusCell = { rowIndex: rows[ri].index, columnId: ids[ci] };
      bump();
    },

    beginEdit(rowIndex, columnId) {
      const at = rowIndex != null && columnId ? { rowIndex, columnId } : focusCell;
      if (!at) return;
      const col = colAt(at.columnId);
      if (!col?.editable) return;
      const vr = core.view[at.rowIndex];
      if (!vr || vr.kind !== 'data') return;
      editing = { ...at, value: core.getValue(vr.data, col, at.rowIndex) };
      bump();
    },
    /**
     * 🔴 **여기서는 안 알린다.** 글자를 칠 때마다 알리면 쓰는 쪽이 화면을 다시 그리고,
     *    그러면 방금 치던 **입력 칸이 통째로 새로 생겨 커서를 잃는다**(실측: 다섯 글자를 쳤는데
     *    한 글자만 들어갔다). 치는 동안 값은 입력 칸이 들고 있고, 넣을 때 읽으면 된다.
     */
    setEditValue(value) { if (editing) { editing = { ...editing, value }; snap = null; } },
    commitEdit() {
      if (!editing) return;
      const { rowIndex, columnId, value } = editing;
      editing = null;
      if (core.setValue(rowIndex, columnId, value)) {
        const vr = core.view[rowIndex];
        if (vr && vr.kind === 'data') o.onEdit?.({ rowId: vr.id, columnId, value, row: vr.data });
      }
      bump();
    },
    cancelEdit() { editing = null; bump(); },

    undo() { core.undo(); bump(); },
    redo() { core.redo(); bump(); },

    handleKey(e) {
      const mod = e.ctrlKey || e.metaKey;
      if (editing) {
        if (e.key === 'Escape') { api.cancelEdit(); return true; }
        if (e.key === 'Enter') { api.commitEdit(); api.moveFocus(1, 0); return true; }
        if (e.key === 'Tab') { api.commitEdit(); api.moveFocus(0, e.shiftKey ? -1 : 1); return true; }
        return false;      // 글자는 입력 칸이 받는다
      }
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) { api.undo(); return true; }
      if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) { api.redo(); return true; }
      switch (e.key) {
        case 'ArrowUp': api.moveFocus(-1, 0); return true;
        case 'ArrowDown': api.moveFocus(1, 0); return true;
        case 'ArrowLeft': api.moveFocus(0, -1); return true;
        case 'ArrowRight': api.moveFocus(0, 1); return true;
        case 'Tab': api.moveFocus(0, e.shiftKey ? -1 : 1); return true;
        case 'Enter': case 'F2': api.beginEdit(); return true;
        // ⚠️ Delete 는 **고칠 수 있는 칸에서만** 지운다 — 아니면 남의 데이터를 조용히 날린다
        case 'Delete': case 'Backspace': {
          if (!focusCell) return false;
          if (!colAt(focusCell.columnId)?.editable) return false;
          core.setValue(focusCell.rowIndex, focusCell.columnId, null);
          bump();
          return true;
        }
        case 'Home': api.moveFocus(0, -9999); return true;
        case 'End': api.moveFocus(0, 9999); return true;
        case 'PageUp': api.moveFocus(-20, 0); return true;
        case 'PageDown': api.moveFocus(20, 0); return true;
        default: return false;
      }
    },

    copyText() {
      const s = api.snapshot();
      if (!focusCell) return '';
      const row = s.rows.find((r) => r.index === focusCell!.rowIndex);
      const cell = row?.cells.find((c) => c.columnId === focusCell!.columnId);
      return cell?.text ?? '';
    },
    pasteText(text) {
      if (!focusCell) return 0;
      const ids = colIds();
      const s = api.snapshot();
      const r0 = s.rows.findIndex((r) => r.index === focusCell!.rowIndex);
      const c0 = ids.indexOf(focusCell.columnId);
      if (r0 < 0 || c0 < 0) return 0;
      let n = 0;
      const lines = text.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n');
      lines.forEach((line, dr) => {
        line.split('\t').forEach((cellText, dc) => {
          const row = s.rows[r0 + dr];
          const id = ids[c0 + dc];
          if (!row || !id || !colAt(id)?.editable) return;
          // 🔴 글자를 그대로 넣지 않는다 — 숫자 열에 "1,234" 가 글자로 들어가면 정렬이 무너진다
          const col = colAt(id)!;
          const value = col.type === 'number' ? Number(cellText.replace(/,/g, '')) : cellText;
          if (core.setValue(row.index, id, value as CellValue)) n++;
        });
      });
      bump();
      return n;
    },

    get core() { return core; },
    destroy() { for (const off of offs) off(); subs.clear(); core.destroy?.(); },
  };
  return api;
}
