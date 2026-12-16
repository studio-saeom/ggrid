/**
 * ggrid 코어 타입.
 *
 * 설계 원칙 하나: **코어는 DOM 을 모른다.** 열·행·정렬·거르기·선택·편집은 전부
 * 순수 계산이고, 화면에 그리는 일은 `@ggrid/grid`(또는 남이 만든 렌더러)가 한다.
 * 그래야 React·Vue·Svelte·순수 JS 어디서든 같은 엔진이 돌고, 테스트도 브라우저 없이 된다.
 */

export type RowId = string | number;

/** 값을 꺼낼 때·넣을 때 넘어오는 문맥. 플러그인이 자기 데이터를 실어 보낼 수 있다. */
export interface CellContext<T = any> {
  row: T;
  rowId: RowId;
  rowIndex: number;
  column: ResolvedColumn<T>;
  api: GridApiLike<T>;
}

export type CellValue = unknown;

export type ColumnType = 'text' | 'number' | 'date' | 'boolean';
export type Align = 'left' | 'center' | 'right';
export type PinSide = 'left' | 'right' | null;

export interface ColumnDef<T = any> {
  /** 없으면 field 를 쓴다. 둘 다 없으면 자동으로 붙인다. */
  id?: string;
  /** 데이터에서 값을 꺼낼 키. `a.b.c` 처럼 점으로 파고들 수 있다. */
  field?: string;
  header?: string;
  width?: number;
  minWidth?: number;
  maxWidth?: number;
  /** 남는 폭을 나눠 갖는 비율. width 보다 우선한다. */
  flex?: number;
  pinned?: PinSide;
  hidden?: boolean;
  sortable?: boolean;
  resizable?: boolean;
  filterable?: boolean;
  editable?: boolean | ((ctx: CellContext<T>) => boolean);
  type?: ColumnType;
  align?: Align;
  /** field 대신 직접 값을 계산한다(합계 열 같은 것). */
  valueGetter?: (ctx: CellContext<T>) => CellValue;
  /** 편집 결과를 데이터에 되돌린다. 없으면 field 자리에 그대로 넣는다. */
  valueSetter?: (ctx: CellContext<T>, value: CellValue) => void;
  /** 화면에 보일 글자로 바꾼다(값 자체는 안 바뀐다). */
  formatter?: (value: CellValue, ctx: CellContext<T>) => string;
  /** 등록된 렌더러 이름 또는 직접 만든 렌더러. */
  renderer?: string;
  rendererParams?: Record<string, unknown>;
  editor?: string;
  editorParams?: Record<string, unknown>;
  comparator?: (a: CellValue, b: CellValue, ra: T, rb: T) => number;
  cellClass?: string | ((value: CellValue, ctx: CellContext<T>) => string | undefined);
  headerClass?: string;
  tooltip?: (value: CellValue, ctx: CellContext<T>) => string | undefined;
  /** 이 열로 묶을 때 쓰는 이름(행 묶기 플러그인). */
  groupable?: boolean;
  /** 합계 줄에서 어떻게 접을지. */
  aggregate?: 'sum' | 'avg' | 'min' | 'max' | 'count' | ((values: CellValue[]) => CellValue);
  /** 값의 순서를 직접 정한다(예: ['대기','진행','완료']). 목록에 없는 값은 뒤로. */
  sortOrder?: unknown[];
  /**
   * **두 줄 보기** — 한 칸에 값 둘(예: 지출 / 예산). 머리는 "지출 / 예산" 이 되고 **각 줄을 따로 정렬**한다.
   * 아랫줄은 작고 흐리게 그린다. 총계 줄에도 둘 다 접힌다.
   */
  secondary?: { field?: string; header: string; type?: ColumnType; valueGetter?: (ctx: CellContext<T>) => CellValue; formatter?: (value: CellValue, ctx: CellContext<T>) => string; aggregate?: ColumnDef<T>['aggregate'] };
  /** 열 그룹(2단 머리). 자식이 있으면 이 열 자체는 화면에 안 나오고 머리만 묶인다. */
  children?: ColumnDef<T>[];
  /**
   * **세로 병합** — 위아래로 값이 같은 칸을 하나로 합친다(보고서에서 늘 요구되는 것).
   * `true` 면 값이 같을 때, 함수면 그 함수가 같다고 할 때 합친다.
   * ⚠️ 정렬·거르기가 바뀌면 붙어 있던 값이 흩어져 병합도 달라진다 — 그때마다 다시 센다.
   */
  spanRows?: boolean | ((a: CellValue, b: CellValue, rowA: T, rowB: T) => boolean);
  /** 플러그인이 자유롭게 쓰는 칸. */
  meta?: Record<string, unknown>;
}

