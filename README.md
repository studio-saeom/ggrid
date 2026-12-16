# ggrid

**An editable TypeScript data grid for vanilla JavaScript, React, Vue 3, and Svelte.**

Pin the columns that identify each row. Sort, filter, and edit the rest in place. ggrid renders only the rows and columns near the viewport while calculating totals across the full filtered dataset.

[Website](https://grid.saeom.com/en/) · [Documentation](https://grid.saeom.com/en/grid/) · [Examples](https://grid.saeom.com/en/grid/examples/) · [Live demo](https://grid.saeom.com/en/demo/) · [1M rows](https://grid.saeom.com/en/demo/performance/) · [Playground](https://grid.saeom.com/en/playground/) · [API](https://grid.saeom.com/en/api-reference/) · [Downloads](https://grid.saeom.com/en/download/) · [한국어](README.ko.md)

[![Inventory grid showing product names and SKUs, 14-day sales trends, editable stock levels, availability, and totals](docs/inventory.png)](https://grid.saeom.com/en/demo/)

## Quick start

Load the hosted script before creating your grid.

```html
<script src="https://grid.saeom.com/cdn/ggrid.js"></script>
```

### Use a local copy

Save [ggrid.js](https://github.com/studio-saeom/ggrid/raw/refs/heads/main/downloads/ggrid.js) next to an HTML file. The script includes the grid and its styles. Open the file in a browser to try it without a build step.

```html
<!doctype html>
<html lang="en">
  <meta charset="utf-8">
  <title>Stock levels</title>
  <div id="stock" style="height: 260px"></div>
  <script src="./ggrid.js"></script>
  <script>
    const grid = ggrid.createGrid('#stock', {
      locale: ggrid.en,
      getRowId: row => row.sku,
      columns: [
        { field: 'product', header: 'Product', flex: 1 },
        { field: 'stock', header: 'On hand', type: 'number',
          editable: true, aggregate: 'sum' }
      ],
      rows: [
        { sku: 'IO-215', product: 'USB-C hub', stock: 48 },
        { sku: 'LT-508', product: 'Desk lamp', stock: 96 }
      ],
      totals: 'bottom'
    });
  </script>
</html>
```

Click a header to sort. Double-click a quantity to edit it. The total starts at **144**. Edits update the row objects in memory. To persist changes, subscribe to `grid.api.on('editCommit', handler)` and save the updated row using its SKU.

To load styles separately, use [ggrid.umd.js](downloads/ggrid.umd.js) with [style.css](downloads/style.css). Add [csv.umd.js](downloads/csv.umd.js) for CSV import and export.

## Try the examples

Open the [inventory demo](https://grid.saeom.com/en/demo/) in your browser to edit stock without installing anything. Change themes and column options in the [playground](https://grid.saeom.com/en/playground/) and copy the generated HTML. The [usage guide](docs/guide.md) is also available offline.

Download the repository and open [examples/inventory.html](examples/inventory.html) in a browser. Keep the folders together. Both examples work offline without installing dependencies.

1. Search for **Seoul**. The grid shows three products with **20** units available.
2. Double-click **48** in the USB-C hub’s **On hand** column. Enter **80** and press Enter.
3. The status changes to **In stock** and the available total rises to **52**. **Export CSV** downloads the three matching rows.

Open the [virtual scrolling example](examples/large-data.html), select one million rows, and use **Last** to jump to the final row. The example generates the data on your device.

## Frameworks

The adapters share the same [column definitions](packages/core/src/types.ts). Import `@ggrid/grid/style.css` once in your app and give the grid a height. The package names below refer to this pnpm workspace.

| Environment | Entry point | Usage |
| --- | --- | --- |
| JavaScript / TypeScript | [`@ggrid/grid`](packages/grid) | `createGrid(element, { columns, rows })` |
| React | [`@ggrid/react`](packages/react) | `<GGrid columns={columns} rows={rows} />` |
| Vue 3 | [`@ggrid/vue`](packages/vue) | `<GGrid :columns="columns" :rows="rows" />` |
| Svelte | [`@ggrid/svelte`](packages/svelte) | `<div use:ggrid={{ columns, rows }} style="height: 400px"></div>` |

Use [headless mode](packages/headless) to build a custom view. The [core engine](packages/core) runs without a DOM. The [browser renderer](packages/grid/src/grid.ts) adds keyboard navigation, range selection, clipboard support, and undo/redo. [Built-in cell renderers](packages/grid/src/renderers.ts) include sparklines, progress bars, and badges. Use the [English or Korean labels](packages/core/src/locale.ts) or supply your own translations through `locale`.

## Plugins

| Task | Packages |
| --- | --- |
| Load rows on demand, page through results, or cache blocks | [Server data](packages/plugins/server) · [Pagination](packages/plugins/pagination) |
| Group related rows and calculate subtotals | [Row groups](packages/plugins/row-group) · [Trees](packages/plugins/tree) · [Summaries](packages/plugins/summary) |
| Review changes and share the current view | [Edit tracking](packages/plugins/edit-state) · [CSV](packages/plugins/csv) · [Print](packages/plugins/print) |
| Filter by column and show selection counts | [Filter row](packages/plugins/filter-row) · [Status bar](packages/plugins/status-bar) |

## Development and testing

Use Node.js 22 or later and pnpm 9. The build writes each package to its `dist/` directory and refreshes the [browser downloads](downloads).

```sh
git clone https://github.com/studio-saeom/ggrid.git
cd ggrid
pnpm install --frozen-lockfile
pnpm exec playwright install chromium firefox webkit
pnpm run verify
```

`pnpm run verify` checks types, runs unit tests, builds the packages, and runs the [browser tests](scripts/test-browsers.mjs). Chromium, Firefox, and WebKit exercise inventory edits and CSV export. The million-row test jumps to the first, middle, and last rows and checks that the target is in view with fewer than 150 rows mounted at 1280 × 860.

### Build the documentation site

Browse the [visual dictionary](https://grid.saeom.com/en/grid/g-dictionary/), [theme builder](https://grid.saeom.com/en/grid/theme-builder/) and [advanced guide](https://grid.saeom.com/en/grid/advanced/). Try the live [work](https://grid.saeom.com/en/work/calendar/), [editor](https://grid.saeom.com/en/editor/ed-getting-started/) and [design](https://grid.saeom.com/en/design/d-dialog/) examples. Demos for modules outside this repository load from the official site and require a network connection.

Run `pnpm run build:site` to generate the English and Korean [website](https://grid.saeom.com/en/) in `dist/`. Run `pnpm run test:site` to check the examples and documentation links.

## License

The source and browser downloads in this repository are available under the [MIT License](LICENSE).
