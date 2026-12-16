import {
  GridCore, type GridOptions, type ResolvedColumn, type ViewRow, type CellRef, type CellEditorHandle,
  type GridPlugin, type CellValue, type CellContext,
} from '@ggrid/core';
import { h, on, px, closest, textWidth, raf, clamp } from './dom';
import { BUILTIN_EDITORS, defaultEditorFor } from './editors';
import { BUILTIN_RENDERERS } from './renderers';
import { ColumnMenu } from './menu';
import { ContextMenu } from './contextmenu';
import { SideBar } from './sidebar';
import { Scrollbars } from './scrollbars';

export interface GridUIOptions<T = any> extends GridOptions<T> {
  /** 'light' | 'dark' | 'material' | 'quartz' | … (themes.css) | 직접 만든 클래스 이름 */
  theme?: string;
  compact?: boolean;
  striped?: boolean;
  /** 칸 사이 세로선(기본 켬). 목록·대시보드처럼 **줄로만 읽는** 화면은 꺼는 편이 깔끔하다. */
  verticalLines?: boolean;
  /** 셀 더블클릭·Enter·타이핑으로 편집 시작(기본 true). */
  editOnDblClick?: boolean;
  editOnKey?: boolean;
  /** 열 머리 끌어서 순서 바꾸기(기본 true). */
  reorderable?: boolean;
  /** 마우스 끌어서 범위 선택(기본 true, selectionMode 가 'range'·'cell' 일 때). */
  rangeSelection?: boolean;
  /** 클립보드 복사·붙여넣기(기본 true). */
  clipboard?: boolean;
  /** 오른쪽 클릭 메뉴(기본 true). */
  contextMenu?: boolean;
  /** 직접 그린 스크롤 막대(기본 true) — 머리·바닥을 안 덮는다. false 면 브라우저 기본 막대. */
  customScrollbars?: boolean;
  /** 값이 바뀐 셀을 잠깐 밝힌다(기본 true). */
  flashOnChange?: boolean;
  /** 불러오는 중 표시. */
  loading?: boolean;
  /** 줄에 붙일 클래스. */
  rowClass?: (row: ViewRow<T>) => string | undefined;
  /** 렌더러 등록(플러그인 없이 바로). */
  renderers?: Record<string, import('@ggrid/core').CellRenderer<T>>;
  editors?: Record<string, import('@ggrid/core').CellEditor<T>>;
}

type Pin = 'left' | 'right' | null;

/**
 * 화면에 그리는 그리드. `GridCore` 위에 얹힌다.
 *
 * 구조 — 스크롤 상자 하나(`.gg-body`) 안에 머리(sticky top)·줄들(absolute)·바닥(sticky bottom)이
 * 있고, 고정 열은 `position: sticky` 로 붙는다. 그래서 **머리·고정열·바닥 동기화 JS 가 없다**.
 * 줄은 보이는 것 + 여유분만 만들고, 열도 가운데 영역은 보이는 것만 만든다.
 * 오른콽에 도구 패널(sideBar)이 붙을 수 있다.
 */
export class Grid<T = any> {
  readonly api: GridCore<T>;
  readonly el: HTMLElement;
  readonly main: HTMLElement;
  readonly body: HTMLElement;
  sideBar: SideBar<T> | null = null;
  private canvas: HTMLElement;
  private header: HTMLElement;
  private footer: HTMLElement;
  private overlay: HTMLElement;
  /** 정렬·거르기 결과를 소리로 알려 주는 자리(눈에는 안 보인다). */
  private live!: HTMLElement;
  private editorEl: HTMLElement | null = null;
  private editorHandle: CellEditorHandle | null = null;
  private rows = new Map<number, HTMLElement>();
  private offs: (() => void)[] = [];
  private menu: ColumnMenu<T>;
  private ctxMenu: ContextMenu<T>;
  private ro: ResizeObserver | null = null;
  private bars: Scrollbars | null = null;
  private opts: GridUIOptions<T>;
  private lastColSig = '';
  private dragRange: { from: CellRef } | null = null;
  private rangeAnchor: CellRef | null = null;
  private paint = raf(() => this.render());
  private destroyed = false;

  constructor(container: HTMLElement | string, options: GridUIOptions<T>) {
    const host = typeof container === 'string' ? document.querySelector<HTMLElement>(container) : container;
    if (!host) throw new Error('[ggrid] 그리드를 넣을 요소를 찾지 못했습니다');
    this.opts = options;
    // 플러그인은 그리드 요소가 생긴 **뒤에** 걸어야 한다 — 상태줄·페이지·피벗 패널 같은 플러그인이
    // `api.store.get('rootEl')` 이나 도구 패널로 자기 자리를 찾는다. 그래서 코어에는 빼고 넘긴다.
    const { plugins, ...coreOpts } = options;
    // 두 줄 열이 있으면 줄이 높아야 한다 — 따로 안 줬으면 56 으로
    const hasTwo = (defs: any[]): boolean => defs.some((d) => d.secondary || (d.children && hasTwo(d.children)));
    if (coreOpts.rowHeight == null && hasTwo(coreOpts.columns)) coreOpts.rowHeight = 56;
    this.api = new GridCore<T>(coreOpts);

    this.el = h('div', 'gg-root', { tabindex: 0, role: 'grid' });
    // 화면 읽어 주는 프로그램이 알아야 할 것들. 가상 스크롤이라 DOM 에 있는 줄 수는
    // **진짜 줄 수가 아니다** — 안 알려 주면 "15개 중 1번째" 라고 읽는다.
    this.el.id ||= `gg-${Math.random().toString(36).slice(2, 8)}`;
    this.live = h('div', 'gg-sr');
    this.live.setAttribute('role', 'status');
    this.live.setAttribute('aria-live', 'polite');
    this.applyTheme();
    this.main = h('div', 'gg-main');
    this.body = h('div', 'gg-body');
    this.canvas = h('div', 'gg-canvas');
    this.header = h('div', 'gg-header', { role: 'rowgroup' });
    this.footer = h('div', 'gg-footer', { role: 'rowgroup' });
    this.overlay = h('div', 'gg-overlay');
    this.canvas.appendChild(this.header);
    this.body.appendChild(this.canvas);
    this.body.appendChild(this.footer);
    this.main.appendChild(this.body);
    this.el.appendChild(this.main);
    this.el.appendChild(this.overlay);
    this.el.appendChild(this.live);
    host.appendChild(this.el);
    if (!this.api.variableRows) this.el.style.setProperty('--gg-row-h', px(this.api.options.rowHeight as number));
    this.el.style.setProperty('--gg-header-h', px(this.api.options.headerHeight));
    this.api.store.set('rootEl', this.el);
    (this.el as any).__ggrid = this;

    this.api.use({
      name: '@ggrid/grid:builtins',
      setup(ctx) {
        for (const k in BUILTIN_RENDERERS) ctx.registerRenderer(k, BUILTIN_RENDERERS[k]);
        for (const k in BUILTIN_EDITORS) ctx.registerEditor(k, BUILTIN_EDITORS[k]);
        for (const k in options.renderers ?? {}) ctx.registerRenderer(k, options.renderers![k]);
        for (const k in options.editors ?? {}) ctx.registerEditor(k, options.editors![k]);
      },
    });

    if (options.customScrollbars !== false) {
      this.el.classList.add('gg-custom-bars');
      this.bars = new Scrollbars(this.main, this.body, () => ({
        top: this.topOffset(), bottom: this.footer.offsetHeight,
        left: this.api.layout.left, right: this.api.layout.right,
      }));
    }
    this.menu = new ColumnMenu(this.api, this.el, (id) => this.autoSize(id));
    this.ctxMenu = new ContextMenu(this.api, this.el, {
      paste: () => navigator.clipboard?.readText().then((t) => { if (t) this.api.pasteText(t); }).catch(() => {}),
      clearRange: () => this.clearRange(),
    });
    if (options.sideBar) {
      this.sideBar = new SideBar(this.api, typeof options.sideBar === 'object' ? options.sideBar : {});
      this.el.appendChild(this.sideBar.el);
      this.el.classList.add('gg-has-sidebar');
    }
    for (const p of plugins ?? []) this.api.use(p);
    this.bind();
    this.measure();
    this.render();
    this.ro = new ResizeObserver(() => { this.measure(); this.paint.schedule(); });
    this.ro.observe(this.body);
  }