/** 기본값이 다 채워지고 폭이 확정된 열. 렌더러는 이것만 본다. */
export interface ResolvedColumn<T = any> extends ColumnDef<T> {
  /** 속한 열 그룹(2단 머리). 없으면 undefined. */
  group?: { id: string; header: string };
  id: string;
  header: string;
  width: number;
  minWidth: number;
  maxWidth: number;
  pinned: PinSide;
  hidden: boolean;
  sortable: boolean;
  resizable: boolean;
  filterable: boolean;
  type: ColumnType;
  align: Align;
  /** 왼쪽부터의 누적 위치(고정 열은 자기 그룹 안에서의 위치). */
  left: number;
  index: number;
}

export type SortDir = 'asc' | 'desc';
export interface SortSpec { columnId: string; dir: SortDir; /** 두 줄 열의 아랫줄로 정렬할 때 'secondary'. */ part?: 'primary' | 'secondary'; }

export type FilterOp =
  | 'contains' | 'notContains' | 'equals' | 'notEquals'
  | 'startsWith' | 'endsWith' | 'empty' | 'notEmpty'
  | 'gt' | 'gte' | 'lt' | 'lte' | 'between' | 'in';

export interface FilterCondition { op: FilterOp; value?: unknown; value2?: unknown; }
export interface FilterSpec extends FilterCondition {
  columnId: string;
  /** 조건이 둘 이상이면 여기에. `op/value` 는 첫 조건으로 본다. */
  conditions?: FilterCondition[];
  join?: 'and' | 'or';
  /** 직접 만든 조건. 있으면 op 대신 이걸 쓴다. */
  predicate?: (value: CellValue, row: any) => boolean;
}

export interface CellRef { rowIndex: number; columnId: string; }

export interface RangeRef {
  from: CellRef;
  to: CellRef;
}

export interface SelectionState {
  /** 고른 행 id. */
  rows: Set<RowId>;
  /** 드래그로 잡은 네모 범위(여러 개 가능 — ctrl 로 더 잡는다). */
  ranges: RangeRef[];
  anchor: CellRef | null;
}

export type ViewRowKind = 'data' | 'group' | 'total';

export interface ViewRow<T = any> {
  kind: ViewRowKind;
  id: RowId;
  data: T;
  /** 원본 배열에서의 자리. 묶음 줄은 -1. */
  sourceIndex: number;
  /** 화면에서의 자리(0부터). */
  index: number;
  depth: number;
  /** 묶음 줄일 때만. */
  group?: { columnId: string; key: unknown; count: number; expanded: boolean; aggregates?: Record<string, CellValue> };
  height?: number;
}

