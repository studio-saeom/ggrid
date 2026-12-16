import type { GridCore, ToolPanel } from '@ggrid/core';
import { h } from './dom';

export interface SideBarOptions { panels?: string[]; open?: string | false; width?: number; }

/**
 * 오른쪽 도구 패널. 세로 탭(열·필터·플러그인이 붙인 것)을 눌러 펼치고, 다시 누르면 접힌다.
 * 기본 패널:
 *   열  — 검색, 보이기 체크, 고정, 순서(▲▼)
 *   필터 — 걸려 있는 필터 목록과 해제
 */
export class SideBar<T> {
  el: HTMLElement;
  private tabs: HTMLElement;
  private body: HTMLElement;
  private cur: string | false;
  private cleanup: (() => void) | void = undefined;
  private offs: (() => void)[] = [];

  constructor(private api: GridCore<T>, private opts: SideBarOptions) {
    this.el = h('aside', 'gg-sidebar');
    this.body = h('div', 'gg-sidebar-body');
    this.tabs = h('div', 'gg-sidebar-tabs');
    this.el.appendChild(this.body);
    this.el.appendChild(this.tabs);
    this.el.style.setProperty('--gg-sidebar-w', `${opts.width ?? 260}px`);
    this.cur = opts.open ?? false;
    // 플러그인은 사이드바보다 **뒤에** 걸린다 → `open: 'pivot'` 은 이 시점에 패널이 없다.
    // 그래서 패널 목록이 바뀌면 탭과 본문을 다시 그려 뒤늦게 온 패널을 연다.
    this.offs.push(api.on('stateChanged', ({ reason }) => { if (reason === 'toolPanels') { this.renderTabs(); this.renderBody(); } }));
    this.offs.push(api.on('columnsChanged', () => { if (this.cur === 'columns') this.renderBody(); }));
    this.offs.push(api.on('filterChanged', () => { if (this.cur === 'filters') this.renderBody(); this.renderTabs(); }));
    this.renderTabs();
    this.renderBody();
  }

  private panels(): ToolPanel<T>[] {
    const api = this.api;
    const builtin: ToolPanel<T>[] = [
      { id: 'columns', title: api.locale.columns, icon: '☰', order: 10, render: (el) => this.renderColumns(el) },
      { id: 'filters', title: api.locale.filter, icon: '⛉', order: 20, render: (el) => this.renderFilters(el) },
    ];
    const all = [...builtin, ...api.toolPanels].sort((a, b) => (a.order ?? 100) - (b.order ?? 100));
    return this.opts.panels ? all.filter((p) => this.opts.panels!.includes(p.id)) : all;
  }

  private renderTabs(): void {
    this.tabs.replaceChildren();
    for (const p of this.panels()) {
      const b = h('button', 'gg-sidebar-tab' + (this.cur === p.id ? ' gg-on' : ''), { type: 'button', title: p.title });
      b.appendChild(h('span', 'gg-sidebar-tab-icon', { text: p.icon ?? '•' }));
      b.appendChild(h('span', 'gg-sidebar-tab-text', { text: p.title }));
      if (p.id === 'filters' && this.api.filters.length) b.appendChild(h('span', 'gg-sidebar-badge', { text: String(this.api.filters.length) }));
      b.onclick = () => this.open(this.cur === p.id ? false : p.id);
      this.tabs.appendChild(b);
    }
  }

  open(id: string | false): void {
    this.cur = id;
    this.el.classList.toggle('gg-open', !!id);
    this.renderTabs();
    this.renderBody();
  }
  get current(): string | false { return this.cur; }

  private renderBody(): void {
    if (this.cleanup) { try { this.cleanup(); } catch { /* */ } this.cleanup = undefined; }
    this.body.replaceChildren();
    this.el.classList.toggle('gg-open', !!this.cur);
    if (!this.cur) return;
    const p = this.panels().find((x) => x.id === this.cur);
    if (!p) { this.el.classList.remove('gg-open'); return; }     // cur 는 남긴다 — 패널이 뒤에 올 수 있다
    const head = h('div', 'gg-panel-head', { text: p.title });
    this.body.appendChild(head);
    const content = h('div', 'gg-panel');
    this.body.appendChild(content);
    this.cleanup = p.render(content, this.api);
  }

