# Using ggrid

[Quick start](../README.md#quick-start) · [Examples](../examples/) · [API reference](https://grid.saeom.com/en/api-reference/) · [한국어 가이드](guide.ko.md)

## Choose a browser build

| Files to load | Use |
| --- | --- |
| [ggrid.js](../downloads/ggrid.js) | One script with the default stylesheet included |
| [style.css](../downloads/style.css) and [ggrid.umd.js](../downloads/ggrid.umd.js) | Load the stylesheet independently with a `link` element |
| [csv.umd.js](../downloads/csv.umd.js) | Optional CSV plugin, loaded after either grid build |

Copy the files into your project. Load one grid build per page. The grid fills its container, so give that container a height before creating the grid.

## Set up an editable view

Save this as `index.html` alongside `ggrid.js` and `csv.umd.js`. The SKU identifies each product even when sorting changes its position.

```html
<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Export stock levels</title>
<style>body { background: #0a0d14; color-scheme: dark; }</style>
<div id="products" style="height: 360px"></div>
<button id="export" type="button">Export matching rows</button>
<script src="./ggrid.js"></script>
<script src="./csv.umd.js"></script>
<script>
  const grid = ggrid.createGrid('#products', {
    theme: 'dark',
    locale: ggrid.en,
    columns: [
      { field: 'sku', header: 'SKU', pinned: 'left', width: 130 },
      { field: 'item', header: 'Product', flex: 1 },
      { field: 'stock', header: 'On hand', type: 'number', editable: true, aggregate: 'sum' }
    ],
    getRowId: row => row.sku,
    rows: [
      { sku: 'IO-215', item: 'USB-C hub', stock: 48 },
      { sku: 'LT-508', item: 'Desk lamp', stock: 96 }
    ],
    totals: 'bottom',
    plugins: [ggridCsv.csvPlugin({ filename: 'products', drop: false })]
  });

  document.querySelector('#export').onclick = () => grid.api.exportCsv();
  const unsubscribe = grid.api.on('editCommit', ({ row, cell, oldValue, newValue }) => {
    console.log(row.sku, cell.columnId, oldValue, newValue);
  });
</script>
</html>
```

Double-click a quantity and press Enter to commit it. The grid updates the row object in memory. To keep changes after a refresh, use the edit event to send the updated fields and stable row ID to your application. On teardown, call `unsubscribe()` and `grid.destroy()`.

## Control the current view

Try these calls one at a time in the browser console with the example above.

| Action | Call |
| --- | --- |
| Sort from highest to lowest | `grid.api.setSort([{ columnId: 'stock', dir: 'desc' }])` |
| Keep items with 50 or more units | `grid.api.setFilter({ columnId: 'stock', op: 'gte', value: 50 })` |
| Reset all filters | `grid.api.clearFilters()` |
| Search across columns | `grid.api.setQuickFilter('lamp')` |
| Undo or redo a cell edit | `grid.api.undo()` or `grid.api.redo()` |
| Save the layout, then drag a column header | `const layout = grid.api.getColumnState()` |
| Restore the saved layout | `grid.api.setColumnState(layout)` |
| Switch to the light or dark theme | `grid.setTheme('light')` or `grid.setTheme('dark')` |
| Get CSV text for the current view | `grid.api.toCsv()` |
| Replace the dataset | `grid.setRows([{ sku: 'KB-320', item: 'Keyboard', stock: 12 }])` |
| Scroll to a zero-based row index | `grid.scrollToRow(0, 'start')` |

Try [editing after sorting](https://grid.saeom.com/examples/editing.html) or [saving a column layout](https://grid.saeom.com/examples/column-layout.html). Both examples keep changes in memory until the page reloads.

See the [column and event types](../packages/core/src/types.ts), [grid API](../packages/core/src/grid.ts), and [browser controls](../packages/grid/src/grid.ts). The [inventory example](../examples/inventory.html) also shows computed columns, value validation, badges, and sparklines.

## Build from TypeScript

Follow the [workspace setup](../README.md#development-and-testing). Packages use local workspace dependencies. After a build, each package contains ESM and CommonJS entry points and TypeScript declarations. Import `@ggrid/grid/style.css` once in an application using the grid renderer.

- In [React](../packages/react/src/index.ts), pass an `onEditCommit` callback to `GGrid`.
- In [Vue 3](../packages/vue/src/index.ts), listen for `@edit-commit` and replace the rows array when supplying a new dataset.
- In [Svelte](../packages/svelte/src/index.ts), apply the `ggrid` action to a container with a defined height.
- For a custom renderer, create a [headless instance](../packages/headless/src/index.ts) and subscribe to its state changes.
