import type { Locale } from './types';

export const ko: Locale = {
  noRows: '표시할 행이 없습니다', loading: '불러오는 중…', of: '/', rows: '행', selected: '선택',
  search: '검색', columns: '열', filter: '거르기', sortAsc: '오름차순', sortDesc: '내림차순',
  clearSort: '정렬 해제', pinLeft: '왼쪽에 고정', pinRight: '오른쪽에 고정', unpin: '고정 해제',
  hideColumn: '열 숨기기', autoSize: '폭 자동 맞춤', group: '이 열로 묶기', ungroup: '묶기 해제',
  expandAll: '모두 펼치기', collapseAll: '모두 접기', exportCsv: 'CSV 내보내기',
  reset: '초기화', apply: '적용', cancel: '취소',
  all: '전체', yes: '예', no: '아니오',
  first: '처음', prev: '이전', next: '다음', last: '맨끝',
  rowsTotal: '총 {n}건', pageOf: '{p} / {n} 쪽', perPage: '{n}개씩',
  showAll: '전체', loadMore: '더 보기', allLoaded: '마지막입니다',
  findColumn: '열 찾기', moveUp: '위로', moveDown: '아래로', clearAll: '전부 해제',
  noFilters: '걸린 필터가 없습니다.\n열 머리의 ⋮ 메뉴에서 거릅니다.', quickSearch: '전체 검색',
  pivot: '피벗', pivotMode: '피벗 모드', findField: '필드 찾기', empty: '비우기',
  rowAxis: '행 (세로 축)', colAxis: '열 (가로 축)', valueAxis: '값',
  toRowAxis: '행 축으로', toColAxis: '열 축으로', toValueAxis: '값으로(합계)',
  pickBelow: '아래에서 {what} 을 누르세요', clearPivot: '피벗 해제', grandTotal: '총계',
  sum: '합계', avg: '평균', min: '최소', max: '최대', count: '개수',
  save: '저장', revert: '되돌리기', edited: '고친 칸 {n}개', saving: '저장 중…',
  printPdf: '인쇄 · PDF', chart: '차트',
  chartBar: '막대', chartLine: '선', chartArea: '면', chartPie: '파이', chartDonut: '도넛',
  savePng: 'PNG 저장', close: '닫기', other: '기타',
  expand: '펼치기', collapse: '접기', subtotal: '{name} 소계', menu: '메뉴', noValues: '그릴 값이 없습니다',
  remove: '해제', valuesCount: '{n}개 값', andJoin: '그리고', orJoin: '또는',
  andLabel: '그리고 (AND)', orLabel: '또는 (OR)', showAllColumns: '열 전부 보이기',
  tabValues: '값', tabConditions: '조건', findValue: '값 찾기', none: '없음',
  valueLabel: '값', boolTrue: '참 (✓)', boolFalse: '거짓',
  ops: {
    contains: '포함', notContains: '포함 안 함', equals: '같음', notEquals: '같지 않음',
    startsWith: '~로 시작', endsWith: '~로 끝', empty: '비어 있음', notEmpty: '비어 있지 않음',
    gt: '초과 >', gte: '이상 ≥', lt: '미만 <', lte: '이하 ≤', between: '사이', in: '목록 중',
  },
  csvSelected: '선택한 행만 CSV', sort: '정렬', noSort: '정렬 없음',
  dragToReorder: '끌어서 순서 바꾸기', dragLocked: '정렬을 끄면 순서를 바꿀 수 있습니다', moving: '옮기는 중',
  summaryOn: '이 열로 중간 요약', summaryOff: '중간 요약 해제',
  copy: '복사', copyWithHeaders: '머리글과 함께 복사', paste: '붙여넣기', clear: '비우기',
  selectAll: '전체 선택', selectRow: '이 행 선택', deselectRow: '이 행 선택 해제',
  selectAllValues: '(전체 선택)', moreValues: '… {n}개 더 — 검색으로 줄이세요',
};