  /* ── 열 패널 ── */
  private renderColumns(el: HTMLElement): void {
    const api = this.api, L = api.locale;
    const search = h('input', 'gg-filter-val', { type: 'text', placeholder: L.findColumn });
    el.appendChild(search);
    const list = h('div', 'gg-collist');
    el.appendChild(list);
    const foot = h('div', 'gg-panel-foot');
    const reset = h('button', 'gg-btn', { type: 'button', text: api.locale.reset });
    reset.onclick = () => api.resetColumns();
    foot.appendChild(reset);
    el.appendChild(foot);
    const draw = () => {
      const q = search.value.trim().toLowerCase();
      list.replaceChildren();
      const cols = api.columns.filter((c) => c.id !== '__rownum');
      cols.forEach((c, i) => {
        if (q && !c.header.toLowerCase().includes(q)) return;
        const row = h('div', 'gg-colrow' + (c.hidden ? ' gg-hidden' : ''));
        const cb = h('input', undefined, { type: 'checkbox' });
        cb.checked = !c.hidden;
        cb.onchange = () => api.setColumnVisible(c.id, cb.checked);
        row.appendChild(cb);
        row.appendChild(h('span', 'gg-colname', { text: c.header, title: c.id }));
        const pin = h('button', 'gg-mini' + (c.pinned ? ' gg-on' : ''), { type: 'button', title: c.pinned === 'left' ? L.unpin : L.pinLeft, text: c.pinned === 'left' ? '⇤' : c.pinned === 'right' ? '⇥' : '⇤' });
        pin.onclick = () => api.pinColumn(c.id, c.pinned ? null : 'left');
        const up = h('button', 'gg-mini', { type: 'button', title: L.moveUp, text: '▲' });
        up.disabled = i === 0;
        up.onclick = () => api.moveColumn(c.id, i - 1);
        const dn = h('button', 'gg-mini', { type: 'button', title: L.moveDown, text: '▼' });
        dn.disabled = i === cols.length - 1;
        dn.onclick = () => api.moveColumn(c.id, i + 1);
        row.appendChild(pin); row.appendChild(up); row.appendChild(dn);
        list.appendChild(row);
      });
    };
    search.oninput = draw;
    draw();
  }

  /* ── 필터 패널 ── */
  private renderFilters(el: HTMLElement): void {
    const api = this.api, L = api.locale;
    const fs = api.filters;
    if (!fs.length && !api.quickFilter) { el.appendChild(h('div', 'gg-panel-empty', { text: L.noFilters })); return; }
    if (api.quickFilter) {
      const row = h('div', 'gg-frow');
      row.appendChild(h('span', 'gg-fname', { text: L.quickSearch }));
      row.appendChild(h('span', 'gg-fdesc', { text: `"${api.quickFilter}"` }));
      const x = h('button', 'gg-mini', { type: 'button', text: '×', title: L.remove }); x.onclick = () => api.setQuickFilter(''); row.appendChild(x);
      el.appendChild(row);
    }
    for (const f of fs) {
      const col = api.column(f.columnId);
      const row = h('div', 'gg-frow');
      row.appendChild(h('span', 'gg-fname', { text: col?.header ?? f.columnId }));
      let desc: string;
      if (f.op === 'in' && Array.isArray(f.value)) desc = L.valuesCount.replace('{n}', String(f.value.length));
      else if (f.conditions?.length) desc = f.conditions.map((c) => `${L.ops[c.op] ?? c.op} ${c.value ?? ''}${c.value2 != null ? ' ~ ' + c.value2 : ''}`).join(f.join === 'or' ? ` ${L.orJoin} ` : ` ${L.andJoin} `);
      else desc = `${L.ops[f.op] ?? f.op} ${f.value ?? ''}${f.value2 != null ? ' ~ ' + f.value2 : ''}`;
      row.appendChild(h('span', 'gg-fdesc', { text: desc, title: desc }));
      const x = h('button', 'gg-mini', { type: 'button', text: '×', title: L.remove });
      x.onclick = () => api.setFilter(null, f.columnId);
      row.appendChild(x);
      el.appendChild(row);
    }
    const foot = h('div', 'gg-panel-foot');
    const clear = h('button', 'gg-btn', { type: 'button', text: L.clearAll });
    clear.onclick = () => api.clearFilters();
    foot.appendChild(clear);
    el.appendChild(foot);
  }

  destroy(): void {
    if (this.cleanup) { try { this.cleanup(); } catch { /* */ } }
    for (const o of this.offs) o();
    this.el.remove();
  }
}
