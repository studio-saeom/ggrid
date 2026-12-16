import type { GridCore, ResolvedColumn, FilterOp, FilterSpec, FilterCondition } from '@ggrid/core';
import { opsFor, ko } from '@ggrid/core';
import { h } from './dom';
import { Popup, menuItem, menuSep } from './popup';

/**
 * 조건 이름의 한국어 기본값. **화면에 쓸 때는 `locale.ops` 를 보라** —
 * 여기 것은 언어를 모르는 자리(로그·기본값)에서만 쓴다.
 * 🔴 화면 글자를 코드에 박으면 영어 화면에 한글이 남는다(실측: 영어 문서의 도구 패널).
 */
export const OP_LABEL: Record<string, string> = ko.ops;

/**
 * 열 머리 메뉴 — 정렬·고정·숨김·폭 맞춤 + 플러그인 항목 + **거르기(값 / 조건 두 탭)**.
 *   값 탭: 엑셀처럼 고유값 체크박스(검색·전체 선택·개수)
 *   조건 탭: 조건 둘을 AND/OR 로
 * 그리드 밖(body)에 떠서 잘리지 않는다.
 */
export class ColumnMenu<T> {
  private popup: Popup;
  constructor(private api: GridCore<T>, root: HTMLElement, private onAutoSize: (id: string) => void) {
    this.popup = new Popup(root);
  }

  open(col: ResolvedColumn<T>, anchor: HTMLElement): void {
    const L = this.api.locale;
    const m = h('div', 'gg-menu');
    const item = (label: string, act: () => void, opts: Parameters<typeof menuItem>[2] = {}) =>
      m.appendChild(menuItem(label, () => { act(); this.close(); }, opts));

    const s = this.api.sortOf(col.id);
    if (col.sortable) {
      item(L.sortAsc, () => this.api.setSort([{ columnId: col.id, dir: 'asc' }]), { icon: '↑', check: s?.dir === 'asc' });
      item(L.sortDesc, () => this.api.setSort([{ columnId: col.id, dir: 'desc' }]), { icon: '↓', check: s?.dir === 'desc' });
      item(L.clearSort, () => this.api.setSort(this.api.sort.filter((x) => x.columnId !== col.id)), { disabled: !s });
      m.appendChild(menuSep());
    }
    item(L.pinLeft, () => this.api.pinColumn(col.id, 'left'), { check: col.pinned === 'left' });
    item(L.pinRight, () => this.api.pinColumn(col.id, 'right'), { check: col.pinned === 'right' });
    if (col.pinned) item(L.unpin, () => this.api.pinColumn(col.id, null));
    m.appendChild(menuSep());
    item(L.autoSize, () => this.onAutoSize(col.id));
    item(L.hideColumn, () => this.api.setColumnVisible(col.id, false), { disabled: this.api.visibleColumns.length <= 1 });
    item(L.showAllColumns, () => { for (const c of this.api.columns) if (c.hidden) this.api.setColumnVisible(c.id, true); }, { disabled: !this.api.columns.some((c) => c.hidden) });

    const extra = this.api.columnMenuItems(col);
    if (extra.length) {
      m.appendChild(menuSep());
      for (const it of extra) {
        if (it.separatorBefore) m.appendChild(menuSep());
        item(typeof it.label === 'function' ? it.label(col) : it.label, () => it.action(col, this.api), { icon: it.icon, disabled: it.disabled?.(col) });
      }
    }
    if (col.filterable) {
      m.appendChild(menuSep());
      m.appendChild(this.filterPanel(col));
    }
    this.popup.open(m, anchor.getBoundingClientRect(), { align: 'right', minWidth: 240 });
  }

  /** 거르기 — 값(세트) / 조건 두 탭. */
  private filterPanel(col: ResolvedColumn<T>): HTMLElement {
    const L = this.api.locale;
    const cur = this.api.filterOf(col.id);
    const wrap = h('div', 'gg-filter');
    const tabs = h('div', 'gg-tabs');
    const tSet = h('button', 'gg-tab', { type: 'button', text: L.tabValues });
    const tCond = h('button', 'gg-tab', { type: 'button', text: L.tabConditions });
    tabs.appendChild(tSet); tabs.appendChild(tCond);
    wrap.appendChild(tabs);
    const body = h('div', 'gg-filter-body');
    wrap.appendChild(body);
    const isSet = !cur || cur.op === 'in';
    const show = (which: 'set' | 'cond') => {
      tSet.classList.toggle('gg-on', which === 'set'); tCond.classList.toggle('gg-on', which === 'cond');
      body.replaceChildren();
      body.appendChild(which === 'set' ? this.setFilter(col, cur) : this.condFilter(col, cur));
    };
    tSet.onclick = () => show('set'); tCond.onclick = () => show('cond');
    show(isSet ? 'set' : 'cond');
    void L;
    return wrap;
  }