export interface GridOptions<T = any> {
  columns: ColumnDef<T>[];
  rows?: T[];
  /** 행을 구분하는 키. 없으면 배열 위치를 쓴다(정렬하면 흔들리므로 되도록 준다). */
  getRowId?: (row: T, index: number) => RowId;
  /**
   * 줄 높이. 숫자면 전부 같은 높이(빠른 길), **함수면 줄마다 다르게** 할 수 있다.
   * 가변으로 두면 마스터/디테일·긴 글 줄바꿈·전체폭 줄이 열린다.
   * ⚠️ 같은 줄에는 늘 같은 값을 돌려줘야 한다 — 부를 때마다 달라지면 스크롤이 튄다.
   */
  rowHeight?: number | ((row: T | undefined, index: number) => number);
  headerHeight?: number;
  /** 화면 밖으로 몇 줄을 더 그려 둘지. 스크롤할 때 흰 칸이 안 보이게. */
  overscan?: number;
  /** 여러 열로 동시에 정렬할지. */
  multiSort?: boolean;
  selectionMode?: 'none' | 'cell' | 'row' | 'range';
  editable?: boolean;
  /** 전체 검색어(모든 열을 훑는다). */
  quickFilter?: string;
  plugins?: GridPlugin<T>[];
  locale?: Partial<Locale>;
  /** 위·아래에 고정할 줄(합계·평균 같은 것을 직접 준다). */
  pinnedTopRows?: T[];
  pinnedBottomRows?: T[];
  /** 총계 줄 — 열의 `aggregate` 로 보이는 줄들을 접어 아래(또는 위)에 붙인다. */
  totals?: boolean | 'top' | 'bottom';
  /** 맨 왼쪽에 줄 번호 열. */
  rowNumbers?: boolean;
  /** 서버가 정렬·거르기를 한다 — 코어는 로컬 정렬·거르기를 건너뛰고 이벤트만 낸다. */
  serverSide?: boolean;
  /** 오른콽 도구 패널(열·필터·피벗). true 면 기본 패널 전부. */
  sideBar?: boolean | { panels?: string[]; open?: string | false; width?: number };
}

export interface Locale {
  noRows: string;
  /** 필터 행의 불리언 고르기. */
  all: string;
  yes: string;
  no: string;
  loading: string;
  of: string;
  rows: string;
  selected: string;
  search: string;
  columns: string;
  filter: string;
  sortAsc: string;
  sortDesc: string;
  clearSort: string;
  pinLeft: string;
  pinRight: string;
  unpin: string;
  hideColumn: string;
  autoSize: string;
  group: string;
  ungroup: string;
  expandAll: string;
  collapseAll: string;
  exportCsv: string;
  reset: string;
  apply: string;
  cancel: string;
  /** 쪽 나누기. `{n}` `{p}` 는 숫자가 들어갈 자리다. */
  first: string;
  prev: string;
  next: string;
  last: string;
  rowsTotal: string;   // '총 {n}건'
  pageOf: string;      // '{p} / {n} 쪽'
  perPage: string;     // '{n}개씩'
  showAll: string;
  loadMore: string;
  allLoaded: string;
  /* 도구 패널 */
  findColumn: string;
  moveUp: string;
  moveDown: string;
  clearAll: string;
  noFilters: string;
  quickSearch: string;
  /* 피벗 */
  pivot: string;
  pivotMode: string;
  findField: string;
  empty: string;
  rowAxis: string;
  colAxis: string;
  valueAxis: string;
  toRowAxis: string;
  toColAxis: string;
  toValueAxis: string;
  pickBelow: string;      // '아래에서 {what} 을 누르세요'
  clearPivot: string;
  grandTotal: string;
  sum: string; avg: string; min: string; max: string; count: string;
  /* 나머지 화면 글자 */
  save: string;
  revert: string;
  edited: string;         // '고친 칸 {n}개'
  saving: string;
  printPdf: string;
  chart: string;
  chartBar: string; chartLine: string; chartArea: string; chartPie: string; chartDonut: string;
  savePng: string;
  close: string;
  other: string;
  expand: string;
  collapse: string;
  subtotal: string;       // '{name} 소계'
  menu: string;
  noValues: string;
  /* 열 메뉴 · 필터 */
  remove: string;
  valuesCount: string;    // '{n}개 값'
  andJoin: string;        // 조건 사이 '그리고'
  orJoin: string;
  andLabel: string;       // 고르개의 '그리고 (AND)'
  orLabel: string;
  showAllColumns: string;
  tabValues: string;
  tabConditions: string;
  findValue: string;
  none: string;
  valueLabel: string;
  boolTrue: string;
  boolFalse: string;
  /** 거르기 조건 이름. 열쇠는 FilterOp. */
  ops: Record<string, string>;
  /* 플러그인 화면 글자 */
  csvSelected: string;
  sort: string;
  noSort: string;
  dragToReorder: string;
  dragLocked: string;
  moving: string;
  summaryOn: string;
  summaryOff: string;
  /* 오른쪽 클릭 메뉴 · 값 목록 */
  copy: string;
  copyWithHeaders: string;
  paste: string;
  clear: string;
  selectAll: string;
  selectRow: string;
  deselectRow: string;
  selectAllValues: string;
  moreValues: string;      // '… {n}개 더 — 검색으로 줄이세요'
}

