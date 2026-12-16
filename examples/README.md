# ggrid examples

[Quick start](../README.md#quick-start) · [Developer guide](../docs/guide.md) · [한국어 실행 방법](../README.ko.md#예제-실행하기) · [한국어 가이드](../docs/guide.ko.md)

Open any HTML file in this directory after extracting the [repository ZIP](https://github.com/studio-saeom/ggrid/archive/refs/heads/main.zip). Keep `examples/` and `downloads/` next to each other. The demos run offline and reload with fresh sample data.

| Run online | Source | Code to look for |
| --- | --- | --- |
| [Cell editing and undo](https://grid.saeom.com/examples/editing.html) | [editing.html](editing.html) | Identify a row after sorting with `getRowId` and track edits with `editCommit`. |
| [Column layouts](https://grid.saeom.com/examples/column-layout.html) | [column-layout.html](column-layout.html) | Save order, widths, visibility and pinned columns with `getColumnState()`, then restore them with `setColumnState()`. |
| [Inventory and CSV](https://grid.saeom.com/examples/inventory.html) | [inventory.html](inventory.html) | Validate stock, compute available units and call `exportCsv()` on the filtered dataset. |
| [Virtual scrolling](https://grid.saeom.com/examples/large-data.html) | [large-data.html](large-data.html) | Generate up to a million rows in the browser and jump to a row with `scrollToRow()`. |

Editing and column layouts share [demo.css](demo.css). For a single-file grid build with its default styles, use [ggrid.js](../downloads/ggrid.js). The inventory example also loads [csv.umd.js](../downloads/csv.umd.js).