  /** 엑셀식 값 목록. */
  private setFilter(col: ResolvedColumn<T>, cur: FilterSpec | undefined): HTMLElement {
    const L = this.api.locale;
    const box = h('div', 'gg-setfilter');
    const search = h('input', 'gg-filter-val', { type: 'text', placeholder: L.findValue });
    box.appendChild(search);
    const all = this.api.distinctValues(col.id);
    const selected = new Set<string>(cur && cur.op === 'in' && Array.isArray(cur.value) ? cur.value.map((v: unknown) => (v == null ? '' : String(v))) : all.map((d) => (d.value == null ? '' : String(d.value))));
    const list = h('div', 'gg-setlist');
    const allRow = h('label', 'gg-setrow gg-setall');
    const allCb = h('input', undefined, { type: 'checkbox' });
    allRow.appendChild(allCb); allRow.appendChild(h('span', 'gg-settext', { text: L.selectAllValues }));
    const cnt = h('span', 'gg-setcount', { text: String(all.length) });
    allRow.appendChild(cnt);
    box.appendChild(allRow);
    box.appendChild(list);
    let shown = all;
    const key = (d: { value: unknown }) => (d.value == null ? '' : String(d.value));
    const render = () => {
      const q = search.value.trim().toLowerCase();
      shown = q ? all.filter((d) => d.label.toLowerCase().includes(q)) : all;
      list.replaceChildren();
      const frag = document.createDocumentFragment();
      for (const d of shown.slice(0, 500)) {
        const row = h('label', 'gg-setrow');
        const cb = h('input', undefined, { type: 'checkbox' });
        cb.checked = selected.has(key(d));
        cb.onchange = () => { if (cb.checked) selected.add(key(d)); else selected.delete(key(d)); syncAll(); };
        row.appendChild(cb);
        row.appendChild(h('span', 'gg-settext', { text: d.value == null ? '(빈 값)' : d.label, title: d.label }));
        row.appendChild(h('span', 'gg-setcount', { text: d.count.toLocaleString() }));
        frag.appendChild(row);
      }
      if (shown.length > 500) frag.appendChild(h('div', 'gg-setmore', { text: L.moreValues.replace('{n}', (shown.length - 500).toLocaleString()) }));
      if (!shown.length) frag.appendChild(h('div', 'gg-setmore', { text: L.none }));
      list.appendChild(frag);
      syncAll();
    };
    const syncAll = () => {
      const n = shown.filter((d) => selected.has(key(d))).length;
      allCb.checked = n === shown.length && shown.length > 0;
      allCb.indeterminate = n > 0 && n < shown.length;
      cnt.textContent = `${n.toLocaleString()} / ${shown.length.toLocaleString()}`;
    };
    allCb.onchange = () => { for (const d of shown) { if (allCb.checked) selected.add(key(d)); else selected.delete(key(d)); } render(); };
    search.oninput = render;
    // ⚠️ Escape 는 흘려보낸다 — 여기서 막으면 팝업이 안 닫힌다(실측: 칸에 커서가 있으면 Esc 가 안 먹었다)
    search.onkeydown = (e) => { if (e.key === 'Escape') return; if (e.key === 'Enter') apply.click(); e.stopPropagation(); };
    render();

    const btns = h('div', 'gg-filter-btns');
    const clear = h('button', 'gg-btn', { type: 'button', text: L.reset });
    const apply = h('button', 'gg-btn gg-btn-primary', { type: 'button', text: L.apply });
    clear.disabled = !cur;
    clear.onclick = () => { this.api.setFilter(null, col.id); this.close(); };
    apply.onclick = () => {
      if (selected.size === all.length) { this.api.setFilter(null, col.id); this.close(); return; }
      const values = all.filter((d) => selected.has(key(d))).map((d) => (d.value == null ? '' : d.value));
      this.api.setFilter({ columnId: col.id, op: 'in', value: values });
      this.close();
    };
    btns.appendChild(clear); btns.appendChild(apply);
    box.appendChild(btns);
    // 열자마자 검색칸에 커서를 넣지 않는다 — 폰에서는 자판이 튀어 올라와 목록의 절반을 덮고,
    // PC 에서도 대개는 값 목록을 눈으로 훑으러 연 것이지 글자를 치러 연 것이 아니다.
    // 칠 사람은 칸을 한 번 누르면 된다.
    return box;
  }

