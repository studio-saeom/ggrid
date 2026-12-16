import type { GridPlugin, GridApiLike, ViewRow, CellValue, ResolvedColumn } from '@ggrid/core';

export interface RowGroupOptions {
  /** 처음에 묶을 열들(순서대로 중첩). */
  groupBy?: string[];
  /** 처음에 펼쳐 둘지(기본 true). */
  expanded?: boolean;
  /** 묶음 줄에 합계 표시(열의 aggregate 설정을 따른다). */
  aggregates?: boolean;
}

/** 합계 계산. 열의 `aggregate` 에 따라. */
export function aggregate(values: CellValue[], how: ResolvedColumn['aggregate']): CellValue {
  if (!how) return undefined;
  if (typeof how === 'function') return how(values);
  const nums = values.map(Number).filter((n) => Number.isFinite(n));
  switch (how) {
    case 'count': return values.length;
    case 'sum': return nums.reduce((a, b) => a + b, 0);
    case 'avg': return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
    case 'min': return nums.length ? Math.min(...nums) : null;
    case 'max': return nums.length ? Math.max(...nums) : null;
  }
  return undefined;
}

/**
 * 행 묶기. 코어의 `group` 단계에 끼어들어 **묶음 줄을 끼워 넣고 접힌 줄을 뺀다.**
 * 상태(어떤 묶음이 접혔는지)는 플러그인이 갖는다. 코어는 ViewRow 에 group 정보만 본다.
 */
export function rowGroupPlugin<T = any>(o: RowGroupOptions = {}): GridPlugin<T> {
  return {
    name: 'row-group',
    version: '0.1.0',
    setup(ctx) {
      const api = ctx.api;
      let groupBy = [...(o.groupBy ?? [])];
      const collapsed = new Set<string>();       // 접힌 묶음 키("col=key/col2=key2")
      const defaultExpanded = o.expanded !== false;

      const transform = (rows: ViewRow<T>[]): ViewRow<T>[] => {
        if (!groupBy.length) return rows;
        const cols = groupBy.map((id) => api.column(id)).filter(Boolean) as ResolvedColumn<T>[];
        if (!cols.length) return rows;
        const out: ViewRow<T>[] = [];
        const build = (items: ViewRow<T>[], depth: number, path: string) => {
          if (depth >= cols.length) { for (const r of items) { r.depth = depth; out.push(r); } return; }
          const col = cols[depth];
          const buckets = new Map<unknown, ViewRow<T>[]>();
          const keys: unknown[] = [];
          for (const r of items) {
            const k = api.getValue(r.data, col, r.sourceIndex);
            const kk = k == null ? null : k;
            if (!buckets.has(kk)) { buckets.set(kk, []); keys.push(kk); }
            buckets.get(kk)!.push(r);
          }
          for (const k of keys) {
            const grp = buckets.get(k)!;
            const key = `${path}${col.id}=${String(k)}/`;
            const expanded = defaultExpanded ? !collapsed.has(key) : collapsed.has(key);
            const aggregates: Record<string, CellValue> = {};
            if (o.aggregates !== false) {
              for (const c of api.columns) if (c.aggregate) aggregates[c.id] = aggregate(grp.map((r) => api.getValue(r.data, c, r.sourceIndex)), c.aggregate);
            }
            out.push({
              kind: 'group', id: `__g:${key}`, data: (grp[0]?.data ?? {}) as T, sourceIndex: -1, index: -1, depth,
              group: { columnId: col.id, key: k, count: grp.length, expanded, aggregates },
            });
            if (expanded) build(grp, depth + 1, key);
          }
        };
        build(rows, 0, '');
        return out;
      };
      ctx.addRowTransform('group', transform, 0);

      const toggle = (row: ViewRow<T>) => {
        if (row.kind !== 'group') return;
        const key = String(row.id).slice(4);
        if (collapsed.has(key)) collapsed.delete(key); else collapsed.add(key);
        api.refresh();
      };
      // 묶음 줄의 ▸/▾ 클릭 — 렌더러가 .gg-group-toggle 에 data-group=index 를 붙인다
      const onClick = (e: Event) => {
        const t = (e.target as HTMLElement).closest?.('.gg-group-toggle') as HTMLElement | null;
        if (!t) return;
        const idx = Number(t.dataset.group);
        const row = api.view[idx];
        if (row) { e.stopPropagation(); toggle(row); }
      };
      const root = api.store.get('rootEl') as HTMLElement | undefined;
      const host: EventTarget | undefined = root ?? (typeof document !== 'undefined' ? document : undefined);
      host?.addEventListener('click', onClick, true);

      api.groupBy = (ids: string[]) => { groupBy = [...ids]; collapsed.clear(); api.refresh(); };
      api.getGroupBy = () => [...groupBy];
      api.toggleGroup = toggle;
      api.expandAllGroups = () => { collapsed.clear(); if (!defaultExpanded) for (const r of api.view) if (r.kind === 'group') collapsed.add(String(r.id).slice(4)); api.refresh(); };
      api.collapseAllGroups = () => {
        collapsed.clear();
        if (defaultExpanded) {
          // 모든 묶음 키를 모으려면 한 번 다 펼친 상태로 훑어야 한다
          const all = transform(api.view.filter((r) => r.kind === 'data'));
          for (const r of all) if (r.kind === 'group') collapsed.add(String(r.id).slice(4));
        }
        api.refresh();
      };

      ctx.addColumnMenuItem({
        id: 'group', order: 500, separatorBefore: true, icon: '⊞',
        hidden: (col) => col.groupable === false,
        label: (col) => (groupBy.includes(col.id) ? api.locale.ungroup : api.locale.group),
        action: (col) => {
          if (groupBy.includes(col.id)) api.groupBy(groupBy.filter((x) => x !== col.id));
          else api.groupBy([...groupBy, col.id]);
        },
      });
      ctx.addColumnMenuItem({ id: 'expandAll', order: 501, hidden: () => !groupBy.length, label: () => api.locale.expandAll, action: () => api.expandAllGroups() });
      ctx.addColumnMenuItem({ id: 'collapseAll', order: 502, hidden: () => !groupBy.length, label: () => api.locale.collapseAll, action: () => api.collapseAllGroups() });

      return () => {
        host?.removeEventListener('click', onClick, true);
        delete api.groupBy; delete api.getGroupBy; delete api.toggleGroup; delete api.expandAllGroups; delete api.collapseAllGroups;
      };
    },
  };
}

export default rowGroupPlugin;
