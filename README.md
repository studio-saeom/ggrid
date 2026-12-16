# ggrid

**An editable TypeScript data grid for JavaScript, React, Vue 3 and Svelte.**

Start with one script tag. Pin identifiers, filter rows and edit cells in place. The grid renders rows and columns near the viewport and calculates totals across every matching row.

[Quick start](#quick-start) · [Run the examples](#try-the-examples) · [Documentation](https://grid.saeom.com/en/grid/) · [Playground](https://grid.saeom.com/en/playground/) · [API](https://grid.saeom.com/en/api-reference/) · [Downloads](https://grid.saeom.com/en/download/) · [한국어](README.ko.md)

[![Open the dark inventory demo to edit stock, explore sales trends and export filtered rows](docs/inventory.png)](https://grid.saeom.com/en/demo/)

[Edit inventory](https://grid.saeom.com/en/demo/) · [Scroll one million rows](https://grid.saeom.com/en/demo/performance/) · [Explore seven workflows](https://grid.saeom.com/en/grid/examples/)

## Quick start

Save this as `index.html` and open it in a browser. [ggrid.js](https://grid.saeom.com/downloads/ggrid.js) includes the grid and its styles.

```html
<!doctype html>
<html lang="en">
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Stock levels</title>
  <style>body { background: #0a0d14; color-scheme: dark; }</style>
  <div id="stock" style="height: 260px"></div>
  <script src="https://grid.saeom.com/cdn/ggrid.js"></script>
  <script>
    const grid = ggrid.createGrid('#stock', {
      theme: 'dark',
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

Double-click **48**, type **80** and press Enter. The total changes from **144 to 176**. Edits update the in-memory rows. See [handling edit events](docs/guide.md) to persist them in your application.

For offline use, put [ggrid.js](downloads/ggrid.js) next to your HTML file and change the script path to `./ggrid.js`. To load CSS separately, use [style.css](downloads/style.css) with [ggrid.umd.js](downloads/ggrid.umd.js). For CSV import and export, load [csv.umd.js](downloads/csv.umd.js) after the grid.

## Try the examples

Follow a demo link to run it, or open the HTML source on GitHub. To run all four offline, unpack the [repository ZIP](https://github.com/studio-saeom/ggrid/archive/refs/heads/main.zip), keep the folders together and open any HTML file in `examples/`.

| Live example | What to try | Source |
| --- | --- | --- |
| [Cell editing and undo](https://grid.saeom.com/examples/editing.html) | Change 2 hours to 6, sort by task, then undo and redo the edit. Watch the task ID. | [HTML](examples/editing.html) |
| [Column layouts](https://grid.saeom.com/examples/column-layout.html) | Resize and move columns. Save the layout, try Compact view and restore your changes. | [HTML](examples/column-layout.html) |
| [Inventory and CSV](https://grid.saeom.com/examples/inventory.html) | Search for Seoul. Change the USB-C hub stock from 48 to 80. The hub has 40 available units after the edit. The filtered total rises from 20 to 52. Export the three matching rows. | [HTML](examples/inventory.html) |
| [Virtual scrolling](https://grid.saeom.com/examples/large-data.html) | Select 1,000,000 rows and choose Last. Your browser generates all rows locally. | [HTML](examples/large-data.html) |

## Explore the live documentation

Browse 101 articles in each language. The examples below run directly in the English and Korean documentation.

| Area | Guides and demos |
| --- | --- |
| Grid | [Cell editors](https://grid.saeom.com/en/grid/editing/) · [Trees](https://grid.saeom.com/en/grid/tree/) · [Server data](https://grid.saeom.com/en/grid/server-side/) · [Theme builder](https://grid.saeom.com/en/grid/theme-builder/) |
| Extensions | [Pivot tables](https://grid.saeom.com/en/grid/pivot/) · [Spreadsheets](https://grid.saeom.com/en/grid/sheet/) · [Charts](https://grid.saeom.com/en/grid/chart/) · [Recipes](https://grid.saeom.com/en/grid/advanced/) |
| Work | [Calendar](https://grid.saeom.com/en/work/calendar/) · [Gantt](https://grid.saeom.com/en/work/gantt/) · [Kanban](https://grid.saeom.com/en/work/kanban/) · [Report builder](https://grid.saeom.com/en/work/report/) |
| Editor | [Rich text](https://grid.saeom.com/en/editor/ed-getting-started/) · [Tables](https://grid.saeom.com/en/editor/ed-table/) · [Markdown](https://grid.saeom.com/en/editor/ed-markdown/) |
| Design | [Buttons](https://grid.saeom.com/en/design/d-button/) · [Inputs](https://grid.saeom.com/en/design/d-input/) · [Dialogs and notifications](https://grid.saeom.com/en/design/d-dialog/) |

This repository includes the MIT grid, headless engine, framework adapters and ten plugins listed below. Extension, Work, Editor and Design demos load separate components from the official site and require an internet connection.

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

Run `pnpm run build:site` to generate the English and Korean pages in `dist/`. Use `pnpm run test:site` to check links and demos. See the [developer guide](docs/guide.md) and [visual dictionary](https://grid.saeom.com/en/grid/g-dictionary/).

## License

The source and browser downloads in this repository are available under the [MIT License](LICENSE).