/* ── 이벤트 ──────────────────────────────────────────────────────────── */
export interface GridEventMap<T = any> {
  ready: { api: GridApiLike<T> };
  destroy: {};
  rowsChanged: { rows: T[] };
  viewChanged: { view: ViewRow<T>[] };
  stateChanged: { reason: string };
  sortChanged: { sort: SortSpec[] };
  filterChanged: { filters: FilterSpec[]; quickFilter: string };
  columnsChanged: { columns: ResolvedColumn<T>[]; reason: string };
  columnResized: { columnId: string; width: number };
  columnMoved: { columnId: string; toIndex: number };
  selectionChanged: { selection: SelectionState };
  focusChanged: { cell: CellRef | null };
  cellClick: { cell: CellRef; row: T; value: CellValue; event?: Event };
  cellDblClick: { cell: CellRef; row: T; value: CellValue; event?: Event };
  rowClick: { rowIndex: number; row: T; event?: Event };
  editStart: { cell: CellRef; value: CellValue };
  editCommit: { cell: CellRef; oldValue: CellValue; newValue: CellValue; row: T };
  editCancel: { cell: CellRef };
  scroll: { scrollTop: number; scrollLeft: number };
  cellContextMenu: { cell: CellRef; row: T; value: CellValue; event: MouseEvent };
  /** 데이터가 바뀌어 셀 값이 달라졌을 때(실시간 갱신). 렌더러가 방향에 따라 깜빡인다. */
  cellsChanged: { cells: { rowId: RowId; columnId: string; oldValue: CellValue; newValue: CellValue }[] };
  /** 서버측 모델: 정렬·거르기가 바뀌어 다시 받아와야 할 때. */
  serverRequest: { sort: SortSpec[]; filters: FilterSpec[]; quickFilter: string };
  /** 렌더러가 화면을 다시 그려야 할 때. 코어가 스스로 부른다. */
  invalidate: { what: 'all' | 'rows' | 'columns' | 'overlay' };
}

export type GridEventName = keyof GridEventMap;
export type GridEventHandler<K extends GridEventName, T = any> = (payload: GridEventMap<T>[K]) => void;
export type Unsubscribe = () => void;

/* ── 플러그인 ────────────────────────────────────────────────────────── */


export interface PluginContext<T = any> {
  api: GridApiLike<T>;
  /** 이 플러그인이 건 것만 모아서 한 번에 정리한다(플러그인을 빼면 흔적이 남지 않게). */
  on<K extends GridEventName>(event: K, handler: GridEventHandler<K, T>): Unsubscribe;
  registerRenderer(name: string, renderer: CellRenderer<T>): void;
  registerEditor(name: string, editor: CellEditor<T>): void;
  /** 행 파이프라인에 끼어든다. stage 순서: filter → sort → group. */
  addRowTransform(stage: RowStage, fn: RowTransform<T>, order?: number): Unsubscribe;
  /** 열 머리 메뉴에 항목을 붙인다. */
  addColumnMenuItem(item: ColumnMenuItem<T>): Unsubscribe;
  /** 셀 오른쪽 클릭 메뉴에 항목을 붙인다. */
  addContextMenuItem(item: ContextMenuItem<T>): Unsubscribe;
  /** 오른쪽 도구 패널에 탭을 붙인다(피벗·필터 같은 것). */
  addToolPanel(panel: ToolPanel<T>): Unsubscribe;
  /** 플러그인끼리 주고받는 값 저장소. */
  store: Map<string, unknown>;
}

