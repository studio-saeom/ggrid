export const packages = [
  { name: '@ggrid/core', dir: 'packages/core', umd: 'ggridCore' },
  { name: '@ggrid/grid', dir: 'packages/grid', umd: 'ggrid', css: true, bundleCore: true },
  { name: '@ggrid/react', dir: 'packages/react', external: ['react', 'react-dom'] },
  { name: '@ggrid/vue', dir: 'packages/vue', external: ['vue'] },
  { name: '@ggrid/svelte', dir: 'packages/svelte', external: ['svelte'] },
  { name: '@ggrid/plugin-csv', dir: 'packages/plugins/csv', umd: 'ggridCsv' },
  { name: '@ggrid/plugin-row-group', dir: 'packages/plugins/row-group', umd: 'ggridRowGroup' },
  { name: '@ggrid/plugin-status-bar', dir: 'packages/plugins/status-bar', umd: 'ggridStatusBar' },
  { name: '@ggrid/plugin-pagination', dir: 'packages/plugins/pagination', umd: 'ggridPagination' },
  { name: '@ggrid/plugin-tree', dir: 'packages/plugins/tree', umd: 'ggridTree' },
  { name: '@ggrid/plugin-server', dir: 'packages/plugins/server', umd: 'ggridServer' },
  { name: '@ggrid/plugin-summary', dir: 'packages/plugins/summary', umd: 'ggridSummary' },
  { name: '@ggrid/plugin-filter-row', dir: 'packages/plugins/filter-row', umd: 'ggridFilterRow' },
  { name: '@ggrid/plugin-edit-state', dir: 'packages/plugins/edit-state', umd: 'ggridEditState' },
  { name: '@ggrid/plugin-print', dir: 'packages/plugins/print', umd: 'ggridPrint' },
  { name: '@ggrid/headless', dir: 'packages/headless', umd: 'ggheadless', file: 'headless' },
];

// Browser plugins share the grid instance loaded by the host page.
export function globalShim() {
  return {
    name: 'ggrid-global',
    setup(b) {
      b.onResolve({ filter: /^@ggrid\/(core|grid)$/ }, (a) => ({ path: a.path, namespace: 'gg-global' }));
      b.onLoad({ filter: /.*/, namespace: 'gg-global' }, () => ({
        contents: 'module.exports = (typeof window !== "undefined" && window.ggrid) || (typeof globalThis !== "undefined" && globalThis.ggrid) || {};',
        loader: 'js',
      }));
    },
  };
}
