import type {
  GridOptions, ColumnDef, ResolvedColumn, ViewRow, SortSpec, FilterSpec, SelectionState,
  CellRef, RangeRef, RowId, CellValue, CellContext, GridEventMap, GridEventName,
  GridEventHandler, Unsubscribe, GridPlugin, PluginContext, RowStage, RowTransform,
  CellRenderer, CellEditor, ColumnMenuItem, Locale, GridApiLike, PinSide,
  ContextMenuItem, ContextMenuCtx, ToolPanel,
} from './types';
import { EventBus } from './events';
import { resolveColumns, layout, applyFlex, measure, getPath, setPath, type ColumnLayout } from './columns';
import { compileFilter, compileQuickFilter, str } from './filters';
import { sortView, cycleSort, secondaryAsColumn } from './sorting';
import { rowRange, rowRangeVariable, buildOffsets, colRange, type RowRange, type ColRange } from './virtual';
import { emptySelection, normalizeRange, cellInRange } from './selection';
import { detectLocale } from './locale';

interface Transform<T> { stage: RowStage; fn: RowTransform<T>; order: number; }
interface EditEntry<T> { rowId: RowId; columnId: string; oldValue: CellValue; newValue: CellValue; row: T; }

const DEFAULTS = { rowHeight: 40, headerHeight: 44, overscan: 6 };

/**
 * 그리드 엔진. **DOM 을 모른다.** 데이터·열·정렬·거르기·선택·편집 상태를 갖고,
 * 바뀌면 이벤트로 알린다. 렌더러는 이벤트를 받아 그리기만 한다.
 */
export class GridCore<T = any> implements GridApiLike<T> {
  readonly options: GridOptions<T> & typeof DEFAULTS;
  readonly locale: Locale;

  private bus = new EventBus<T>();
  private _source: T[] = [];
  private _columns: ResolvedColumn<T>[] = [];
  private _colById = new Map<string, ResolvedColumn<T>>();
  private _overrides = new Map<string, Partial<ResolvedColumn<T>>>();
  private _order: string[] | null = null;         // 열 순서(끌어 옮긴 뒤)
  private _view: ViewRow<T>[] = [];
  private _viewDirty = true;
  private _sort: SortSpec[] = [];
  private _filters: FilterSpec[] = [];
  private _quick = '';
  private _selection: SelectionState = emptySelection();
  private _focus: CellRef | null = null;
  private _editing: CellRef | null = null;
  private _rowIdOf: (row: T, i: number) => RowId;
  private _rowIndexById = new Map<RowId, number>();   // 화면 index
  private transforms: Transform<T>[] = [];
  private renderers = new Map<string, CellRenderer<T>>();
  private editors = new Map<string, CellEditor<T>>();
  private menuItems: ColumnMenuItem<T>[] = [];
  private ctxItems: ContextMenuItem<T>[] = [];
  private panels: ToolPanel<T>[] = [];
  private plugins = new Map<string, { plugin: GridPlugin<T>; teardown: (() => void)[] }>();
  private undoStack: EditEntry<T>[] = [];
  private redoStack: EditEntry<T>[] = [];
  private destroyed = false;

  // 렌더러가 알려 주는 화면 크기·스크롤. 가상 스크롤 계산에 쓴다.
  viewport = { width: 0, height: 0, scrollTop: 0, scrollLeft: 0 };
  /** 플러그인끼리 쓰는 저장소. */
  readonly store = new Map<string, unknown>();

  constructor(options: GridOptions<T>) {
    this.options = { ...DEFAULTS, ...options } as GridOptions<T> & typeof DEFAULTS;
    this.locale = { ...detectLocale(), ...(options.locale || {}) };
    this._rowIdOf = options.getRowId ?? ((_r, i) => i);
    this.setColumns(options.columns);
    this._source = options.rows ?? [];
    this._quick = options.quickFilter ?? '';
    for (const p of options.plugins ?? []) this.use(p);
    this.recompute();
    this.emit('ready', { api: this });
  }

  /* ── 이벤트 ─────────────────────────────────────────────────────── */
  on<K extends GridEventName>(event: K, handler: GridEventHandler<K, T>): Unsubscribe {
    return this.bus.on(event, handler);
  }
  once<K extends GridEventName>(event: K, handler: GridEventHandler<K, T>): Unsubscribe {
    return this.bus.once(event, handler);
  }
  emit<K extends GridEventName>(event: K, payload: GridEventMap<T>[K]): void {
    if (this.destroyed) return;
    this.bus.emit(event, payload);
  }
  private invalidate(what: 'all' | 'rows' | 'columns' | 'overlay' = 'all') {
    this.emit('invalidate', { what });
  }

  /* ── 열 ─────────────────────────────────────────────────────────── */
  get columns(): ResolvedColumn<T>[] { return this._columns; }
  get visibleColumns(): ResolvedColumn<T>[] { return this._columns.filter((c) => !c.hidden); }
  get pinnedLeft(): ResolvedColumn<T>[] { return this.visibleColumns.filter((c) => c.pinned === 'left'); }
  get pinnedRight(): ResolvedColumn<T>[] { return this.visibleColumns.filter((c) => c.pinned === 'right'); }
  get centerColumns(): ResolvedColumn<T>[] { return this.visibleColumns.filter((c) => !c.pinned); }
  column(id: string): ResolvedColumn<T> | undefined { return this._colById.get(id); }
  get layout(): ColumnLayout { return measure(this._columns); }

  setColumns(defs: ColumnDef<T>[]): void {
    (this.options as any).columns = defs;
    this.rebuildColumns('set');
  }

