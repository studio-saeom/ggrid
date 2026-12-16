import type { GridPlugin, ViewRow, RowId } from '@ggrid/core';

export interface TreeOptions<T> {
  /** 자식 배열이 든 키(기본 'children'). 또는 함수. */
  children?: string | ((row: T) => T[] | undefined);
  /** 처음에 펼쳐 둘 깊이(기본 0 = 접힘, -1 = 전부). */
  expandDepth?: number;
}

/**
 * 트리 데이터. 원본 rows 는 **뿌리만** 넘기고, 자식은 각 행의 `children` 에 둔다.
 * 코어의 group 단계에서 뿌리 → 자식을 깊이 우선으로 펴고, 접힌 것은 뺀다.
 * 정렬·거르기는 뿌리에만 적용된다(자식까지 걸러야 하면 서버나 앱에서 먼저 잘라 넘긴다).
 */
export function treePlugin<T = any>(o: TreeOptions<T> = {}): GridPlugin<T> {
  return {
    name: 'tree',
    version: '0.1.0',
    setup(ctx) {
      const api = ctx.api;
      const kids = (r: T): T[] | undefined => typeof o.children === 'function' ? o.children(r) : ((r as any)[o.children ?? 'children'] as T[] | undefined);
      const expanded = new Set<RowId>();
      const depthDefault = o.expandDepth ?? 0;
      let seeded = false;
      const idOf = (r: T, i: number) => (api.options.getRowId ? api.options.getRowId(r, i) : (r as any).id ?? i);

      ctx.addRowTransform('group', (rows: ViewRow<T>[]) => {
        if (!seeded) {
          seeded = true;
          if (depthDefault !== 0) {
            const walk = (list: T[], d: number) => { for (const r of list) { const c = kids(r); if (c?.length && (depthDefault < 0 || d < depthDefault)) { expanded.add(idOf(r, -1)); walk(c, d + 1); } } };
            walk(rows.map((r) => r.data), 0);
          }
        }
        const out: ViewRow<T>[] = [];
        const push = (data: T, depth: number, sourceIndex: number) => {
          const c = kids(data);
          const id = idOf(data, sourceIndex);
          const isOpen = expanded.has(id);
          const vr: ViewRow<T> & { tree?: unknown } = { kind: 'data', id, data, sourceIndex, index: -1, depth };
          vr.tree = { hasChildren: !!c?.length, expanded: isOpen };
          out.push(vr);
          if (c?.length && isOpen) c.forEach((ch, j) => push(ch, depth + 1, -1 - j));
        };
        for (const r of rows) push(r.data, 0, r.sourceIndex);
        return out;
      }, -10);                                   // 페이지 나누기(1000) 보다 먼저

      const toggle = (id: RowId) => { if (expanded.has(id)) expanded.delete(id); else expanded.add(id); api.refresh(); };
      const onClick = (e: Event) => {
        const t = (e.target as HTMLElement).closest?.('[data-tree]') as HTMLElement | null;
        if (!t) return;
        const row = api.view[Number(t.dataset.tree)];
        if (row) { e.stopPropagation(); toggle(row.id); }
      };
      const root = api.store.get('rootEl') as HTMLElement | undefined;
      root?.addEventListener('click', onClick, true);
      api.toggleTreeRow = toggle;
      api.expandAllTree = () => { const walk = (list: T[]) => { for (const r of list) { const c = kids(r); if (c?.length) { expanded.add(idOf(r, -1)); walk(c); } } }; walk(api.sourceRows); api.refresh(); };
      api.collapseAllTree = () => { expanded.clear(); api.refresh(); };
      ctx.addContextMenuItem({ id: 'tree-expand', order: 700, separatorBefore: true, label: api.locale.expandAll, action: () => api.expandAllTree() });
      ctx.addContextMenuItem({ id: 'tree-collapse', order: 701, label: api.locale.collapseAll, action: () => api.collapseAllTree() });
      return () => { root?.removeEventListener('click', onClick, true); delete api.toggleTreeRow; delete api.expandAllTree; delete api.collapseAllTree; };
    },
  };
}

export default treePlugin;
