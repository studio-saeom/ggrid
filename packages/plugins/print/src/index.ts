import type { GridPlugin, GridApiLike, ResolvedColumn } from '@ggrid/core';

export interface PrintOptions<T = any> {
  /** 문서 제목(머리에 크게). 기본은 페이지 제목. */
  title?: string;
  /** 제목 아래 한 줄. 기간·조건 같은 것. */
  subtitle?: string;
  /** 보이는 열만(기본 true). */
  visibleOnly?: boolean;
  /** 고른 줄만. */
  selectedOnly?: boolean;
  /** 가로로 눕혀 뽑기(열이 많으면). 기본 false. */
  landscape?: boolean;
  /** 총계 줄도 함께(기본 true). */
  totals?: boolean;
  /** 페이지마다 머리글을 되풀이할지(기본 true). */
  repeatHeader?: boolean;
  /** 바닥에 넣을 글(회사명·출력일 등). */
  footer?: string;
}

/**
 * **인쇄** — 화면이 아니라 **종이에 맞춘 표**를 새로 만들어 뽑는다.
 *
 * 화면을 그대로 인쇄하면 안 된다: 그리드는 보이는 줄만 그리는 가상 스크롤이라
 * **종이에 15줄만 찍힌다.** 고정 열·스크롤 막대·도구 패널도 같이 나온다.
 *
 * 그래서 인쇄용 표를 따로 만든다. 브라우저의 "PDF 로 저장" 이 그대로 먹으므로
 * PDF 라이브러리를 넣지 않는다(넣으면 번들이 몇 백 KB 늘고 한글 글꼴까지 얹어야 한다).
 */
export function printPlugin<T = any>(defaults: PrintOptions<T> = {}): GridPlugin<T> {
  return {
    name: 'print',
    version: '0.1.0',
    setup(ctx) {
      const api = ctx.api;
      if (typeof document === 'undefined') return;
      api.print = (o: PrintOptions<T> = {}) => printGrid(api, { ...defaults, ...o });
      api.printHtml = (o: PrintOptions<T> = {}) => buildSheet(api, { ...defaults, ...o }).outerHTML;
      ctx.addContextMenuItem({ id: 'print', order: 950, icon: '⎙', label: api.locale.printPdf, separatorBefore: true, action: () => api.print() });
      ctx.addColumnMenuItem({ id: 'print', order: 950, icon: '⎙', label: api.locale.printPdf, action: () => api.print() });
      return () => { delete api.print; delete api.printHtml; };
    },
  };
}