  private rebuildColumns(reason: string): void {
    let defs = this.options.columns;
    if (this.options.rowNumbers && !defs.some((d) => d.id === '__rownum')) {
      defs = [{ id: '__rownum', header: '#', width: 56, minWidth: 40, pinned: 'left', sortable: false, filterable: false,
                resizable: true, align: 'right', type: 'number', headerClass: 'gg-rownum', cellClass: 'gg-rownum',
                valueGetter: ({ rowIndex }) => rowIndex + 1 }, ...defs];
    }
    if (this._order) {
      // 끌어 옮긴 순서를 유지한다. 새로 생긴 열은 뒤에 붙는다.
      const byId = new Map(defs.map((d) => [d.id ?? d.field ?? '', d]));
      const ordered = this._order.map((id) => byId.get(id)).filter(Boolean) as ColumnDef<T>[];
      const rest = defs.filter((d) => !this._order!.includes(d.id ?? d.field ?? ''));
      defs = [...ordered, ...rest];
    }
    this._columns = resolveColumns(defs, this.viewport.width, this._overrides);
    this._colById = new Map(this._columns.map((c) => [c.id, c]));
    // 없어진 열을 가리키는 범위·포커스는 지운다 — 안 그러면 상태줄 같은 플러그인이
    // 옛 열 id 로 값을 꺼내다 터진다(피벗으로 열이 통째로 바뀔 때 실제로 그랬다).
    const has = (id: string) => this._colById.has(id);
    this._selection.ranges = this._selection.ranges.filter((r) => has(r.from.columnId) && has(r.to.columnId));
    if (this._focus && !has(this._focus.columnId)) this._focus = null;
    if (this._editing && !has(this._editing.columnId)) this._editing = null;
    this.emit('columnsChanged', { columns: this._columns, reason });
    this.invalidate('columns');
  }

  /** 렌더러가 폭이 바뀌면 부른다 — flex 열을 다시 나눈다. */
  setViewport(width: number, height: number): void {
    const changed = width !== this.viewport.width;
    this.viewport.width = width;
    this.viewport.height = height;
    if (changed) {
      applyFlex(this._columns, width);
      layout(this._columns);
      this.emit('columnsChanged', { columns: this._columns, reason: 'viewport' });
      this.invalidate('columns');
    }
  }

  setScroll(top: number, left: number): void {
    this.viewport.scrollTop = top;
    this.viewport.scrollLeft = left;
    this.emit('scroll', { scrollTop: top, scrollLeft: left });
  }

  private override(id: string, patch: Partial<ResolvedColumn<T>>): void {
    this._overrides.set(id, { ...(this._overrides.get(id) || {}), ...patch });
  }

  resizeColumn(id: string, width: number): void {
    const col = this._colById.get(id);
    if (!col) return;
    const w = Math.max(col.minWidth, Math.min(width, col.maxWidth));
    // 사람이 손으로 끌었으면 flex 는 끝이다 — 안 그러면 창 크기가 바뀌는 순간 되돌아간다
    this.override(id, { width: w, flex: 0 });
    col.width = w; col.flex = 0;
    layout(this._columns);
    this.emit('columnResized', { columnId: id, width: w });
    this.emit('columnsChanged', { columns: this._columns, reason: 'resize' });
    this.invalidate('columns');
  }

  /** 열 내용에 맞춰 폭을 잰다(렌더러가 글자 폭을 재서 준다). */
  autoSizeColumn(id: string, measured: number): void {
    this.resizeColumn(id, measured + 24);
  }

  pinColumn(id: string, side: PinSide): void {
    if (!this._colById.has(id)) return;
    this.override(id, { pinned: side });
    this.rebuildColumns('pin');
  }

  setColumnVisible(id: string, visible: boolean): void {
    if (!this._colById.has(id)) return;
    this.override(id, { hidden: !visible });
    this.rebuildColumns('visibility');
    this._viewDirty = true; this.recompute();      // 전체 검색은 보이는 열만 훑는다
  }

  moveColumn(id: string, toIndex: number): void {
    const ids = this._columns.map((c) => c.id);
    const from = ids.indexOf(id);
    if (from < 0) return;
    ids.splice(from, 1);
    ids.splice(Math.max(0, Math.min(toIndex, ids.length)), 0, id);
    this._order = ids;
    this.rebuildColumns('move');
    this.emit('columnMoved', { columnId: id, toIndex });
  }

  /** 폭·고정·숨김·순서를 전부 되돌린다. */
  resetColumns(): void {
    this._overrides.clear();
    this._order = null;
    this.rebuildColumns('reset');
  }

  /** 저장해 두고 다음에 되살릴 수 있는 열 상태. */
  getColumnState(): { id: string; width: number; pinned: PinSide; hidden: boolean }[] {
    return this._columns.map((c) => ({ id: c.id, width: c.width, pinned: c.pinned, hidden: c.hidden }));
  }
  setColumnState(state: { id: string; width?: number; pinned?: PinSide; hidden?: boolean }[]): void {
    this._order = state.map((s) => s.id);
    for (const s of state) {
      const patch: Partial<ResolvedColumn<T>> = {};
      if (s.width != null) { patch.width = s.width; patch.flex = 0; }
      if (s.pinned !== undefined) patch.pinned = s.pinned;
      if (s.hidden !== undefined) patch.hidden = s.hidden;
      this.override(s.id, patch);
    }
    this.rebuildColumns('state');
  }