export interface GridPlugin<T = any> {
  name: string;
  version?: string;
  /** 이 플러그인이 필요로 하는 다른 플러그인 이름. */
  requires?: string[];
  setup(ctx: PluginContext<T>): void | (() => void);
}

export type RowStage = 'filter' | 'sort' | 'group';
export type RowTransform<T = any> = (rows: ViewRow<T>[], api: GridApiLike<T>) => ViewRow<T>[];

export interface ColumnMenuItem<T = any> {
  id: string;
  label: string | ((col: ResolvedColumn<T>) => string);
  icon?: string;
  /** 안 보일 조건. */
  hidden?: (col: ResolvedColumn<T>) => boolean;
  disabled?: (col: ResolvedColumn<T>) => boolean;
  action: (col: ResolvedColumn<T>, api: GridApiLike<T>) => void;
  /** 위에서부터의 순서. 작을수록 위. */
  order?: number;
  separatorBefore?: boolean;
}

export interface ContextMenuItem<T = any> {
  id: string;
  label: string | ((ctx: ContextMenuCtx<T>) => string);
  icon?: string;
  hidden?: (ctx: ContextMenuCtx<T>) => boolean;
  disabled?: (ctx: ContextMenuCtx<T>) => boolean;
  action: (ctx: ContextMenuCtx<T>) => void;
  order?: number;
  separatorBefore?: boolean;
}
export interface ContextMenuCtx<T = any> { cell: CellRef | null; row: T | null; value: CellValue; api: GridApiLike<T>; }

export interface ToolPanel<T = any> {
  id: string;
  title: string;
  icon?: string;
  order?: number;
  /** 패널 요소에 그린다. 정리 함수를 돌려줄 수 있다. */
  render: (el: HTMLElement, api: GridApiLike<T>) => void | (() => void);
}

/* ── 렌더러·편집기 (화면을 그리는 쪽이 구현한다) ───────────────────────── */
export interface CellRendererArgs<T = any> {
  value: CellValue;
  formatted: string;
  ctx: CellContext<T>;
  params?: Record<string, unknown>;
  /** 셀 요소. 여기에 직접 그려 넣는다. */
  el: HTMLElement;
}
export type CellRenderer<T = any> = (args: CellRendererArgs<T>) => void;

export interface CellEditorArgs<T = any> {
  value: CellValue;
  ctx: CellContext<T>;
  params?: Record<string, unknown>;
  el: HTMLElement;
  commit(value: CellValue): void;
  cancel(): void;
}
export interface CellEditorHandle {
  /** 편집을 끝낼 때 값을 꺼낸다. */
  getValue(): CellValue;
  focus?(): void;
  destroy?(): void;
}
export type CellEditor<T = any> = (args: CellEditorArgs<T>) => CellEditorHandle;

/** 렌더러가 코어를 부를 때 쓰는 최소 표면. 순환 참조를 피하려고 따로 뒀다. */
export interface GridApiLike<T = any> {
  readonly options: Required<Pick<GridOptions<T>, 'rowHeight' | 'headerHeight' | 'overscan'>> & GridOptions<T>;
  readonly columns: ResolvedColumn<T>[];
  readonly visibleColumns: ResolvedColumn<T>[];
  readonly view: ViewRow<T>[];
  readonly sourceRows: T[];
  readonly sort: SortSpec[];
  readonly filters: FilterSpec[];
  readonly selection: SelectionState;
  readonly locale: Locale;
  getValue(row: T, column: ResolvedColumn<T>, rowIndex: number): CellValue;
  format(value: CellValue, column: ResolvedColumn<T>, row: T, rowIndex: number): string;
  emit<K extends GridEventName>(event: K, payload: GridEventMap<T>[K]): void;
  on<K extends GridEventName>(event: K, handler: GridEventHandler<K, T>): Unsubscribe;
  [key: string]: any;
}