/** 종이용 표를 만들어 돌려준다(DOM 노드). 화면에 미리 보여 주고 싶을 때도 쓴다. */
export function buildSheet<T>(api: GridApiLike<T>, o: PrintOptions<T> = {}): HTMLElement {
  const doc = document;
  const cols = (o.visibleOnly === false ? api.columns : api.visibleColumns)
    .filter((c: ResolvedColumn<T>) => !c.hidden && !c.id.startsWith('__'));
  const rows = api.view.filter((r) => r.kind === 'data' && (!o.selectedOnly || api.selection.rows.has(r.id)));

  const wrap = doc.createElement('div');
  wrap.className = 'gg-print';

  const head = doc.createElement('header');
  head.className = 'gg-print-head';
  const h1 = doc.createElement('h1');
  h1.textContent = o.title ?? doc.title ?? '';
  head.appendChild(h1);
  if (o.subtitle) {
    const p = doc.createElement('p');
    p.textContent = o.subtitle;
    head.appendChild(p);
  }
  const meta = doc.createElement('p');
  meta.className = 'gg-print-meta';
  meta.textContent = `${api.locale.rowsTotal.replace('{n}', rows.length.toLocaleString())} · ${new Date().toLocaleString()}`;
  head.appendChild(meta);
  wrap.appendChild(head);

  const table = doc.createElement('table');
  const thead = doc.createElement('thead');
  const hr = doc.createElement('tr');
  for (const c of cols) {
    const th = doc.createElement('th');
    th.textContent = c.header ?? c.id;
    if (c.type === 'number') th.className = 'num';
    hr.appendChild(th);
  }
  thead.appendChild(hr);
  table.appendChild(thead);

  const tbody = doc.createElement('tbody');
  for (const vr of rows) {
    const tr = doc.createElement('tr');
    for (const c of cols) {
      const td = doc.createElement('td');
      td.textContent = api.format(api.getValue(vr.data, c, vr.index), c, vr.data, vr.index);
      if (c.type === 'number') td.className = 'num';
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);

  // 총계 — 화면에 있으면 종이에도 있어야 한다
  const totalsRow = o.totals !== false && typeof api.totalsRow === 'function' ? api.totalsRow() : null;
  if (totalsRow) {
    const tfoot = doc.createElement('tfoot');
    const tr = doc.createElement('tr');
    let first = true;
    for (const c of cols) {
      const td = doc.createElement('td');
      const v = (totalsRow as Record<string, unknown>)[c.id];
      td.textContent = v != null ? api.format(v, c, {} as T, -1) : (first ? api.locale.sum : '');
      if (c.type === 'number') td.className = 'num';
      first = false;
      tr.appendChild(td);
    }
    tfoot.appendChild(tr);
    table.appendChild(tfoot);
  }
  wrap.appendChild(table);

  if (o.footer) {
    const f = doc.createElement('footer');
    f.className = 'gg-print-foot';
    f.textContent = o.footer;
    wrap.appendChild(f);
  }
  return wrap;
}

/**
 * 새 창에 표를 넣고 인쇄 창을 띄운다.
 *
 * ⚠️ 같은 문서에 숨겨 두고 `window.print()` 를 하면 그 페이지의 CSS 가 전부 따라온다 —
 *    남의 사이트 안에 얹힌 그리드는 어떤 스타일이 있을지 알 수 없다. 빈 창이 안전하다.
 */
export function printGrid<T>(api: GridApiLike<T>, o: PrintOptions<T> = {}): void {
  const sheet = buildSheet(api, o);
  const w = window.open('', '_blank', 'width=900,height=700');
  if (!w) {                                   // 팝업이 막혔다 — 조용히 실패하지 않는다
    console.warn('[ggrid] 인쇄 창이 막혔습니다. 팝업을 허용해 주세요.');
    return;
  }
  const d = w.document;
  d.title = o.title ?? document.title ?? '인쇄';
  const style = d.createElement('style');
  style.textContent = PRINT_CSS.replace('__ORIENT__', o.landscape ? 'landscape' : 'portrait')
    .replace('__REPEAT__', o.repeatHeader === false ? 'auto' : 'table-header-group');
  d.head.appendChild(style);
  d.body.appendChild(sheet);
  // 글꼴이 자리 잡은 뒤에 인쇄해야 줄이 안 밀린다
  w.focus();
  const go = () => { w.print(); };
  if (d.fonts && d.fonts.ready) d.fonts.ready.then(() => setTimeout(go, 60));
  else setTimeout(go, 200);
}

const PRINT_CSS = `
@page { size: __ORIENT__; margin: 14mm 12mm; }
* { box-sizing: border-box; }
body { margin: 0; font: 11px/1.5 -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif; color: #111; }
.gg-print-head h1 { font-size: 17px; margin: 0 0 2px; }
.gg-print-head p { margin: 0; color: #555; font-size: 11px; }
.gg-print-meta { margin-top: 2px !important; color: #888 !important; }
table { width: 100%; border-collapse: collapse; margin-top: 10px; }
/* 페이지가 넘어가도 머리글을 되풀이한다 — 둘째 장부터 무슨 열인지 모르면 못 읽는다 */
thead { display: __REPEAT__; }
th, td { border: 1px solid #ccc; padding: 4px 6px; text-align: left; vertical-align: top; }
th { background: #f2f2f2; font-weight: 600; }
td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
tbody tr:nth-child(even) { background: #fafafa; }
/* 줄이 페이지 경계에서 반으로 잘리지 않게 */
tr { break-inside: avoid; page-break-inside: avoid; }
tfoot td { font-weight: 700; background: #f2f2f2; border-top: 2px solid #999; }
.gg-print-foot { margin-top: 10px; color: #888; font-size: 10px; }
@media print { body { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }
`;

export default printPlugin;