  /* ── 값 ─────────────────────────────────────────────────────────── */
  private ctx(row: T, col: ResolvedColumn<T>, rowIndex: number): CellContext<T> {
    return { row, rowId: this._rowIdOf(row, rowIndex), rowIndex, column: col, api: this };
  }

  getValue(row: T, col: ResolvedColumn<T>, rowIndex = -1): CellValue {
    if (col.valueGetter) return col.valueGetter(this.ctx(row, col, rowIndex));
    return col.field ? getPath(row, col.field) : undefined;
  }

  format(value: CellValue, col: ResolvedColumn<T>, row: T, rowIndex = -1): string {
    if (col.formatter) return col.formatter(value, this.ctx(row, col, rowIndex));
    if (value == null) return '';
    if (col.type === 'number' && typeof value === 'number') return numberFmt.format(value);
    if (col.type === 'date') {
      const d = value instanceof Date ? value : new Date(value as any);
      return isNaN(d.getTime()) ? str(value) : dateFmt.format(d);
    }
    if (col.type === 'boolean') return value ? '✓' : '';
    return str(value);
  }

  /** 셀 값을 바꾼다. 되돌리기 스택에 남기고 이벤트를 낸다. */
  setValue(rowIndex: number, columnId: string, value: CellValue, opts: { record?: boolean } = {}): boolean {
    const vr = this._view[rowIndex];
    const col = this._colById.get(columnId);
    if (!vr || vr.kind !== 'data' || !col) return false;
    const old = this.getValue(vr.data, col, rowIndex);
    if (old === value) return false;
    if (col.valueSetter) col.valueSetter(this.ctx(vr.data, col, rowIndex), value);
    else if (col.field) setPath(vr.data, col.field, value);
    else return false;
    if (opts.record !== false) {
      this.undoStack.push({ rowId: vr.id, columnId, oldValue: old, newValue: value, row: vr.data });
      if (this.undoStack.length > 200) this.undoStack.shift();
      this.redoStack.length = 0;
    }
    this.emit('editCommit', { cell: { rowIndex, columnId }, oldValue: old, newValue: value, row: vr.data });
    // 정렬·거르기 기준이 바뀌었을 수 있다 — 하지만 편집 직후 줄이 튀면 사람이 잃어버린다.
    // 그래서 자리는 그대로 두고 그 줄만 다시 그린다. 다시 정렬하려면 refresh() 를 부른다.
    this.invalidate('rows');
    return true;
  }

  undo(): boolean {
    const e = this.undoStack.pop();
    if (!e) return false;
    this.applyEntry(e, e.oldValue);
    this.redoStack.push(e);
    return true;
  }
  redo(): boolean {
    const e = this.redoStack.pop();
    if (!e) return false;
    this.applyEntry(e, e.newValue);
    this.undoStack.push(e);
    return true;
  }
  private applyEntry(e: EditEntry<T>, value: CellValue) {
    const col = this._colById.get(e.columnId);
    if (!col) return;
    const idx = this._rowIndexById.get(e.rowId) ?? -1;
    if (col.valueSetter) col.valueSetter(this.ctx(e.row, col, idx), value);
    else if (col.field) setPath(e.row, col.field, value);
    this.emit('editCommit', { cell: { rowIndex: idx, columnId: e.columnId }, oldValue: value === e.oldValue ? e.newValue : e.oldValue, newValue: value, row: e.row });
    this.invalidate('rows');
  }
  get canUndo(): boolean { return this.undoStack.length > 0; }
  get canRedo(): boolean { return this.redoStack.length > 0; }

  /* ── 행 ─────────────────────────────────────────────────────────── */
  get sourceRows(): T[] { return this._source; }
  get view(): ViewRow<T>[] { if (this._viewDirty) this.recompute(); return this._view; }
  get rowCount(): number { return this.view.length; }
  rowIdAt(index: number): RowId | undefined { return this.view[index]?.id; }
  rowIndexOf(id: RowId): number { return this._rowIndexById.get(id) ?? -1; }

  setRows(rows: T[]): void {
    this._source = rows;
    this._viewDirty = true;
    this.emit('rowsChanged', { rows });
    this.recompute();
  }
  /** 일부만 갈아 끼운다 — 서버에서 몇 줄만 새로 받았을 때. */
  updateRows(rows: T[], opts: { flash?: boolean; resort?: boolean } = {}): void {
    const byId = new Map<RowId, T>();
    rows.forEach((r, i) => byId.set(this._rowIdOf(r, i), r));
    const changed: { rowId: RowId; columnId: string; oldValue: CellValue; newValue: CellValue }[] = [];
    const cols = this.visibleColumns;
    this._source = this._source.map((r, i) => {
      const id = this._rowIdOf(r, i);
      const nr = byId.get(id);
      if (nr === undefined) return r;
      if (opts.flash !== false) {
        for (const c of cols) {
          const a = this.getValue(r, c, i), b = this.getValue(nr, c, i);
          if (a !== b) changed.push({ rowId: id, columnId: c.id, oldValue: a, newValue: b });
        }
      }
      return nr;
    });
    if (opts.resort === false) {
      // 실시간 시세처럼 **자리는 그대로** 두고 값만 갈아 끼울 때 — 정렬을 다시 하면 줄이 널뛴다
      for (const vr of this._view) { const nr = byId.get(vr.id); if (nr !== undefined) vr.data = nr; }
      if (changed.length) this.emit('cellsChanged', { cells: changed });
      this.invalidate('rows');
      return;
    }
    this._viewDirty = true;
    this.recompute();
    if (changed.length) this.emit('cellsChanged', { cells: changed });
  }
  /** 셀 몇 개를 바꾼다(실시간). `resort:false` 면 줄 자리를 지킨다. */
  patchRow(id: RowId, patch: Partial<T>, opts: { flash?: boolean; resort?: boolean } = { resort: false }): void {
    const idx = this._source.findIndex((r, i) => this._rowIdOf(r, i) === id);
    if (idx < 0) return;
    this.updateRows([{ ...this._source[idx], ...patch }], opts);
  }
  addRows(rows: T[], at = this._source.length): void {
    this._source.splice(at, 0, ...rows);
    this._viewDirty = true;
    this.emit('rowsChanged', { rows: this._source });
    this.recompute();
  }
  removeRows(ids: RowId[]): void {
    const set = new Set(ids);
    this._source = this._source.filter((r, i) => !set.has(this._rowIdOf(r, i)));
    for (const id of ids) this._selection.rows.delete(id);
    this._viewDirty = true;
    this.emit('rowsChanged', { rows: this._source });
    this.recompute();
  }
  /** 정렬·거르기를 다시 계산한다(편집 뒤에 자리를 바로잡고 싶을 때). */
  refresh(): void { this._viewDirty = true; this.recompute(); }