  /** 조건 둘 + AND/OR. */
  private condFilter(col: ResolvedColumn<T>, cur: FilterSpec | undefined): HTMLElement {
    const L = this.api.locale;
    const box = h('div', 'gg-condfilter');
    const conds: FilterCondition[] = cur && cur.op !== 'in'
      ? (cur.conditions?.length ? cur.conditions : [{ op: cur.op, value: cur.value, value2: cur.value2 }])
      : [{ op: opsFor(col.type)[0] }];
    const rows: { op: HTMLSelectElement; v1: HTMLInputElement; v2: HTMLInputElement; bool: HTMLSelectElement }[] = [];
    const inputType = col.type === 'number' ? 'number' : col.type === 'date' ? 'date' : 'text';
    const join = h('select', 'gg-filter-op gg-join');
    join.appendChild(h('option', undefined, { value: 'and', text: L.andLabel }));
    join.appendChild(h('option', undefined, { value: 'or', text: L.orLabel }));
    join.value = cur?.join ?? 'and';

    const mkRow = (c: FilterCondition, idx: number) => {
      const r = h('div', 'gg-filter-row');
      const opSel = h('select', 'gg-filter-op');
      for (const op of opsFor(col.type)) { const o = h('option', undefined, { value: op, text: L.ops[op] ?? op }); if (c.op === op) o.selected = true; opSel.appendChild(o); }
      const v1 = h('input', 'gg-filter-val', { type: inputType, placeholder: L.valueLabel });
      const v2 = h('input', 'gg-filter-val', { type: inputType, placeholder: '~ 값' });
      if (c.value != null) v1.value = String(c.value);
      if (c.value2 != null) v2.value = String(c.value2);
      const bool = h('select', 'gg-filter-val');
      bool.appendChild(h('option', undefined, { value: 'true', text: L.boolTrue }));
      bool.appendChild(h('option', undefined, { value: 'false', text: L.boolFalse }));
      if (c.value != null) bool.value = String(c.value);
      const sync = () => {
        const op = opSel.value as FilterOp;
        const need = !(op === 'empty' || op === 'notEmpty');
        v1.style.display = need && col.type !== 'boolean' ? '' : 'none';
        bool.style.display = need && col.type === 'boolean' ? '' : 'none';
        v2.style.display = op === 'between' ? '' : 'none';
      };
      opSel.onchange = sync; sync();
      for (const el of [v1, v2]) el.onkeydown = (e) => { if (e.key === 'Escape') return; if (e.key === 'Enter') apply.click(); e.stopPropagation(); };
      r.appendChild(opSel); r.appendChild(v1); r.appendChild(bool); r.appendChild(v2);
      rows.push({ op: opSel, v1, v2, bool });
      if (idx === 0) { box.appendChild(r); box.appendChild(join); } else box.appendChild(r);
    };
    mkRow(conds[0], 0);
    mkRow(conds[1] ?? { op: opsFor(col.type)[0] }, 1);

    const read = (r: typeof rows[number]): FilterCondition | null => {
      const op = r.op.value as FilterOp;
      if (op === 'empty' || op === 'notEmpty') return { op };
      if (col.type === 'boolean') return { op, value: r.bool.value === 'true' };
      if (r.v1.value === '') return null;
      const c: FilterCondition = { op, value: r.v1.value };
      if (op === 'between') c.value2 = r.v2.value;
      return c;
    };
    const btns = h('div', 'gg-filter-btns');
    const clear = h('button', 'gg-btn', { type: 'button', text: L.reset });
    const apply = h('button', 'gg-btn gg-btn-primary', { type: 'button', text: L.apply });
    clear.disabled = !cur;
    clear.onclick = () => { this.api.setFilter(null, col.id); this.close(); };
    apply.onclick = () => {
      const cs = rows.map(read).filter((c): c is FilterCondition => !!c);
      if (!cs.length) { this.api.setFilter(null, col.id); this.close(); return; }
      const spec: FilterSpec = { columnId: col.id, op: cs[0].op, value: cs[0].value, value2: cs[0].value2 };
      if (cs.length > 1) { spec.conditions = cs; spec.join = join.value as 'and' | 'or'; }
      this.api.setFilter(spec);
      this.close();
    };
    btns.appendChild(clear); btns.appendChild(apply);
    box.appendChild(btns);
    return box;
  }

  close(): void { this.popup.close(); }
  get isOpen(): boolean { return this.popup.isOpen; }
}