export const en: Locale = {
  noRows: 'No rows to show', loading: 'Loading…', of: 'of', rows: 'rows', selected: 'selected',
  search: 'Search', columns: 'Columns', filter: 'Filter', sortAsc: 'Sort ascending',
  sortDesc: 'Sort descending', clearSort: 'Clear sort', pinLeft: 'Pin left', pinRight: 'Pin right',
  unpin: 'Unpin', hideColumn: 'Hide column', autoSize: 'Autosize', group: 'Group by this column',
  ungroup: 'Ungroup', expandAll: 'Expand all', collapseAll: 'Collapse all', exportCsv: 'Export CSV',
  reset: 'Reset', apply: 'Apply', cancel: 'Cancel',
  all: 'All', yes: 'Yes', no: 'No',
  first: 'First', prev: 'Prev', next: 'Next', last: 'Last',
  rowsTotal: '{n} rows', pageOf: 'Page {p} of {n}', perPage: '{n} / page',
  showAll: 'All', loadMore: 'Load more', allLoaded: 'That is everything',
  findColumn: 'Find a column', moveUp: 'Move up', moveDown: 'Move down', clearAll: 'Clear all',
  noFilters: 'No filters are set.\nUse the ⋮ menu on a column header.', quickSearch: 'Search all',
  pivot: 'Pivot', pivotMode: 'Pivot mode', findField: 'Find a field', empty: 'Clear',
  rowAxis: 'Rows', colAxis: 'Columns', valueAxis: 'Values',
  toRowAxis: 'Add to rows', toColAxis: 'Add to columns', toValueAxis: 'Add to values (sum)',
  pickBelow: 'Pick {what} from the list below', clearPivot: 'Clear pivot', grandTotal: 'Total',
  sum: 'Sum', avg: 'Avg', min: 'Min', max: 'Max', count: 'Count',
  save: 'Save', revert: 'Revert', edited: '{n} cells edited', saving: 'Saving…',
  printPdf: 'Print / PDF', chart: 'Chart',
  chartBar: 'Bar', chartLine: 'Line', chartArea: 'Area', chartPie: 'Pie', chartDonut: 'Donut',
  savePng: 'Save PNG', close: 'Close', other: 'Other',
  expand: 'Expand', collapse: 'Collapse', subtotal: '{name} subtotal', menu: 'Menu', noValues: 'Nothing to chart',
  remove: 'Remove', valuesCount: '{n} values', andJoin: 'and', orJoin: 'or',
  andLabel: 'And (AND)', orLabel: 'Or (OR)', showAllColumns: 'Show all columns',
  tabValues: 'Values', tabConditions: 'Conditions', findValue: 'Find a value', none: 'None',
  valueLabel: 'Value', boolTrue: 'True (✓)', boolFalse: 'False',
  ops: {
    contains: 'contains', notContains: 'does not contain', equals: 'equals', notEquals: 'does not equal',
    startsWith: 'starts with', endsWith: 'ends with', empty: 'is empty', notEmpty: 'is not empty',
    gt: 'greater than >', gte: 'at least ≥', lt: 'less than <', lte: 'at most ≤', between: 'between', in: 'one of',
  },
  csvSelected: 'Selected rows to CSV', sort: 'Sort', noSort: 'No sorting',
  dragToReorder: 'Drag to reorder', dragLocked: 'Turn sorting off to reorder', moving: 'Moving',
  summaryOn: 'Subtotal by this column', summaryOff: 'Clear subtotals',
  copy: 'Copy', copyWithHeaders: 'Copy with headers', paste: 'Paste', clear: 'Clear',
  selectAll: 'Select all', selectRow: 'Select this row', deselectRow: 'Deselect this row',
  selectAllValues: '(Select all)', moreValues: '… {n} more — narrow it with search',
};

export const locales: Record<string, Locale> = { ko, en };

/** 앱이 통째로 정한 언어. `setDefaultLocale()` 로 넣는다. */
let forced: Locale | null = null;

/**
 * 앱 전체의 기본 언어를 정한다.
 *
 * 🔴 이게 없으면 **브라우저 언어를 따라간다** — 한국어 브라우저로 영어 화면을 열면
 *    표 안 글자만 한글로 남는다(실측: 영어 문서의 도구 패널 탭이 '열 · 거르기 · 피벗' 이었다).
 *    화면의 언어를 아는 것은 앱이지 브라우저가 아니다.
 */
export function setDefaultLocale(l: Locale | string | null): void {
  forced = typeof l === 'string' ? (locales[l] ?? null) : l;
}

/** 앱이 정한 언어 → 브라우저 언어 → 영어 순으로 고른다. */
export function detectLocale(): Locale {
  if (forced) return forced;
  const lang = (typeof navigator !== 'undefined' && navigator.language) || 'en';
  return locales[lang.slice(0, 2)] ?? en;
}