  /**
   * 원본 → 화면 줄. 순서가 곧 규칙이다:
   *   ① 전체검색·열 거르기  ② 플러그인 filter 단계  ③ 정렬  ④ 플러그인 sort 단계
   *   ⑤ 플러그인 group 단계(묶음 줄 삽입·펼침/접힘)
   */
  private recompute(): void {
    this.dropOffsets();        // 줄이 바뀌면 높이 표도 다시 만들어야 한다
    const src = this._source;
    let rows: ViewRow<T>[] = new Array(src.length);
    for (let i = 0; i < src.length; i++) {
      rows[i] = { kind: 'data', id: this._rowIdOf(src[i], i), data: src[i], sourceIndex: i, index: i, depth: 0 };
    }
    if (this.options.serverSide) {
      // 서버가 정렬·거르기를 한다 — 여기서는 플러그인 단계만 태운다
      rows = this.runStage('filter', rows);
      rows = this.runStage('sort', rows);
      rows = this.runStage('group', rows);
      this.finishView(rows);
      return;
    }
    // ① 거르기
    const preds = this._filters
      .map((f) => ({ col: this._colById.get(f.columnId), fn: compileFilter(f, this._colById.get(f.columnId)?.type ?? 'text') }))
      .filter((x): x is { col: ResolvedColumn<T>; fn: (v: CellValue, row: any) => boolean } => !!x.col);
    const quick = compileQuickFilter(this._quick);
    if (preds.length || quick) {
      const vis = this.visibleColumns;
      rows = rows.filter((r) => {
        for (const { col, fn } of preds) if (!fn(this.getValue(r.data, col, r.sourceIndex), r.data)) return false;
        if (quick) {
          let hay = '';
          for (const c of vis) hay += this.format(this.getValue(r.data, c, r.sourceIndex), c, r.data, r.sourceIndex) + ' ';
          if (!quick(hay)) return false;
        }
        return true;
      });
    }
    rows = this.runStage('filter', rows);
    // ③ 정렬
    rows = sortView(rows, this._sort, this._colById, (row, col, idx) => this.getValue(row, col, idx));
    rows = this.runStage('sort', rows);
    // ⑤ 묶기
    rows = this.runStage('group', rows);
    this.finishView(rows);
  }

  private finishView(rows: ViewRow<T>[]): void {
    this._rowIndexById.clear();
    for (let i = 0; i < rows.length; i++) { rows[i].index = i; if (rows[i].kind === 'data') this._rowIndexById.set(rows[i].id, i); }
    this._view = rows;
    this._viewDirty = false;
    // 고른 행이 사라졌으면 선택에서도 뺀다
    if (this._selection.rows.size) {
      for (const id of Array.from(this._selection.rows)) if (!this._rowIndexById.has(id)) this._selection.rows.delete(id);
    }
    this.emit('viewChanged', { view: rows });
    this.invalidate('rows');
  }

  private runStage(stage: RowStage, rows: ViewRow<T>[]): ViewRow<T>[] {
    for (const t of this.transforms) if (t.stage === stage) rows = t.fn(rows, this);
    return rows;
  }

  /* ── 정렬 ───────────────────────────────────────────────────────── */
  get sort(): SortSpec[] { return this._sort; }
  setSort(sort: SortSpec[]): void {
    this._sort = sort.filter((s) => this._colById.get(s.columnId)?.sortable !== false);
    this._viewDirty = true;
    this.emit('sortChanged', { sort: this._sort });
    this.serverRequest();
    this.recompute();
  }
  private serverRequest(): void {
    if (this.options.serverSide) this.emit('serverRequest', { sort: this._sort, filters: this._filters, quickFilter: this._quick });
  }
  /** 머리를 눌렀을 때: 없음 → 오름 → 내림 → 없음. shift 면 여러 열. */
  toggleSort(columnId: string, multi = false, part: 'primary' | 'secondary' = 'primary'): void {
    const col = this._colById.get(columnId);
    if (!col || !col.sortable) return;
    this.setSort(cycleSort(this._sort, columnId, multi || !!this.options.multiSort, part));
  }
  sortOf(columnId: string, part: 'primary' | 'secondary' = 'primary'): { dir: 'asc' | 'desc'; index: number; part: 'primary' | 'secondary' } | null {
    const i = this._sort.findIndex((s) => s.columnId === columnId && (s.part ?? 'primary') === part);
    return i < 0 ? null : { dir: this._sort[i].dir, index: i, part };
  }
  /** 두 줄 열의 아랫줄 값. */
  getSecondary(row: T, col: ResolvedColumn<T>, rowIndex = -1): CellValue {
    return col.secondary ? this.getValue(row, secondaryAsColumn(col), rowIndex) : undefined;
  }
  formatSecondary(value: CellValue, col: ResolvedColumn<T>, row: T, rowIndex = -1): string {
    return col.secondary ? this.format(value, secondaryAsColumn(col), row, rowIndex) : '';
  }

