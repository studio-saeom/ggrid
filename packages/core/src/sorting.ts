import type { SortSpec, SortDir, ResolvedColumn, CellValue, ViewRow } from './types';
import { num, time } from './filters';

/**
 * 타입별 비교. 빈 값은 **항상 뒤로** 보낸다(오름·내림 상관없이).
 * 빈 칸이 맨 위에 몰려 있으면 정렬한 게 아니라 고장난 것처럼 보인다.
 */
export function compareValues(a: CellValue, b: CellValue, type: string): number {
  const ae = a == null || a === '', be = b == null || b === '';
  if (ae && be) return 0;
  if (ae) return 1;
  if (be) return -1;
  if (type === 'number') {
    const x = num(a), y = num(b);
    if (x == null && y == null) return 0;
    if (x == null) return 1;
    if (y == null) return -1;
    return x - y;
  }
  if (type === 'date') {
    const x = time(a), y = time(b);
    if (x == null && y == null) return 0;
    if (x == null) return 1;
    if (y == null) return -1;
    return x - y;
  }
  if (type === 'boolean') return (a ? 1 : 0) - (b ? 1 : 0);
  return collator.compare(String(a), String(b));
}

// 한글·숫자 섞인 글자를 사람 순서로(‘항목2’ 가 ‘항목10’ 앞에)
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

export function sortView<T>(
  rows: ViewRow<T>[],
  sort: SortSpec[],
  colById: Map<string, ResolvedColumn<T>>,
  getValue: (row: T, col: ResolvedColumn<T>, idx: number) => CellValue,
): ViewRow<T>[] {
  const specs = sort
    .map((s) => ({ s, col: colById.get(s.columnId) }))
    .filter((x): x is { s: SortSpec; col: ResolvedColumn<T> } => !!x.col);
  if (!specs.length) return rows;

  // 비교 중에 getValue 를 반복해서 부르면 valueGetter 가 비싼 열에서 느려진다 →
  // 정렬 키를 한 번 뽑아 둔다(Schwartzian transform).
  const keyed = rows.map((r, i) => ({
    r,
    i,
    k: specs.map(({ s, col }) => (r.kind === 'data'
      ? (s.part === 'secondary' && col.secondary ? getValue(r.data, secondaryAsColumn(col), r.sourceIndex) : getValue(r.data, col, r.sourceIndex))
      : null)),
  }));
  keyed.sort((x, y) => {
    for (let j = 0; j < specs.length; j++) {
      const { s, col } = specs[j];
      const av = x.k[j], bv = y.k[j];
      // 빈 값은 **방향과 무관하게** 뒤로. 비교값을 그냥 뒤집으면 내림차순에서
      // 빈 칸이 맨 위로 몰려 올라온다(실제로 그랬다).
      const ae = av == null || av === '', be = bv == null || bv === '';
      if (ae !== be) return ae ? 1 : -1;
      if (ae && be) continue;
      let c: number;
      const type = s.part === 'secondary' && col.secondary ? (col.secondary.type ?? col.type) : col.type;
      if (col.sortOrder && s.part !== 'secondary') {
        // 사람이 정한 순서(예: 대기 → 진행 → 완료). 목록에 없는 값은 뒤에서 타입 비교.
        const ia = orderIndex(col, av), ib = orderIndex(col, bv);
        c = ia !== ib ? ia - ib : compareValues(av, bv, type);
      } else {
        c = col.comparator && s.part !== 'secondary' ? col.comparator(av, bv, x.r.data, y.r.data) : compareValues(av, bv, type);
      }
      if (c !== 0) return s.dir === 'asc' ? c : -c;
    }
    return x.i - y.i;            // 같으면 원래 순서 유지(안정 정렬)
  });
  return keyed.map((k) => k.r);
}

/** 두 줄 열의 아랫줄을 **열 하나처럼** 다룬다(값 꺼내기·포맷에 같은 길을 쓰려고). */
export function secondaryAsColumn<T>(col: ResolvedColumn<T>): ResolvedColumn<T> {
  const s = col.secondary!;
  return { ...col, id: col.id + '::2', header: s.header, field: s.field ?? col.field, type: s.type ?? col.type,
           valueGetter: s.valueGetter, formatter: s.formatter, aggregate: s.aggregate ?? col.aggregate, secondary: undefined } as ResolvedColumn<T>;
}

const orderCache = new WeakMap<object, Map<string, number>>();
function orderIndex<T>(col: ResolvedColumn<T>, v: CellValue): number {
  let m = orderCache.get(col.sortOrder as object);
  if (!m) { m = new Map(col.sortOrder!.map((x, i) => [String(x), i])); orderCache.set(col.sortOrder as object, m); }
  const i = m.get(String(v));
  return i == null ? 1e9 : i;
}

/** 정렬 상태를 한 열에 대해 다음 단계로 돌린다: 없음 → 오름 → 내림 → 없음. */
export function cycleSort(sort: SortSpec[], columnId: string, multi: boolean, part: 'primary' | 'secondary' = 'primary'): SortSpec[] {
  const same = (s: SortSpec) => s.columnId === columnId && (s.part ?? 'primary') === part;
  const cur = sort.find(same);
  // 같은 열의 다른 줄 정렬은 하나로 — 위·아래 줄을 동시에 정렬하는 건 뜻이 없다
  const rest = multi ? sort.filter((s) => s.columnId !== columnId) : [];
  const spec = (dir: SortDir): SortSpec => (part === 'secondary' ? { columnId, dir, part } : { columnId, dir });
  if (!cur) return [...rest, spec('asc')];
  if (cur.dir === 'asc') return [...rest, spec('desc')];
  return rest;
}