  /* ── 공개 API ─────────────────────────────────────────────────────── */
  setRows(rows: T[]): void { this.api.setRows(rows); }
  setColumns(cols: GridOptions<T>['columns']): void { this.api.setColumns(cols); }
  use(plugin: GridPlugin<T>): this { this.api.use(plugin); return this; }
  setLoading(v: boolean): void { this.opts.loading = v; this.renderOverlay(); }
  setTheme(theme: string): void { this.opts.theme = theme; this.applyTheme(); }
  refresh(): void { this.api.refresh(); }
  /** 도구 패널을 열거나(id) 닫는다(false). sideBar 옵션이 없었으면 만들어 붙인다. */
  openToolPanel(id: string | false): void {
    if (!this.sideBar) {
      this.sideBar = new SideBar(this.api, {});
      this.el.appendChild(this.sideBar.el);
      this.el.classList.add('gg-has-sidebar');
    }
    this.sideBar.open(id);
  }
  scrollToRow(index: number, align: 'start' | 'center' | 'end' | 'nearest' = 'nearest'): void {
    const rh = this.api.rowHeightAt(index), hh = this.topOffset(), fh = this.footer.offsetHeight;
    const top = this.api.rowTop(index), vh = this.body.clientHeight - hh - fh;
    const cur = this.logicalScroll();
    let want = cur;
    if (align === 'start') want = top;
    else if (align === 'center') want = top - vh / 2 + rh / 2;
    else if (align === 'end') want = top - vh + rh;
    else if (top < cur) want = top;
    else if (top + rh > cur + vh) want = top - vh + rh;
    this.body.scrollTop = Math.ceil(Math.max(0, want) / this.scrollScale());
  }
  scrollToColumn(id: string): void {
    const col = this.api.column(id);
    if (!col || col.pinned || col.hidden) return;
    const L = this.api.layout;
    const x = col.left, vw = this.body.clientWidth - L.left - L.right;
    const cur = this.body.scrollLeft;
    if (x < cur) this.body.scrollLeft = x;
    else if (x + col.width > cur + vw) this.body.scrollLeft = x + col.width - vw;
  }
  autoSize(id: string): void {
    const col = this.api.column(id);
    if (!col) return;
    const font = getComputedStyle(this.el).font;
    let w = textWidth(col.header, `600 ${font}`) + 40;
    const r = this.api.visibleRowRange();
    for (let i = r.start; i < r.end; i++) {
      const vr = this.api.view[i];
      if (!vr || vr.kind !== 'data') continue;
      w = Math.max(w, textWidth(this.api.format(this.api.getValue(vr.data, col, i), col, vr.data, i), font));
    }
    this.api.autoSizeColumn(id, Math.ceil(w));
  }
  autoSizeAll(): void { for (const c of this.api.visibleColumns) this.autoSize(c.id); }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.paint.cancel();
    this.bars?.destroy();
    this.closeEditor(false);
    this.menu.close(); this.ctxMenu.close();
    this.sideBar?.destroy();
    for (const o of this.offs) o();
    this.ro?.disconnect();
    this.api.destroy();
    this.el.remove();
  }

  /* ── 내부 ─────────────────────────────────────────────────────────── */
  private applyTheme(): void {
    // 🔴 예전엔 className 을 통째로 다시 썼다. 그러면 **남이 붙인 클래스가 조용히 사라진다** —
    //    `gg-has-sidebar` 는 예외로 챙기고 있었지만 `gg-custom-bars`·플러그인 클래스
    //    (엑셀 모드의 `gg-sheet`)는 setTheme() 한 번에 날아갔다. 테마 클래스만 갈아 끼운다.
    const t = this.opts.theme ?? 'light';
    for (const c of Array.from(this.el.classList)) if (c.startsWith('gg-theme-')) this.el.classList.remove(c);
    this.el.classList.add('gg-root', 'gg-theme-' + t);
    this.el.classList.toggle('gg-compact', !!this.opts.compact);
    this.el.classList.toggle('gg-striped', !!this.opts.striped);
    this.el.classList.toggle('gg-no-vlines', this.opts.verticalLines === false);
  }

  private hasGroups(): boolean { return this.api.visibleColumns.some((c) => c.group); }
  /** 줄들이 시작하는 y — 머리(그룹이면 2단) + 위 고정 줄. */
  private topOffset(): number {
    const rh = this.api.variableRows ? 36 : (this.api.options.rowHeight as number);
    return this.api.options.headerHeight * (this.hasGroups() ? 2 : 1) + this.api.pinnedTopRows.length * rh;
  }

  // Keep the DOM below browser layout limits. The core always uses data pixels.
  private canvasHeight(): number { return Math.min(16_000_000, this.api.totalHeight); }
  private scrollScale(): number {
    const vh = Math.max(0, this.body.clientHeight - this.topOffset() - this.footer.offsetHeight);
    const physical = this.canvasHeight() - vh;
    return physical > 0 ? (this.api.totalHeight - vh) / physical : 1;
  }
  private logicalScroll(): number { return Math.round(this.body.scrollTop * this.scrollScale()); }
  private rowOrigin(): number { return this.topOffset() + this.body.scrollTop - this.api.viewport.scrollTop; }

  private measure(): void {
    this.api.setViewport(this.body.clientWidth, Math.max(0, this.body.clientHeight - this.topOffset() - this.footer.offsetHeight));
  }

  private bind(): void {
    const api = this.api;
    this.offs.push(api.on('invalidate', ({ what }) => {
      if (what === 'columns') this.lastColSig = '';
      if (what === 'overlay') this.paintOverlayState();
      else this.paint.schedule();
    }));
    this.offs.push(api.on('sortChanged', ({ sort }) => {
      const s0 = sort[0];
      const col = s0 && api.column(s0.columnId);
      this.announce(col ? `${col.header} 기준 ${s0.dir === 'asc' ? '오름차순' : '내림차순'} 정렬` : '정렬 해제');
    }));
    this.offs.push(api.on('filterChanged', () => {
      this.announce(`${api.view.filter((r) => r.kind === 'data').length}행`);
    }));
    this.offs.push(api.on('cellsChanged', ({ cells }) => {
      if (this.opts.flashOnChange === false) return;
      for (const c of cells) {
        // 🔴 배열·객체(스파크라인 이력 같은 것)가 바뀐 건 깜빡이지 않는다 —
        //    숫자가 아니라 방향을 못 정하고, 매 틱마다 칸 전체가 물들어 화면이 시끄럽다(실측).
        if (c.newValue !== null && typeof c.newValue === 'object') continue;
        if (c.oldValue !== null && typeof c.oldValue === 'object') continue;
        const ri = api.rowIndexOf(c.rowId);
        const el = this.rows.get(ri)?.querySelector<HTMLElement>(`.gg-cell[data-col="${cssEsc(c.columnId)}"]`);
        if (!el) continue;
        const a = Number(c.oldValue), b = Number(c.newValue);
        const dir = Number.isFinite(a) && Number.isFinite(b) && a !== b ? (b > a ? 'gg-flash-up' : 'gg-flash-down') : 'gg-flash';
        el.classList.remove('gg-flash', 'gg-flash-up', 'gg-flash-down'); void el.offsetWidth; el.classList.add(dir);
        // ⚠️ 깜빡임은 **갱신 주기보다 짧아야** 한다. 900ms 였을 때 350ms 마다 오는 갱신과 겹쳐
        //    칸이 꺼질 틈이 없어 통째로 칠해진 것처럼 보였다(실측).
        setTimeout(() => el.classList.remove(dir), 520);
      }
    }));
    this.offs.push(api.on('editCommit', ({ cell }) => {
      if (this.opts.flashOnChange === false) return;
      const el = this.rows.get(cell.rowIndex)?.querySelector<HTMLElement>(`.gg-cell[data-col="${cssEsc(cell.columnId)}"]`);
      if (el) { el.classList.remove('gg-flash'); void el.offsetWidth; el.classList.add('gg-flash'); setTimeout(() => el.classList.remove('gg-flash'), 800); }
    }));
    this.offs.push(on(this.body, 'scroll', () => {
      api.setScroll(this.logicalScroll(), this.body.scrollLeft);
      this.paint.schedule();
    }, { passive: true }));

    this.offs.push(on(this.canvas, 'mousedown', (e) => this.onMouseDown(e)));
    this.offs.push(on(this.body, 'contextmenu', (e) => {
      if (this.opts.contextMenu === false) return;
      const t = e.target as HTMLElement;
      if (t.closest('.gg-header') || t.closest('input,textarea,select')) return;
      e.preventDefault();
      const cell = this.cellAt(t);
      if (cell && !api.isCellInRange(cell)) { api.setRange(null); api.setFocus(cell); }
      const vr = cell ? api.view[cell.rowIndex] : undefined;
      if (cell && vr) api.emit('cellContextMenu', { cell, row: vr.data, value: api.getValue(vr.data, api.column(cell.columnId)!, cell.rowIndex), event: e });
      this.ctxMenu.open(e, cell);
    }));
    this.offs.push(on(this.canvas, 'dblclick', (e) => {
      const cell = this.cellAt(e.target);
      if (!cell) return;
      const vr = api.view[cell.rowIndex];
      if (vr) api.emit('cellDblClick', { cell, row: vr.data, value: api.getValue(vr.data, api.column(cell.columnId)!, cell.rowIndex), event: e });
      if (this.opts.editOnDblClick !== false) this.beginEdit(cell);
    }));
    this.offs.push(on(this.canvas, 'click', (e) => {
      const t = e.target as HTMLElement;
      if (t.closest('.gg-menu-btn')) {
        const hc = closest(t, '.gg-hcell');
        const col = hc && api.column(hc.dataset.col!);
        if (col) { e.stopPropagation(); this.menu.open(col, hc); }
        return;
      }
      if (t.closest('.gg-group-toggle')) return;
      const hc = closest(t, '.gg-hcell');
      if (hc && !t.closest('.gg-resize')) {
        const col = api.column(hc.dataset.col!);
        const part = (t.closest('.gg-hpart') as HTMLElement | null)?.dataset.part as 'primary' | 'secondary' | undefined;
        if (col?.sortable) api.toggleSort(col.id, e.shiftKey, part ?? 'primary');
        return;
      }
      const cell = this.cellAt(t);
      if (cell) {
        const vr = api.view[cell.rowIndex];
        if (vr) {
          api.emit('cellClick', { cell, row: vr.data, value: api.getValue(vr.data, api.column(cell.columnId)!, cell.rowIndex), event: e });
          api.emit('rowClick', { rowIndex: cell.rowIndex, row: vr.data, event: e });
        }
      }
    }));
    this.offs.push(on(this.el, 'pointerdown', (e) => {
      if (!e.isPrimary) return;                 // 손가락 두 개면 첫 번째만
      const rs = (e.target as HTMLElement).closest?.('.gg-resize') as HTMLElement | null;
      if (rs) this.startResize(e, rs);
    }));
    this.offs.push(on(this.el, 'keydown', (e) => this.onKey(e)));
    if (this.opts.clipboard !== false) {
      this.offs.push(on(this.el, 'copy', (e) => {
        if (this.editorEl) return;
        const text = api.rangeToText();
        if (!text) return;
        e.clipboardData?.setData('text/plain', text);
        e.preventDefault();
      }));
      this.offs.push(on(this.el, 'paste', (e) => {
        if (this.editorEl) return;
        const text = e.clipboardData?.getData('text/plain');
        if (text) { api.pasteText(text); e.preventDefault(); }
      }));
    }
  }

  private cellAt(t: EventTarget | null): CellRef | null {
    const c = closest(t, '.gg-cell');
    if (!c) return null;
    const row = closest(c, '.gg-row');
    if (!row || row.dataset.idx == null) return null;          // 고정 줄·총계 줄은 셀 참조가 없다
    return { rowIndex: Number(row.dataset.idx), columnId: c.dataset.col! };
  }

  private onMouseDown(e: MouseEvent): void {
    const api = this.api;
    const t = e.target as HTMLElement;
    if (e.button !== 0) return;
    // 폭 조절은 pointerdown 이 받는다. 여기서는 **머리 끌기로 새지 않게** 막기만 한다.
    if (t.closest('.gg-resize')) return;
    const hc = closest(t, '.gg-hcell');
    if (hc && this.opts.reorderable !== false && !t.closest('.gg-menu-btn')) { this.maybeStartReorder(e, hc); return; }
    const cell = this.cellAt(t);
    if (!cell) return;
    if (t.closest('input,select,textarea,a,button')) return;
    if (this.editorEl) this.closeEditor(true);
    this.el.focus({ preventScroll: true });
    const mode = api.options.selectionMode ?? 'cell';
    const vr = api.view[cell.rowIndex];
    if (e.shiftKey && api.focus && (mode === 'range' || mode === 'cell')) {
      api.setRange({ from: this.rangeAnchor ?? api.focus, to: cell });
      api.setFocus(cell);
    } else {
      if (mode !== 'none') {
        if (mode === 'row' && vr?.kind === 'data') {
          if (e.shiftKey && api.focus) api.selectRowRange(api.focus.rowIndex, cell.rowIndex, e.ctrlKey || e.metaKey);
          else api.selectRow(vr.id, { toggle: e.ctrlKey || e.metaKey });
        }
        api.setRange(null);
      }
      api.setFocus(cell);
      this.rangeAnchor = cell;
    }
    if ((mode === 'range' || mode === 'cell') && this.opts.rangeSelection !== false) {
      this.dragRange = { from: e.shiftKey && this.rangeAnchor ? this.rangeAnchor : cell };
      const move = on(document, 'mousemove', (ev) => {
        const c2 = this.cellAt(ev.target);
        if (c2 && this.dragRange) api.setRange({ from: this.dragRange.from, to: c2 });
      });
      const up = on(document, 'mouseup', () => { move(); up(); this.dragRange = null; });
    }
    e.preventDefault();
  }

  /**
   * 열 폭 잡기 — **포인터 이벤트 하나로** 마우스·손가락·펜을 다 받는다.
   *
   * 🔴 전에는 마우스용(mousedown)과 터치용(touchstart)을 따로 뒀는데, 브라우저는 손을 뗀 뒤
   *    **가짜 mousedown 을 한 번 더 쏜다.** 그러면 마우스 쪽 끌기가 열린 채로 남고,
   *    진짜 mouseup 이 올 리 없으니 **다음에 화면 아무 데나 누르는 순간 그 폭만큼 늘어났다**
   *    (사용자 신고: "다른 데 터치하면 그제서야 움직인다"). 경로를 하나로 만들면 이 문제가 사라진다.
   *
   * `setPointerCapture` 로 그 손가락의 이후 이벤트를 손잡이가 독점한다 —
   * 손이 표 밖으로 나가도 끊기지 않고, 중간에 다른 요소가 가로채지도 못한다.
   *
   * 누르는 순간에는 **색만 바뀌고 폭은 그대로 둔다.** 손가락은 누를 때 몇 px 씩 흔들려서,
   * 바로 반응하게 하면 탭만 해도 폭이 튄다. 문턱(3px)을 넘겨 움직여야 그때부터 따라온다.
   */
  private startResize(e: PointerEvent, handle: HTMLElement): void {
    const hc = closest(handle, '.gg-hcell');
    const col = hc && this.api.column(hc.dataset.col!);
    if (!col) return;
    e.preventDefault(); e.stopPropagation();
    const startX = e.clientX, startW = col.width;
    const id = col.id;
    let armed = false;
    handle.classList.add('gg-active');          // 눌렀다는 표시(색) — 폭은 아직 안 건드린다
    // 🔴 붙잡기(capture)와 듣기를 **손잡이에 걸면 안 된다.** 폭이 바뀌면 머리를 다시 그리면서
    //    그 손잡이 요소가 통째로 사라지고, 브라우저는 pointercancel 을 쏜다 —
    //    첫 몇 px 만 따라오다 멈춘다(실측: 60px 끌었는데 10px 만 늘었다).
    //    루트는 다시 안 그려지므로 여기에 걸어야 끝까지 산다.
    const host = this.el;
    try { host.setPointerCapture(e.pointerId); } catch { /* 오래된 브라우저 */ }
    const mark = () => {
      const el = this.el.querySelector<HTMLElement>(`.gg-hcell[data-col="${cssEsc(id)}"] .gg-resize`);
      el?.classList.add('gg-active', armed ? 'gg-resizing' : 'gg-active');
    };

    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      const dx = ev.clientX - startX;
      if (!armed) {
        if (Math.abs(dx) < 3) return;           // 손가락 흔들림은 무시
        armed = true;
      }
      this.api.resizeColumn(id, startW + dx);
      mark();                                   // 다시 그려진 손잡이에 표시를 되붙인다
      ev.preventDefault();
    };
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      host.removeEventListener('pointermove', move);
      host.removeEventListener('pointerup', end);
      host.removeEventListener('pointercancel', end);
      this.el.querySelectorAll('.gg-resize').forEach((x) => x.classList.remove('gg-active', 'gg-resizing'));
      try { host.releasePointerCapture(e.pointerId); } catch { /* 이미 풀렸다 */ }
    };
    host.addEventListener('pointermove', move);
    host.addEventListener('pointerup', end);
    host.addEventListener('pointercancel', end);
  }

  private maybeStartReorder(e: MouseEvent, hc: HTMLElement): void {
    const startX = e.clientX, id = hc.dataset.col!;
    let dragging = false;
    let marker: HTMLElement | null = null;
    const move = on(document, 'mousemove', (ev) => {
      if (!dragging && Math.abs(ev.clientX - startX) < 5) return;
      if (!dragging) { dragging = true; hc.classList.add('gg-dragging'); marker = h('div', 'gg-drop-marker'); this.canvas.appendChild(marker); }
      const over = closest(ev.target, '.gg-hcell');
      if (over && marker) {
        const r = over.getBoundingClientRect(), cr = this.canvas.getBoundingClientRect();
        const before = ev.clientX < r.left + r.width / 2;
        marker.style.left = px((before ? r.left : r.right) - cr.left);
        marker.style.top = px(this.hasGroups() ? this.api.options.headerHeight : 0);
        marker.dataset.target = over.dataset.col; marker.dataset.before = before ? '1' : '';
      }
    });
    const up = on(document, 'mouseup', () => {
      move(); up();
      if (dragging) {
        hc.classList.remove('gg-dragging');
        const target = marker?.dataset.target, before = marker?.dataset.before === '1';
        marker?.remove();
        if (target && target !== id) {
          const cols = this.api.columns.map((c) => c.id);
          let to = cols.indexOf(target) + (before ? 0 : 1);
          if (cols.indexOf(id) < to) to--;
          this.api.moveColumn(id, to);
        }
        const swallow = on(this.canvas, 'click', (ev) => { ev.stopPropagation(); swallow(); }, { capture: true });
        setTimeout(swallow, 0);
      }
    });
  }

  private clearRange(): void {
    const api = this.api;
    const f = api.focus;
    const r = api.selection.ranges[0] ?? (f ? { from: f, to: f } : null);
    if (!r) return;
    const vis = api.visibleColumns;
    const c1 = vis.findIndex((c) => c.id === r.from.columnId), c2 = vis.findIndex((c) => c.id === r.to.columnId);
    for (let i = r.from.rowIndex; i <= r.to.rowIndex; i++)
      for (let j = Math.min(c1, c2); j <= Math.max(c1, c2); j++)
        if (api.isEditable(i, vis[j].id)) api.setValue(i, vis[j].id, null);
  }

  private onKey(e: KeyboardEvent): void {
    const api = this.api;
    if (this.editorEl || this.menu.isOpen || this.ctxMenu.isOpen) return;
    if ((e.target as HTMLElement).closest?.('.gg-sidebar')) return;
    const f = api.focus;
    const meta = e.ctrlKey || e.metaKey;
    const go = (dr: number, dc: number) => {
      const before = api.focus;
      const n = api.moveFocus(dr, dc);
      if (n) {
        this.ensureVisible(n);
        // Shift+방향키 = 범위를 늘린다(엑셀)
        const mode = api.options.selectionMode ?? 'cell';
        if (e.shiftKey && (mode === 'range' || mode === 'cell')) {
          if (!this.rangeAnchor) this.rangeAnchor = before ?? n;
          api.setRange({ from: this.rangeAnchor, to: n });
        } else { this.rangeAnchor = n; if (api.selection.ranges.length) api.setRange(null); }
      }
      e.preventDefault();
    };
    switch (e.key) {
      case 'ArrowUp': return go(-1, 0);
      case 'ArrowDown': return go(1, 0);
      case 'ArrowLeft': return go(0, -1);
      case 'ArrowRight': return go(0, 1);
      case 'Tab': return go(0, e.shiftKey ? -1 : 1);
      // 줄 높이가 제각각이면 '한 화면 = 몇 줄' 이 고정이 아니다 — 지금 보이는 줄 수로 센다
      case 'PageDown': return go(this.pageStep(), 0);
      case 'PageUp': return go(-this.pageStep(), 0);
      case 'Home': if (meta) return go(-1e9, -1e9); return go(0, -1e9);
      case 'End': if (meta) return go(1e9, 1e9); return go(0, 1e9);
      case 'Enter': case 'F2':
        if (f) { if (this.beginEdit(f)) e.preventDefault(); else if (e.key === 'Enter') go(1, 0); }
        return;
      case 'Escape': api.setRange(null); return;
      case ' ':
        if (f && api.options.selectionMode === 'row') {
          const vr = api.view[f.rowIndex];
          if (vr?.kind === 'data') api.selectRow(vr.id, { toggle: true });
          e.preventDefault();
        }
        return;
      case 'Delete': case 'Backspace': this.clearRange(); e.preventDefault(); return;
    }
    if (meta && (e.key === 'a' || e.key === 'A')) {
      if (api.options.selectionMode === 'row') api.selectAll();
      else { const vis = api.visibleColumns; if (vis.length && api.rowCount) api.setRange({ from: { rowIndex: 0, columnId: vis[0].id }, to: { rowIndex: api.rowCount - 1, columnId: vis[vis.length - 1].id } }); }
      e.preventDefault(); return;
    }
    if (meta && (e.key === 'z' || e.key === 'Z')) { if (e.shiftKey) api.redo(); else api.undo(); e.preventDefault(); return; }
    if (meta && (e.key === 'y' || e.key === 'Y')) { api.redo(); e.preventDefault(); return; }
    if (f && this.opts.editOnKey !== false && !meta && e.key.length === 1) {
      if (this.beginEdit(f, e.key)) e.preventDefault();
    }
  }

  /** 한 번에 넘길 줄 수 — 지금 화면에 실제로 들어가는 만큼. */
  private pageStep(): number {
    const r = this.api.visibleRowRange();
    return Math.max(1, r.end - r.start - this.api.options.overscan * 2 - 1);
  }

  private ensureVisible(cell: CellRef): void {
    this.scrollToRow(cell.rowIndex);
    this.scrollToColumn(cell.columnId);
  }

  /* ── 편집 ───────────────────────────────────────────────────────── */
  private beginEdit(cell: CellRef, initialKey?: string): boolean {
    const api = this.api;
    if (!api.startEdit(cell)) return false;
    const col = api.column(cell.columnId)!;
    const vr = api.view[cell.rowIndex];
    const name = col.editor ?? defaultEditorFor(col.type);
    const editor = api.editor(name) ?? BUILTIN_EDITORS.text;
    const value = api.getValue(vr.data, col, cell.rowIndex);
    this.ensureVisible(cell);
    const box = h('div', 'gg-editor');
    const rect = this.cellRect(cell);
    if (!rect) { api.cancelEdit(); return false; }
    box.style.left = px(rect.left); box.style.top = px(rect.top);
    box.style.width = px(rect.width); box.style.height = px(rect.height);
    this.canvas.appendChild(box);
    let done = false;
    const finish = (commit: boolean, v?: CellValue) => {
      if (done) return; done = true;
      if (commit) api.commitEdit(v); else api.cancelEdit();
      this.closeEditor(false);
      this.el.focus({ preventScroll: true });
    };
    this.editorEl = box;
    this.editorHandle = editor({
      value, el: box, params: col.editorParams,
      ctx: { row: vr.data, rowId: vr.id, rowIndex: cell.rowIndex, column: col, api },
      commit: (v) => finish(true, v), cancel: () => finish(false),
    });
    if (done) return true;
    this.editorHandle.focus?.();
    if (initialKey) {
      const inp = box.querySelector('input,textarea') as HTMLInputElement | null;
      if (inp && inp.type !== 'date') { inp.value = initialKey; inp.setSelectionRange?.(1, 1); }
    }
    return true;
  }

  private closeEditor(commit: boolean): void {
    if (!this.editorEl) return;
    const handle = this.editorHandle, el = this.editorEl;
    this.editorEl = null; this.editorHandle = null;
    if (commit && handle && this.api.editing) this.api.commitEdit(handle.getValue());
    else if (this.api.editing) this.api.cancelEdit();
    handle?.destroy?.();
    el.remove();
  }

  private cellRect(cell: CellRef): { left: number; top: number; width: number; height: number } | null {
    const col = this.api.column(cell.columnId);
    if (!col) return null;
    const L = this.api.layout;
    const top = this.rowOrigin() + this.api.rowTop(cell.rowIndex);
    let left: number;
    if (col.pinned === 'left') left = this.body.scrollLeft + col.left;
    else if (col.pinned === 'right') left = this.body.scrollLeft + this.body.clientWidth - L.right + col.left;
    else left = L.left + col.left;
    return { left, top, width: col.width, height: this.api.rowHeightAt(cell.rowIndex) };
  }

  /* ── 그리기 ─────────────────────────────────────────────────────── */
  private render(): void {
    if (this.destroyed) return;
    const api = this.api;
    const L = api.layout;
    this.el.setAttribute('aria-rowcount', String(api.view.length + 1));   // +1 = 머리글 줄
    this.el.setAttribute('aria-colcount', String(api.visibleColumns.length));
    this.el.setAttribute('aria-multiselectable', String((api.options.selectionMode ?? 'cell') === 'row'));
    const totalW = Math.max(L.total, this.body.clientWidth);
    this.canvas.style.width = px(totalW);
    this.canvas.style.height = px(this.topOffset() + this.canvasHeight());
    const logical = this.logicalScroll();
    if (api.viewport.scrollTop !== logical) api.setScroll(logical, this.body.scrollLeft);
    const cr = api.visibleCenterColRange();
    const colSig = api.columns.map((c) => `${c.id}:${c.width}:${c.pinned}:${c.hidden}`).join('|') + `#${cr.start}-${cr.end}#${totalW}#${api.pinnedTopRows.length}`;
    if (colSig !== this.lastColSig) {
      this.lastColSig = colSig;
      this.renderHeader(cr);
      for (const row of this.rows.values()) row.remove();
      this.rows.clear();
    } else {
      this.updateHeaderState();
    }
    this.renderRows(cr);
    this.renderFooter(cr, totalW);
    this.renderOverlay();
    this.bars?.update();
  }

  /** 열 하나의 요소(머리든 셀이든). 고정 열은 sticky 위치를 준다. */
  private colEl(cls: string, col: ResolvedColumn<T>, pin: Pin, isLast: boolean, isFirst: boolean): HTMLElement {
    const api = this.api;
    const c = h('div', cls + (pin ? ` gg-pin-${pin}` : '') + (isLast ? ' gg-pin-last' : '') + (isFirst ? ' gg-pin-first' : '')
      + (col.align === 'right' ? ' gg-align-right' : col.align === 'center' ? ' gg-align-center' : ''), { 'data-col': col.id });
    c.style.width = px(col.width);
    if (pin === 'left') c.style.left = px(col.left);
    if (pin === 'right') c.style.right = px(api.layout.right - col.left - col.width);
    return c;
  }

  /** 세 구역(왼쪽 고정·가운데 보이는 범위·오른쪽 고정)을 돌며 요소를 만든다. */
  private eachCol(cr: { start: number; end: number }, into: HTMLElement, mk: (col: ResolvedColumn<T>, pin: Pin, isLast: boolean, isFirst: boolean) => HTMLElement): void {
    const api = this.api;
    const left = api.pinnedLeft, center = api.centerColumns, right = api.pinnedRight;
    left.forEach((c, i) => into.appendChild(mk(c, 'left', i === left.length - 1, false)));
    const before = center.slice(0, cr.start).reduce((s, c) => s + c.width, 0);
    const after = center.slice(cr.end).reduce((s, c) => s + c.width, 0);
    if (before) { const sp = h('div', 'gg-spacer'); sp.style.width = px(before); into.appendChild(sp); }
    for (let i = cr.start; i < cr.end; i++) into.appendChild(mk(center[i], null, false, false));
    if (after) { const sp = h('div', 'gg-spacer'); sp.style.width = px(after); into.appendChild(sp); }
    right.forEach((c, i) => into.appendChild(mk(c, 'right', false, i === 0)));
  }

  private renderHeader(cr: { start: number; end: number }): void {
    const api = this.api, hdr = this.header;
    hdr.replaceChildren();
    const totalW = Math.max(api.layout.total, this.body.clientWidth);
    hdr.style.width = px(totalW);
    // 2단 머리(열 그룹)
    if (this.hasGroups()) {
      const grow = h('div', 'gg-hgroup-row', { role: 'row' });
      const mkSection = (cols: ResolvedColumn<T>[], pin: Pin) => {
        let i = 0;
        while (i < cols.length) {
          const g = cols[i].group;
          let j = i, w = 0;
          while (j < cols.length && ((g && cols[j].group?.id === g.id) || (!g && !cols[j].group))) { w += cols[j].width; j++; if (!g) break; }
          const c = h('div', 'gg-hgroup' + (g ? '' : ' gg-hgroup-empty') + (pin ? ` gg-pin-${pin}` : ''), { title: g?.header ?? '' });
          c.style.width = px(w);
          if (pin === 'left') c.style.left = px(cols[i].left);
          if (pin === 'right') c.style.right = px(api.layout.right - cols[j - 1].left - cols[j - 1].width);
          if (g) c.appendChild(h('span', 'gg-htext', { text: g.header }));
          grow.appendChild(c);
          i = j;
        }
      };
      const center = api.centerColumns;
      mkSection(api.pinnedLeft, 'left');
      const before = center.slice(0, cr.start).reduce((s, c) => s + c.width, 0);
      const after = center.slice(cr.end).reduce((s, c) => s + c.width, 0);
      if (before) { const sp = h('div', 'gg-spacer'); sp.style.width = px(before); grow.appendChild(sp); }
      mkSection(center.slice(cr.start, cr.end), null);
      if (after) { const sp = h('div', 'gg-spacer'); sp.style.width = px(after); grow.appendChild(sp); }
      mkSection(api.pinnedRight, 'right');
      hdr.appendChild(grow);
    }
    const hrow = h('div', 'gg-hrow', { role: 'row' });
    hrow.setAttribute('aria-rowindex', '1');
    this.eachCol(cr, hrow, (col, pin, isLast, isFirst) => {
      const c = this.colEl('gg-hcell' + (col.sortable ? ' gg-sortable' : '') + (col.headerClass ? ' ' + col.headerClass : ''), col, pin, isLast, isFirst);
      c.setAttribute('role', 'columnheader'); c.title = col.secondary ? `${col.header} / ${col.secondary.header}` : col.header;
      c.setAttribute('aria-colindex', String(api.visibleColumns.findIndex((x) => x.id === col.id) + 1));
      if (col.secondary) {
        // 두 조각 — 각각 눌러 그 줄로 정렬한다
        const wrap = h('span', 'gg-htext gg-htwo');
        const p1 = h('span', 'gg-hpart', { 'data-part': 'primary' }); p1.appendChild(h('span', undefined, { text: col.header })); p1.appendChild(h('span', 'gg-sort'));
        const p2 = h('span', 'gg-hpart gg-hpart2', { 'data-part': 'secondary' }); p2.appendChild(h('span', undefined, { text: col.secondary.header })); p2.appendChild(h('span', 'gg-sort'));
        wrap.appendChild(p1); wrap.appendChild(h('span', 'gg-hsep', { text: '/' })); wrap.appendChild(p2);
        c.appendChild(wrap);
      } else {
        c.appendChild(h('span', 'gg-htext', { text: col.header }));
        c.appendChild(h('span', 'gg-sort'));
      }
      const mb = h('button', 'gg-menu-btn', { type: 'button', title: '메뉴', text: '⋮' });
      mb.setAttribute('aria-label', `${col.header} 열 메뉴`);
      mb.setAttribute('aria-haspopup', 'menu');
      c.appendChild(mb);
      if (col.resizable) c.appendChild(h('div', 'gg-resize'));
      return c;
    });
    hdr.appendChild(hrow);
    // 위 고정 줄
    api.pinnedTopRows.forEach((data, i) => {
      const row = h('div', 'gg-row gg-pinned-row', { role: 'row' });
      this.eachCol(cr, row, (col, pin, l, f) => this.colEl('gg-cell', col, pin, l, f));
      this.fillStatic(row, data, -1 - i);
      hdr.appendChild(row);
    });
    this.updateHeaderState();
  }

  private updateHeaderState(): void {
    const api = this.api;
    this.header.querySelectorAll<HTMLElement>('.gg-hcell').forEach((hc) => {
      const id = hc.dataset.col!;
      hc.classList.toggle('gg-filtered', !!api.filterOf(id));
      const parts = hc.querySelectorAll<HTMLElement>('.gg-hpart');
      if (parts.length) {
        let any = false;
        parts.forEach((p) => {
          const s = api.sortOf(id, p.dataset.part as 'primary' | 'secondary');
          p.classList.toggle('gg-sorted', !!s); any = any || !!s;
          paintSortMark(p.querySelector('.gg-sort')!, s, api.sort.length);
        });
        hc.classList.toggle('gg-sorted', any);
        return;
      }
      const s = api.sortOf(id);
      hc.classList.toggle('gg-sorted', !!s);
      const el = hc.querySelector('.gg-sort')!;
      paintSortMark(el, s, api.sort.length);
      hc.setAttribute('aria-sort', s ? (s.dir === 'asc' ? 'ascending' : 'descending') : 'none');
    });
  }

  private renderRows(cr: { start: number; end: number }): void {
    const api = this.api;
    const r = api.visibleRowRange();
    for (const [i, el] of this.rows) if (i < r.start || i >= r.end) { el.remove(); this.rows.delete(i); }
    const top0 = this.rowOrigin(), variable = api.variableRows;
    for (let i = r.start; i < r.end; i++) {
      const vr = api.view[i];
      if (!vr) continue;
      let row = this.rows.get(i);
      if (!row) {
        row = h('div', 'gg-row', { role: 'row', 'data-idx': i });
        row.style.top = px(top0 + api.rowTop(i));
        // 높이가 줄마다 다르면 CSS 변수로는 안 된다 — 줄에 직접 준다
        if (variable) row.style.height = px(api.rowHeightAt(i));
        this.eachCol(cr, row, (col, pin, l, f) => {
          const c = this.colEl('gg-cell', col, pin, l, f);
          c.setAttribute('role', 'gridcell');
          c.setAttribute('aria-colindex', String(api.visibleColumns.findIndex((x) => x.id === col.id) + 1));
          c.id = `${this.el.id}-c${i}-${col.id.replace(/[^\w-]/g, '_')}`;
          return c;
        });
        this.fillCells(row, vr);
        this.canvas.appendChild(row);
        this.rows.set(i, row);
      } else {
        for (const c of row.children) {
          const cid = (c as HTMLElement).dataset.col;
          if (cid) (c as HTMLElement).id = `${this.el.id}-c${i}-${cid.replace(/[^\w-]/g, '_')}`;
        }
        row.style.top = px(top0 + api.rowTop(i));
        if (variable) row.style.height = px(api.rowHeightAt(i));
        this.fillCells(row, vr);
      }
      row.setAttribute('aria-rowindex', String(i + 2));   // 머리글이 1번
      row.classList.toggle('gg-odd', i % 2 === 1);
      row.classList.toggle('gg-selected', vr.kind === 'data' && api.isRowSelected(vr.id));
      row.classList.toggle('gg-group', vr.kind === 'group');
      row.classList.toggle('gg-subtotal', vr.kind === 'total');
      // 줄이 원래보다 높으면(마스터/디테일처럼) 칸을 위에 붙여야 글자가 안 내려앉는다
      if (variable) row.classList.toggle('gg-detail-open', api.rowHeightAt(i) > 44 && vr.kind === 'data');
      row.setAttribute('aria-selected', String(vr.kind === 'data' && api.isRowSelected(vr.id)));
      const rc = this.opts.rowClass?.(vr);
      if (rc) row.classList.add(rc);
    }
    this.paintOverlayState();
  }

  /** 바닥: 아래 고정 줄 + 총계 줄. sticky bottom 이라 항상 보인다. */
  private renderFooter(cr: { start: number; end: number }, totalW: number): void {
    const api = this.api;
    const totals = api.options.totals ? api.totalsRow() : null;
    const bottom = api.pinnedBottomRows;
    const topTotals = api.options.totals === 'top';
    this.footer.replaceChildren();
    this.footer.style.width = px(totalW);
    if (!bottom.length && !(totals && !topTotals)) { this.footer.style.display = 'none'; return; }
    this.footer.style.display = '';
    bottom.forEach((data, i) => {
      const row = h('div', 'gg-row gg-pinned-row', { role: 'row' });
      this.eachCol(cr, row, (col, pin, l, f) => this.colEl('gg-cell', col, pin, l, f));
      this.fillStatic(row, data, -100 - i);
      this.footer.appendChild(row);
    });
    if (totals && !topTotals) this.footer.appendChild(this.totalsRow(cr, totals));
    // 총계를 위에 붙일 때는 머리 밑에
    if (totals && topTotals) {
      const old = this.header.querySelector('.gg-totals'); old?.remove();
      this.header.appendChild(this.totalsRow(cr, totals));
    }
  }

  private totalsRow(cr: { start: number; end: number }, totals: Record<string, CellValue>): HTMLElement {
    const api = this.api;
    const row = h('div', 'gg-row gg-totals', { role: 'row' });
    this.eachCol(cr, row, (col, pin, l, f) => {
      const c = this.colEl('gg-cell', col, pin, l, f);
      if (col.secondary && (col.id in totals || (col.id + '::2') in totals)) {
        c.appendChild(this.twoLine(col.id in totals ? api.format(totals[col.id], col, {} as T, -1) : '', (col.id + '::2') in totals ? api.formatSecondary(totals[col.id + '::2'], col, {} as T, -1) : ''));
      } else if (col.id in totals) c.appendChild(h('span', 'gg-text', { text: api.format(totals[col.id], col, {} as T, -1) }));
      // 🔴 사전을 안 거치면 **영어 화면에 '합계' 가 남는다**(실측) — 화면 글자는 전부 locale 에서
      else if (col.id === api.visibleColumns[0]?.id) c.appendChild(h('span', 'gg-text gg-totals-label', { text: api.locale.sum }));
      return c;
    });
    return row;
  }

  /** 고정 줄(위·아래)의 셀 채우기 — 데이터 한 덩어리를 그대로 그린다. */
  private fillStatic(row: HTMLElement, data: T, idx: number): void {
    const api = this.api;
    row.querySelectorAll<HTMLElement>('.gg-cell').forEach((cellEl) => {
      const col = api.column(cellEl.dataset.col!);
      if (!col) return;
      const value = api.getValue(data, col, idx);
      if (col.secondary) cellEl.appendChild(this.twoLine(api.format(value, col, data, idx), api.formatSecondary(api.getSecondary(data, col, idx), col, data, idx)));
      else cellEl.appendChild(h('span', 'gg-text', { text: api.format(value, col, data, idx) }));
    });
  }

  /** 두 줄 셀 — 위는 본 값, 아래는 작고 흐리게. */
  private twoLine(a: string, b: string): HTMLElement {
    const w = h('span', 'gg-text gg-two');
    w.appendChild(h('span', 'gg-two-a', { text: a }));
    w.appendChild(h('span', 'gg-two-b', { text: b }));
    return w;
  }

  private fillCells(row: HTMLElement, vr: ViewRow<T>): void {
    // 🔴 세로 병합한 칸은 **아랫줄들 위로 넘쳐 그려야** 한다. 줄은 각자 자리를 가진 요소라
    //    뒤에 오는 줄이 앞줄을 덮는다 — 칸에 z-index 를 줘 봐야 제 줄 안에서만 논다.
    //    그래서 병합이 시작되는 **줄 자체**를 올린다. 여기서 끄고, 칸을 그리며 켠다.
    //    ⚠️ 끄는 자리가 칸 그리기 **뒤**면 방금 켠 것을 다시 꺼 버린다(실측: 한 번도 안 켜졌다).
    row.classList.remove('gg-has-span');
    const api = this.api;
    const idx = vr.index;
    row.dataset.idx = String(idx);
    row.querySelectorAll<HTMLElement>('.gg-cell').forEach((cellEl) => {
      const col = api.column(cellEl.dataset.col!);
      if (!col) return;
      cellEl.replaceChildren();
      // gg-flash 는 여기서 지우지 않는다 — 값이 바뀐 직후 그리기가 한 프레임 뒤에 오므로
      // 지우면 깜빡임이 시작도 못 한다(실측). 타이머가 800ms 뒤에 뗀다.
      cellEl.className = cellEl.className.replace(/\s*gg-focus|\s*gg-in-range|\s*gg-editable-hint/g, '');
      if (vr.kind === 'total') {
        // 중간 요약 줄(플러그인) — 합계는 group.aggregates 에, 이름은 첫 열에
        const ag = vr.group?.aggregates ?? {};
        if (col.id === api.visibleColumns[0]?.id && vr.group) {
          cellEl.style.paddingLeft = px(12 + vr.depth * 18);
          const gc = api.column(vr.group.columnId);
          cellEl.appendChild(h('span', 'gg-text gg-totals-label', {
            text: api.locale.subtotal.replace('{name}', `${gc?.header ?? ''} ${vr.group.key ?? api.locale.none}`) }));
          cellEl.appendChild(h('span', 'gg-group-count', { text: `(${vr.group.count})` }));
        } else if (col.secondary && (col.id in ag || (col.id + '::2') in ag)) {
          cellEl.appendChild(this.twoLine(col.id in ag ? api.format(ag[col.id], col, vr.data, idx) : '', (col.id + '::2') in ag ? api.formatSecondary(ag[col.id + '::2'], col, vr.data, idx) : ''));
        } else if (col.id in ag) {
          cellEl.appendChild(h('span', 'gg-text', { text: api.format(ag[col.id], col, vr.data, idx) }));
        }
        return;
      }
      if (vr.kind === 'group') {
        if (col.id === api.visibleColumns[0]?.id && vr.group) {
          const tg = h('span', 'gg-group-toggle', { text: vr.group.expanded ? '▾' : '▸', 'data-group': String(vr.index) });
          cellEl.appendChild(tg);
          cellEl.style.paddingLeft = px(12 + vr.depth * 18);
          const gc = api.column(vr.group.columnId);
          cellEl.appendChild(h('span', 'gg-text', { text: `${gc?.header ?? vr.group.columnId}: ${vr.group.key ?? '(없음)'}` }));
          cellEl.appendChild(h('span', 'gg-group-count', { text: `(${vr.group.count})` }));
        } else if (vr.group?.aggregates && col.id in vr.group.aggregates) {
          cellEl.appendChild(h('span', 'gg-text', { text: api.format(vr.group.aggregates[col.id], col, vr.data, idx) }));
        }
        return;
      }
      const value = api.getValue(vr.data, col, idx);
      const ctx = { row: vr.data, rowId: vr.id, rowIndex: idx, column: col, api };
      const formatted = api.format(value, col, vr.data, idx);
      // 트리 데이터: 첫 열에 들여쓰기 + 펼침 표시(플러그인이 depth 와 meta 를 채운다)
      if (col.id === api.visibleColumns[0]?.id && (vr.depth > 0 || (vr as any).tree)) {
        cellEl.style.paddingLeft = px(12 + vr.depth * 18);
        const t = (vr as any).tree as { hasChildren: boolean; expanded: boolean } | undefined;
        if (t?.hasChildren) cellEl.appendChild(h('span', 'gg-group-toggle', { text: t.expanded ? '▾' : '▸', 'data-tree': String(vr.index) }));
        else if (t) cellEl.appendChild(h('span', 'gg-tree-leaf'));
      } else cellEl.style.paddingLeft = '';
      const rd = api.renderer(col.renderer);
      if (rd) rd({ value, formatted, ctx, params: col.rendererParams, el: cellEl });
      else if (col.secondary) cellEl.appendChild(this.twoLine(formatted, api.formatSecondary(api.getSecondary(vr.data, col, idx), col, vr.data, idx)));
      else cellEl.appendChild(h('span', 'gg-text', { text: formatted }));
      if (col.tooltip) { const t = col.tooltip(value, ctx); if (t) cellEl.title = t; }
      else if (formatted && !rd) cellEl.title = formatted;
      // 줄 요소는 다시 쓰기 때문에 **지난번 cellClass 를 먼저 떼야** 한다 —
      // 안 그러면 스크롤할수록 클래스가 쌓여 숫자였던 자리가 계속 오른쪽 정렬로 남는다.
      const prevCc = cellEl.dataset.cc;
      if (prevCc) { for (const one of prevCc.split(' ')) if (one) cellEl.classList.remove(one); delete cellEl.dataset.cc; }
      // ── 세로 병합 ──────────────────────────────────────────────
      // 구간의 **첫 줄**만 그리고 높이를 구간 전체로 늘린다. 나머지 줄의 같은 칸은
      // 속을 비우고 투명하게 둬서 늘어난 칸이 그대로 비쳐 보이게 한다.
      // (칸을 지우면 그 자리의 테두리·줄무늬가 사라져 표가 깨진다)
      if (col.spanRows && vr.kind === 'data') {
        const sp = api.spanAt(col.id, idx);
        cellEl.classList.remove('gg-span', 'gg-span-hidden');
        cellEl.style.height = ''; cellEl.style.zIndex = '';
        if (sp.span > 1) {
          if (sp.start === idx) {
            let hgt = 0;
            for (let k = sp.start; k < sp.start + sp.span; k++) hgt += api.rowHeightAt(k);
            cellEl.style.height = px(hgt);
            cellEl.style.zIndex = '2';
            cellEl.classList.add('gg-span');
            // ⚠️ 칸의 부모는 줄이 아니라 **고정 열 묶음**일 수 있다 — 줄까지 올라가서 켠다
            cellEl.closest('.gg-row')?.classList.add('gg-has-span');
          } else {
            cellEl.replaceChildren();
            cellEl.classList.add('gg-span-hidden');
            return;                       // 속은 안 그린다 — 위 칸이 대신 보여 준다
          }
        }
      }
      const cc = typeof col.cellClass === 'function' ? col.cellClass(value, ctx) : col.cellClass;
      // 띄어쓰기로 여러 개를 줄 수 있게 — `classList.add('a b')` 는 통째로 예외를 던진다(실측: 예제 하나가 통째로 죽었다)
      if (cc) {
        for (const one of cc.split(/\s+/)) if (one) cellEl.classList.add(one);
        cellEl.dataset.cc = cc;
      }
      if (api.isEditable(idx, col.id)) cellEl.classList.add('gg-editable-hint');
      // 조건부 서식 — 플러그인이 있으면 칸을 그린 **뒤에** 덧칠한다.
      // ⚠️ 줄 요소는 다시 쓰이므로 지난번에 입힌 인라인 스타일을 먼저 지운다.
      const fmt = api.store.get('formatPaint') as ((el: HTMLElement, v: CellValue, c: CellContext<T>, col: ResolvedColumn<T>) => void) | undefined;
      if (fmt) {
        cellEl.style.background = ''; cellEl.style.color = '';
        cellEl.style.fontWeight = ''; cellEl.style.fontStyle = ''; cellEl.style.boxShadow = '';
        cellEl.classList.remove('gg-fmt-hasbar');
        fmt(cellEl, value, ctx, col);
      }
    });
  }

  private paintOverlayState(): void {
    const api = this.api;
    const f = api.focus;
    const hasRange = api.selection.ranges.length > 0;
    let activeId = '';
    for (const row of this.rows.values()) {
      const ri = Number(row.dataset.idx);
      row.querySelectorAll<HTMLElement>('.gg-cell').forEach((c) => {
        const id = c.dataset.col!;
        const on = !!f && f.rowIndex === ri && f.columnId === id;
        c.classList.toggle('gg-focus', on);
        c.classList.toggle('gg-in-range', hasRange && api.isCellInRange({ rowIndex: ri, columnId: id }));
        if (on) { activeId = c.id; c.setAttribute('aria-selected', 'true'); }
        else if (c.hasAttribute('aria-selected')) c.removeAttribute('aria-selected');
      });
    }
    // 지금 어느 칸에 있는지 — 칸마다 tabindex 를 돌리는 대신 이 한 줄로 알린다(WAI-ARIA grid 패턴)
    if (activeId) this.el.setAttribute('aria-activedescendant', activeId);
    else this.el.removeAttribute('aria-activedescendant');
  }

  /** 눈에 안 보이는 자리로 소리만 알려 준다(정렬·거르기 결과처럼 화면만 바뀌는 것). */
  private announce(text: string): void {
    if (!this.live || this.live.textContent === text) return;
    this.live.textContent = text;
  }

  private renderOverlay(): void {
    const api = this.api;
    const L = api.locale;
    this.overlay.className = 'gg-overlay';
    if (this.opts.loading) { this.overlay.classList.add('gg-loading'); this.overlay.textContent = ''; this.overlay.style.display = ''; }
    else if (api.rowCount === 0) { this.overlay.textContent = L.noRows; this.overlay.style.display = ''; }
    else this.overlay.style.display = 'none';
  }
}

function cssEsc(s: string): string { return s.replace(/["\\]/g, '\\$&'); }

/** 가장 짧은 시작: `const grid = createGrid('#el', { columns, rows })`. */
export function createGrid<T = any>(container: HTMLElement | string, options: GridUIOptions<T>): Grid<T> {
  return new Grid<T>(container, options);
}

export { clamp };

/** 정렬 화살표 + 몇 번째인지. 문자열로 붙이지 않는다 — 값이 화면 태그가 될 길을 아예 안 만든다. */
function paintSortMark(el: Element, s: { dir: string; index: number } | null | undefined, count: number): void {
  el.replaceChildren();
  if (!s) return;
  el.appendChild(document.createTextNode(s.dir === 'asc' ? '↑' : '↓'));
  if (count > 1) {
    const sup = document.createElement('sup');
    sup.textContent = String(s.index + 1);
    el.appendChild(sup);
  }
}