  /* ── 거르기 ─────────────────────────────────────────────────────── */
  get filters(): FilterSpec[] { return this._filters; }
  get quickFilter(): string { return this._quick; }
  setFilter(spec: FilterSpec | null, columnId?: string): void {
    const id = spec?.columnId ?? columnId;
    if (!id) return;
    this._filters = this._filters.filter((f) => f.columnId !== id);
    if (spec) this._filters.push(spec);
    this._viewDirty = true;
    this.emit('filterChanged', { filters: this._filters, quickFilter: this._quick });
    this.serverRequest();
    this.recompute();
  }
  setFilters(specs: FilterSpec[]): void {
    this._filters = specs;
    this._viewDirty = true;
    this.emit('filterChanged', { filters: this._filters, quickFilter: this._quick });
    this.serverRequest();
    this.recompute();
  }
  filterOf(columnId: string): FilterSpec | undefined { return this._filters.find((f) => f.columnId === columnId); }
  setQuickFilter(q: string): void {
    if (q === this._quick) return;
    this._quick = q;
    this._viewDirty = true;
    this.emit('filterChanged', { filters: this._filters, quickFilter: q });
    this.serverRequest();
    this.recompute();
  }
  clearFilters(): void { this._filters = []; this._quick = ''; this._viewDirty = true; this.emit('filterChanged', { filters: [], quickFilter: '' }); this.serverRequest(); this.recompute(); }

  /* ── 선택·포커스 ───────────────────────────────────────────────── */
  get selection(): SelectionState { return this._selection; }
  get focus(): CellRef | null { return this._focus; }
  get editing(): CellRef | null { return this._editing; }

  setFocus(cell: CellRef | null): void {
    if (cell && (cell.rowIndex < 0 || cell.rowIndex >= this.view.length || !this._colById.has(cell.columnId))) return;
    this._focus = cell;
    this.emit('focusChanged', { cell });
    this.invalidate('overlay');
  }

  /** 포커스를 방향키로 옮긴다. 보이는 열만 밟는다. */
  moveFocus(dRow: number, dCol: number): CellRef | null {
    const vis = this.visibleColumns;
    if (!vis.length || !this.view.length) return null;
    const cur = this._focus ?? { rowIndex: 0, columnId: vis[0].id };
    let ci = vis.findIndex((c) => c.id === cur.columnId);
    if (ci < 0) ci = 0;
    const r = Math.max(0, Math.min(cur.rowIndex + dRow, this.view.length - 1));
    const c = Math.max(0, Math.min(ci + dCol, vis.length - 1));
    const next = { rowIndex: r, columnId: vis[c].id };
    this.setFocus(next);
    return next;
  }

  selectRow(id: RowId, opts: { add?: boolean; toggle?: boolean } = {}): void {
    if (this.options.selectionMode === 'none') return;
    const sel = this._selection;
    if (!opts.add && !opts.toggle) sel.rows.clear();
    if (opts.toggle && sel.rows.has(id)) sel.rows.delete(id); else sel.rows.add(id);
    this.emit('selectionChanged', { selection: sel });
    this.invalidate('rows');
  }
  selectRows(ids: RowId[], add = false): void {
    if (!add) this._selection.rows.clear();
    for (const id of ids) this._selection.rows.add(id);
    this.emit('selectionChanged', { selection: this._selection });
    this.invalidate('rows');
  }
  selectAll(): void { this.selectRows(this.view.filter((r) => r.kind === 'data').map((r) => r.id)); }
  /** 시작 줄과 끝 줄 사이를 전부 고른다(shift 클릭). */
  selectRowRange(fromIndex: number, toIndex: number, add = true): void {
    const [a, b] = fromIndex <= toIndex ? [fromIndex, toIndex] : [toIndex, fromIndex];
    const ids: RowId[] = [];
    for (let i = a; i <= b; i++) { const r = this.view[i]; if (r && r.kind === 'data') ids.push(r.id); }
    this.selectRows(ids, add);
  }
  isRowSelected(id: RowId): boolean { return this._selection.rows.has(id); }
  get selectedRows(): T[] {
    const out: T[] = [];
    for (const r of this.view) if (r.kind === 'data' && this._selection.rows.has(r.id)) out.push(r.data);
    return out;
  }

  setRange(range: RangeRef | null, add = false): void {
    const sel = this._selection;
    if (!add) sel.ranges = [];
    if (range) {
      const vis = this.visibleColumns;
      const idx = (id: string) => vis.findIndex((c) => c.id === id);
      sel.ranges.push(normalizeRange(range, idx, (i) => vis[i]?.id ?? id0(vis)));
    }
    this.emit('selectionChanged', { selection: sel });
    this.invalidate('overlay');
  }
  isCellInRange(cell: CellRef): boolean {
    if (!this._selection.ranges.length) return false;
    const vis = this.visibleColumns;
    const idx = (id: string) => vis.findIndex((c) => c.id === id);
    return this._selection.ranges.some((r) => cellInRange(cell, r, idx));
  }
  clearSelection(): void {
    this._selection = emptySelection();
    this.emit('selectionChanged', { selection: this._selection });
    this.invalidate('all');
  }

