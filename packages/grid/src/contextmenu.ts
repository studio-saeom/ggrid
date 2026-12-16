import type { GridCore, CellRef, ContextMenuCtx } from '@ggrid/core';
import { h } from './dom';
import { Popup, menuItem, menuSep } from './popup';

/**
 * 셀 오른쪽 클릭 메뉴. 기본 항목(복사·머리글 포함 복사·붙여넣기·비우기·전체 선택)에
 * 플러그인이 붙인 항목(CSV·엑셀 등)을 이어 붙인다.
 */
export class ContextMenu<T> {
  private popup: Popup;
  constructor(private api: GridCore<T>, root: HTMLElement, private hooks: { paste: () => void; clearRange: () => void }) {
    this.popup = new Popup(root);
  }

  open(e: MouseEvent, cell: CellRef | null): void {
    const api = this.api, L = api.locale;
    const vr = cell ? api.view[cell.rowIndex] : undefined;
    const col = cell ? api.column(cell.columnId) : undefined;
    const ctx: ContextMenuCtx<T> = {
      cell, row: vr?.data ?? null, api,
      value: vr && col ? api.getValue(vr.data, col, cell!.rowIndex) : undefined,
    };
    const m = h('div', 'gg-menu');
    const item = (label: string, act: () => void, opts: Parameters<typeof menuItem>[2] = {}) =>
      m.appendChild(menuItem(label, () => { act(); this.popup.close(); }, opts));
    const hasRange = api.selection.ranges.length > 0 || !!api.focus;
    item(L.copy, () => this.copy(false), { icon: '⎘', sub: '⌘C', disabled: !hasRange });
    item(L.copyWithHeaders, () => this.copy(true), { disabled: !hasRange });
    item(L.paste, () => this.hooks.paste(), { sub: '⌘V', disabled: !api.focus });
    item(L.clear, () => this.hooks.clearRange(), { sub: 'Del', disabled: !hasRange });
    m.appendChild(menuSep());
    item(L.selectAll, () => {
      const vis = api.visibleColumns;
      if (api.options.selectionMode === 'row') api.selectAll();
      else if (vis.length && api.rowCount) api.setRange({ from: { rowIndex: 0, columnId: vis[0].id }, to: { rowIndex: api.rowCount - 1, columnId: vis[vis.length - 1].id } });
    }, { sub: '⌘A' });
    if (vr && vr.kind === 'data') {
      item(api.isRowSelected(vr.id) ? L.deselectRow : L.selectRow, () => api.selectRow(vr.id, { toggle: true }));
    }
    const extra = api.contextMenuItems(ctx);
    if (extra.length) {
      m.appendChild(menuSep());
      for (const it of extra) {
        if (it.separatorBefore) m.appendChild(menuSep());
        item(typeof it.label === 'function' ? it.label(ctx) : it.label, () => it.action(ctx), { icon: it.icon, disabled: it.disabled?.(ctx) });
      }
    }
    this.popup.open(m, { x: e.clientX, y: e.clientY }, { minWidth: 200 });
  }

  private copy(withHeader: boolean): void {
    const api = this.api;
    let text = api.rangeToText();
    if (withHeader) {
      const r = api.selection.ranges[0] ?? (api.focus ? { from: api.focus, to: api.focus } : null);
      if (r) {
        const vis = api.visibleColumns;
        const c1 = vis.findIndex((c) => c.id === r.from.columnId), c2 = vis.findIndex((c) => c.id === r.to.columnId);
        text = vis.slice(Math.min(c1, c2), Math.max(c1, c2) + 1).map((c) => c.header).join('\t') + '\n' + text;
      }
    }
    navigator.clipboard?.writeText(text).catch(() => {});
  }

  close(): void { this.popup.close(); }
  get isOpen(): boolean { return this.popup.isOpen; }
}
