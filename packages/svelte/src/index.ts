import { Grid, type GridUIOptions } from '@ggrid/grid';

/**
 * Svelte 액션. `<div use:ggrid={{ columns, rows }} style="height:400px" />`.
 * 액션으로 만든 이유: .svelte 파일은 컴파일러 버전에 묶이는데, 액션은 순수 함수라
 * Svelte 3·4·5 어디서든 그대로 돈다. 이벤트는 `on:ggrid:cellClick` 처럼 CustomEvent 로 올린다.
 */
export function ggrid<T = any>(node: HTMLElement, options: GridUIOptions<T>) {
  let grid = new Grid<T>(node, options);
  const forward = () => {
    for (const ev of ['cellClick', 'cellDblClick', 'rowClick', 'selectionChanged', 'sortChanged', 'filterChanged', 'editCommit', 'columnsChanged'] as const) {
      grid.api.on(ev, (p) => node.dispatchEvent(new CustomEvent(`ggrid:${ev}`, { detail: p, bubbles: true })));
    }
  };
  forward();
  return {
    update(next: GridUIOptions<T>) {
      if (next.rows && next.rows !== options.rows) grid.setRows(next.rows);
      if (next.columns !== options.columns) grid.setColumns(next.columns);
      if (next.theme && next.theme !== options.theme) grid.setTheme(next.theme);
      if (next.quickFilter !== options.quickFilter) grid.api.setQuickFilter(next.quickFilter ?? '');
      options = next;
    },
    destroy() { grid.destroy(); },
  };
}

/** 액션 밖에서 api 가 필요하면 요소에서 꺼낸다. */
export function getGrid<T = any>(node: HTMLElement): Grid<T> | null {
  const root = node.querySelector('.gg-root') as any;
  return root?.__ggrid ?? null;
}

export default ggrid;
export * from '@ggrid/grid';