  /** 범위(없으면 포커스 셀)의 값을 탭·줄바꿈 글자로. 클립보드 복사에 쓴다. */
  rangeToText(range?: RangeRef, useFormatted = true): string {
    const vis = this.visibleColumns;
    const r = range ?? this._selection.ranges[0] ?? (this._focus ? { from: this._focus, to: this._focus } : null);
    if (!r) return '';
    const c1 = vis.findIndex((c) => c.id === r.from.columnId), c2 = vis.findIndex((c) => c.id === r.to.columnId);
    const lines: string[] = [];
    for (let i = r.from.rowIndex; i <= r.to.rowIndex; i++) {
      const vr = this.view[i]; if (!vr) continue;
      const cells: string[] = [];
      for (let j = Math.min(c1, c2); j <= Math.max(c1, c2); j++) {
        const col = vis[j]; if (!col) continue;
        const v = vr.kind === 'data' ? this.getValue(vr.data, col, i) : undefined;
        cells.push(useFormatted ? this.format(v, col, vr.data, i) : str(v));
      }
      lines.push(cells.join('\t'));
    }
    return lines.join('\n');
  }

  /** 붙여넣기 — 포커스 셀부터 오른쪽·아래로 채운다. 편집 불가 열은 건너뛴다. */
  pasteText(text: string, at?: CellRef): number {
    const start = at ?? this._focus;
    if (!start) return 0;
    const vis = this.visibleColumns;
    const c0 = vis.findIndex((c) => c.id === start.columnId);
    const lines = text.replace(/\r/g, '').split('\n');
    if (lines[lines.length - 1] === '') lines.pop();
    let n = 0;
    lines.forEach((line, di) => {
      const r = start.rowIndex + di;
      line.split('\t').forEach((cell, dj) => {
        const col = vis[c0 + dj];
        if (!col || !this.isEditable(r, col.id)) return;
        if (this.setValue(r, col.id, coerce(cell, col.type))) n++;
      });
    });
    return n;
  }

  /* ── 편집 ───────────────────────────────────────────────────────── */
  isEditable(rowIndex: number, columnId: string): boolean {
    const col = this._colById.get(columnId), vr = this.view[rowIndex];
    if (!col || !vr || vr.kind !== 'data') return false;
    const e = col.editable ?? this.options.editable ?? false;
    return typeof e === 'function' ? !!e(this.ctx(vr.data, col, rowIndex)) : !!e;
  }
  startEdit(cell: CellRef): boolean {
    if (!this.isEditable(cell.rowIndex, cell.columnId)) return false;
    if (this._editing) this.cancelEdit();
    this._editing = cell;
    this.setFocus(cell);
    const vr = this.view[cell.rowIndex], col = this._colById.get(cell.columnId)!;
    this.emit('editStart', { cell, value: this.getValue(vr.data, col, cell.rowIndex) });
    return true;
  }
  commitEdit(value: CellValue): void {
    const cell = this._editing;
    if (!cell) return;
    this._editing = null;
    this.setValue(cell.rowIndex, cell.columnId, value);
    this.invalidate('overlay');
  }
  cancelEdit(): void {
    const cell = this._editing;
    if (!cell) return;
    this._editing = null;
    this.emit('editCancel', { cell });
    this.invalidate('overlay');
  }

  /* ── 세트 필터용 고유값 ─────────────────────────────────────────── */
  /**
   * 한 열의 고유값과 개수. 엑셀식 체크박스 필터가 쓴다.
   * **이 열의 필터는 뺀 채로** 다른 필터만 적용한 행에서 센다 — 안 그러면 한 번 고르고 나면
   * 나머지 값이 목록에서 사라져 되돌릴 수 없다(엑셀도 그렇게 한다).
   */
  distinctValues(columnId: string, opts: { limit?: number; source?: 'filtered' | 'all' } = {}): { value: CellValue; label: string; count: number }[] {
    const col = this._colById.get(columnId);
    if (!col) return [];
    const others = this._filters.filter((f) => f.columnId !== columnId)
      .map((f) => ({ col: this._colById.get(f.columnId), fn: compileFilter(f, this._colById.get(f.columnId)?.type ?? 'text') }))
      .filter((x): x is { col: ResolvedColumn<T>; fn: (v: CellValue, row: any) => boolean } => !!x.col);
    const counts = new Map<string, { value: CellValue; label: string; count: number }>();
    const src = this._source;
    for (let i = 0; i < src.length; i++) {
      const row = src[i];
      if (opts.source !== 'all') {
        let ok = true;
        for (const { col: c, fn } of others) if (!fn(this.getValue(row, c, i), row)) { ok = false; break; }
        if (!ok) continue;
      }
      const v = this.getValue(row, col, i);
      const key = v == null ? '' : String(v);
      let e = counts.get(key);
      if (!e) counts.set(key, (e = { value: v == null || v === '' ? null : v, label: this.format(v, col, row, i), count: 0 }));
      e.count++;
    }
    const out = Array.from(counts.values());
    out.sort((a, b) => (a.value == null ? 1 : b.value == null ? -1 : compareValuesLoose(a.value, b.value, col.type)));
    return opts.limit ? out.slice(0, opts.limit) : out;
  }

  /* ── 총계·고정 줄 ──────────────────────────────────────────────── */
  /** `aggregate` 가 있는 열을 **보이는 데이터 줄**로 접은 총계. 없으면 null. */
  totalsRow(): Record<string, CellValue> | null {
    const cols = this._columns.filter((c) => c.aggregate || c.secondary?.aggregate);
    if (!cols.length) return null;
    const out: Record<string, CellValue> = {};
    const rows = this.view.filter((r) => r.kind === 'data');
    for (const c of cols) {
      const vals = rows.map((r) => this.getValue(r.data, c, r.index));
      if (c.aggregate) out[c.id] = aggregateValues(vals, c.aggregate);
      if (c.secondary) {
        const c2 = secondaryAsColumn(c);
        out[c.id + '::2'] = aggregateValues(rows.map((r) => this.getValue(r.data, c2, r.index)), c2.aggregate ?? c.aggregate!);
      }
    }
    return out;
  }
  get pinnedTopRows(): T[] { return this.options.pinnedTopRows ?? []; }
  get pinnedBottomRows(): T[] { return this.options.pinnedBottomRows ?? []; }
  setPinnedRows(top?: T[], bottom?: T[]): void {
    if (top !== undefined) (this.options as any).pinnedTopRows = top;
    if (bottom !== undefined) (this.options as any).pinnedBottomRows = bottom;
    this.invalidate('rows');
  }

  contextMenuItems(ctx: ContextMenuCtx<T>): ContextMenuItem<T>[] {
    return this.ctxItems.filter((m) => !(m.hidden && m.hidden(ctx)));
  }
  get toolPanels(): ToolPanel<T>[] { return this.panels; }

  /* ── 가상 스크롤 도우미(렌더러용) ─────────────────────────────── */
  /* ── 줄 높이 ───────────────────────────────────────────────────────
   * 기본은 전부 같은 높이다(나눗셈 두 번이면 끝). 줄마다 다를 수 있게 되면
   * **마스터/디테일·긴 글 줄바꿈·전체폭 줄**이 한꺼번에 열린다.
   *
   * 다를 때는 누적 높이 표를 만들어 이진 탐색한다. 표는 뷰가 바뀔 때만 다시 만든다 —
   * 스크롤할 때마다 만들면 10만 줄에서 프레임을 놓친다.
   */
  private _offsets: number[] | null = null;

  /** 줄 높이가 함수면 가변이다. */
  get variableRows(): boolean { return typeof this.options.rowHeight === 'function'; }

  /** i 번째 줄의 높이. */
  rowHeightAt(i: number): number {
    const rh = this.options.rowHeight as number | ((row: T | undefined, index: number) => number);
    if (typeof rh !== 'function') return rh;
    const vr = this._view[i];
    const h = rh(vr?.kind === 'data' ? vr.data : undefined, i);
    return Number.isFinite(h) && h > 0 ? h : DEFAULTS.rowHeight;
  }

  /** i 번째 줄의 윗변 y. */
  rowTop(i: number): number {
    if (!this.variableRows) return i * (this.options.rowHeight as number);
    const off = this.offsets();
    return off[Math.max(0, Math.min(i, off.length - 1))];
  }

  private offsets(): number[] {
    if (this._offsets && this._offsets.length === this.view.length + 1) return this._offsets;
    const hs = new Array(this.view.length);
    for (let i = 0; i < hs.length; i++) hs[i] = this.rowHeightAt(i);
    return (this._offsets = buildOffsets(hs));
  }
  /** 뷰가 바뀌면 표를 버린다(줄 수·내용이 달라졌으니 높이도 달라진다). */
  private dropOffsets(): void { this._offsets = null; }

  /**
   * **줄 높이가 달라졌다**고 알린다 — 줄 수는 그대로인데 높이만 바뀌는 경우(펼치기 등).
   * ⚠️ 이게 없으면 누적 높이 표가 옛것 그대로라, 펼친 줄만 커지고 **아래 줄들이 안 밀린다**
   *    (실측: 상세를 열었는데 다음 줄이 그 위에 겹쳤다).
   */
  refreshRowHeights(): void {
    this.dropOffsets();
    this.invalidate('all');
  }

  /**
   * i 번째 줄에서 이 열의 병합 구간. `{ start, span }` — start 는 구간의 첫 줄.
   * 화면 밖에서 시작한 구간도 찾아야 하므로 **위로 거슬러 올라간다**(한계 500줄).
   */
  spanAt(columnId: string, i: number): { start: number; span: number } {
    const col = this._colById.get(columnId);
    const rule = col?.spanRows;
    if (!col || !rule) return { start: i, span: 1 };
    const same = (a: number, b: number): boolean => {
      const ra = this.view[a], rb = this.view[b];
      if (!ra || !rb || ra.kind !== 'data' || rb.kind !== 'data') return false;
      const va = this.getValue(ra.data, col, a), vb = this.getValue(rb.data, col, b);
      return typeof rule === 'function' ? rule(va, vb, ra.data, rb.data) : va === vb;
    };
    const LIMIT = 500;
    let start = i;
    while (start > 0 && i - start < LIMIT && same(start - 1, start)) start--;
    let end = i;
    const n = this.view.length;
    while (end + 1 < n && end - start < LIMIT && same(end, end + 1)) end++;
    return { start, span: end - start + 1 };
  }

  visibleRowRange(): RowRange {
    if (this.variableRows) {
      return rowRangeVariable(this.viewport.scrollTop, this.viewport.height, this.offsets(), this.options.overscan);
    }
    return rowRange(this.viewport.scrollTop, this.viewport.height, this.options.rowHeight as number, this.view.length, this.options.overscan);
  }
  visibleCenterColRange(): ColRange {
    const c = this.centerColumns;
    return colRange(this.viewport.scrollLeft, Math.max(0, this.viewport.width - this.layout.left - this.layout.right),
                    c.map((x) => x.left), c.map((x) => x.width), 1);
  }
  get totalHeight(): number {
    if (!this.variableRows) return this.view.length * (this.options.rowHeight as number);
    const off = this.offsets();
    return off[off.length - 1] ?? 0;
  }

  /* ── 플러그인 ───────────────────────────────────────────────────── */
  use(plugin: GridPlugin<T>): this {
    if (this.plugins.has(plugin.name)) return this;
    for (const req of plugin.requires ?? []) {
      if (!this.plugins.has(req)) throw new Error(`[ggrid] 플러그인 '${plugin.name}' 은(는) '${req}' 이 먼저 필요합니다`);
    }
    const teardown: (() => void)[] = [];
    const track = (u: Unsubscribe) => { teardown.push(u); return u; };
    const ctx: PluginContext<T> = {
      api: this,
      on: (e, h) => track(this.on(e, h)),
      registerRenderer: (name, r) => { this.renderers.set(name, r); teardown.push(() => this.renderers.delete(name)); },
      registerEditor: (name, e) => { this.editors.set(name, e); teardown.push(() => this.editors.delete(name)); },
      addRowTransform: (stage, fn, order = 0) => {
        const t: Transform<T> = { stage, fn, order };
        this.transforms.push(t);
        this.transforms.sort((a, b) => a.order - b.order);
        this._viewDirty = true;
        return track(() => { this.transforms = this.transforms.filter((x) => x !== t); this._viewDirty = true; });
      },
      addColumnMenuItem: (item) => {
        this.menuItems.push(item);
        this.menuItems.sort((a, b) => (a.order ?? 100) - (b.order ?? 100));
        return track(() => { this.menuItems = this.menuItems.filter((x) => x !== item); });
      },
      addContextMenuItem: (item) => {
        this.ctxItems.push(item);
        this.ctxItems.sort((a, b) => (a.order ?? 100) - (b.order ?? 100));
        return track(() => { this.ctxItems = this.ctxItems.filter((x) => x !== item); });
      },
      addToolPanel: (panel) => {
        this.panels.push(panel);
        this.panels.sort((a, b) => (a.order ?? 100) - (b.order ?? 100));
        this.emit('stateChanged', { reason: 'toolPanels' });
        return track(() => { this.panels = this.panels.filter((x) => x !== panel); this.emit('stateChanged', { reason: 'toolPanels' }); });
      },
      store: this.store,
    };
    const ret = plugin.setup(ctx);
    if (typeof ret === 'function') teardown.push(ret);
    this.plugins.set(plugin.name, { plugin, teardown });
    if (!this.destroyed && this._source.length) { this._viewDirty = true; this.recompute(); }
    return this;
  }
  unuse(name: string): void {
    const p = this.plugins.get(name);
    if (!p) return;
    for (const t of p.teardown.reverse()) { try { t(); } catch (e) { console.error(e); } }
    this.plugins.delete(name);
    this._viewDirty = true;
    this.recompute();
  }
  hasPlugin(name: string): boolean { return this.plugins.has(name); }
  get pluginNames(): string[] { return Array.from(this.plugins.keys()); }
  renderer(name: string | undefined): CellRenderer<T> | undefined { return name ? this.renderers.get(name) : undefined; }
  editor(name: string | undefined): CellEditor<T> | undefined { return name ? this.editors.get(name) : undefined; }
  columnMenuItems(col: ResolvedColumn<T>): ColumnMenuItem<T>[] {
    return this.menuItems.filter((m) => !(m.hidden && m.hidden(col)));
  }

  destroy(): void {
    if (this.destroyed) return;
    for (const name of Array.from(this.plugins.keys()).reverse()) this.unuse(name);
    this.emit('destroy', {});
    this.destroyed = true;
    this.bus.clear();
  }
}

/** 합계 계산(총계 줄·묶음 줄이 함께 쓴다). */
export function aggregateValues(values: CellValue[], how: NonNullable<ResolvedColumn['aggregate']>): CellValue {
  if (typeof how === 'function') return how(values);
  const nums = values.map((v) => (typeof v === 'number' ? v : Number(v))).filter((n) => Number.isFinite(n));
  switch (how) {
    case 'count': return values.filter((v) => v != null && v !== '').length;
    case 'sum': return nums.reduce((a, b) => a + b, 0);
    case 'avg': return nums.length ? Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 100) / 100 : null;
    case 'min': return nums.length ? Math.min(...nums) : null;
    case 'max': return nums.length ? Math.max(...nums) : null;
  }
  return undefined;
}

function compareValuesLoose(a: CellValue, b: CellValue, type: string): number {
  if (type === 'number') return (Number(a) || 0) - (Number(b) || 0);
  return String(a).localeCompare(String(b), undefined, { numeric: true });
}

const numberFmt = new Intl.NumberFormat();
const dateFmt = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: '2-digit', day: '2-digit' });

function id0<T>(vis: ResolvedColumn<T>[]): string { return vis[0]?.id ?? ''; }

/** 붙여넣은 글자를 열 타입에 맞는 값으로. */
export function coerce(text: string, type: string): CellValue {
  if (type === 'number') { const n = Number(text.replace(/[,\s]/g, '')); return Number.isFinite(n) ? n : text; }
  if (type === 'boolean') { const s = text.trim().toLowerCase(); return ['true', '1', 'y', 'yes', '✓', '예'].includes(s); }
  return text;
}
