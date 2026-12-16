import { describe, it, expect } from 'vitest';
import { GridCore } from './grid';
import { rowRange, colRange, rowRangeVariable, buildOffsets } from './virtual';
import { compileFilter } from './filters';
import { compareValues } from './sorting';
import type { GridPlugin } from './types';

interface Row { id: number; name: string; price: number; cat: string; when: string; ok: boolean; }

const rows: Row[] = [
  { id: 1, name: '사과', price: 1200, cat: '과일', when: '2026-01-03', ok: true },
  { id: 2, name: '바나나', price: 800, cat: '과일', when: '2026-02-10', ok: false },
  { id: 3, name: '당근', price: 500, cat: '채소', when: '2025-12-30', ok: true },
  { id: 4, name: '항목10', price: 0, cat: '기타', when: '', ok: false },
  { id: 5, name: '항목2', price: 300, cat: '기타', when: '2026-03-01', ok: true },
];

function grid(extra: Partial<ConstructorParameters<typeof GridCore<Row>>[0]> = {}) {
  return new GridCore<Row>({
    columns: [
      { field: 'id', type: 'number', width: 60 },
      { field: 'name', header: '이름', flex: 1 },
      { field: 'price', type: 'number', editable: true },
      { field: 'cat' },
      { field: 'when', type: 'date' },
      { field: 'ok', type: 'boolean' },
    ],
    rows: rows.map((r) => ({ ...r })),
    getRowId: (r) => r.id,
    ...extra,
  });
}

describe('열', () => {
  it('머리글을 사람 말로 만든다', () => {
    const g = grid();
    expect(g.column('price')!.header).toBe('Price');
    expect(g.column('name')!.header).toBe('이름');
  });
  it('flex 가 남는 폭을 나눠 갖는다', () => {
    const g = grid();
    g.setViewport(1000, 400);
    const fixed = 60 + 140 * 4;
    expect(g.column('name')!.width).toBe(1000 - fixed);
  });
  it('손으로 폭을 바꾸면 flex 가 풀린다', () => {
    const g = grid();
    g.setViewport(1000, 400);
    g.resizeColumn('name', 200);
    g.setViewport(1400, 400);
    expect(g.column('name')!.width).toBe(200);
  });
  it('고정·숨김·순서가 상태로 저장되고 되살아난다', () => {
    const g = grid();
    g.pinColumn('id', 'left');
    g.setColumnVisible('ok', false);
    g.moveColumn('cat', 0);
    const st = g.getColumnState();
    expect(st[0].id).toBe('cat');
    const g2 = grid();
    g2.setColumnState(st);
    expect(g2.columns.map((c) => c.id)).toEqual(st.map((s) => s.id));
    expect(g2.column('id')!.pinned).toBe('left');
    expect(g2.column('ok')!.hidden).toBe(true);
    g2.resetColumns();
    expect(g2.columns[0].id).toBe('id');
  });
});

describe('정렬', () => {
  it('오름 → 내림 → 없음으로 돈다', () => {
    const g = grid();
    g.toggleSort('price');
    expect(g.view.map((r) => r.data.price)).toEqual([0, 300, 500, 800, 1200]);
    g.toggleSort('price');
    expect(g.view[0].data.price).toBe(1200);
    g.toggleSort('price');
    expect(g.sort).toEqual([]);
    expect(g.view[0].data.id).toBe(1);
  });
  it('빈 값은 오름·내림 어느 쪽이든 뒤로 간다', () => {
    const g = grid();
    g.setSort([{ columnId: 'when', dir: 'asc' }]);
    expect(g.view[g.view.length - 1].data.id).toBe(4);
    g.setSort([{ columnId: 'when', dir: 'desc' }]);
    expect(g.view[g.view.length - 1].data.id).toBe(4);
  });
  it('글자 속 숫자를 사람 순서로 본다(항목2 < 항목10)', () => {
    expect(compareValues('항목2', '항목10', 'text')).toBeLessThan(0);
  });
  it('여러 열 정렬', () => {
    const g = grid({ multiSort: true });
    g.setSort([{ columnId: 'cat', dir: 'asc' }, { columnId: 'price', dir: 'desc' }]);
    expect(g.view.map((r) => r.data.id)).toEqual([1, 2, 5, 4, 3]);
  });
});

describe('거르기', () => {
  it('열 조건', () => {
    const g = grid();
    g.setFilter({ columnId: 'cat', op: 'equals', value: '과일' });
    expect(g.rowCount).toBe(2);
    g.setFilter({ columnId: 'price', op: 'gte', value: 1000 });
    expect(g.rowCount).toBe(1);
    g.clearFilters();
    expect(g.rowCount).toBe(5);
  });
  it('전체 검색은 낱말이 다 들어 있어야 한다', () => {
    const g = grid();
    g.setQuickFilter('과일 사과');
    expect(g.view.map((r) => r.data.id)).toEqual([1]);
  });
  it('날짜 between·빈값', () => {
    const f = compileFilter({ columnId: 'when', op: 'between', value: '2026-01-01', value2: '2026-02-28' }, 'date');
    expect(f('2026-01-15', null)).toBe(true);
    expect(f('2026-03-01', null)).toBe(false);
    expect(compileFilter({ columnId: 'x', op: 'empty' }, 'text')('', null)).toBe(true);
  });
});

describe('편집', () => {
  it('값을 바꾸고 되돌린다', () => {
    const g = grid();
    expect(g.isEditable(0, 'price')).toBe(true);
    expect(g.isEditable(0, 'name')).toBe(false);
    g.setValue(0, 'price', 9999);
    expect(g.view[0].data.price).toBe(9999);
    expect(g.undo()).toBe(true);
    expect(g.view[0].data.price).toBe(1200);
    expect(g.redo()).toBe(true);
    expect(g.view[0].data.price).toBe(9999);
  });
  it('편집 세션은 이벤트를 낸다', () => {
    const g = grid();
    const ev: string[] = [];
    g.on('editStart', () => ev.push('start'));
    g.on('editCommit', () => ev.push('commit'));
    g.startEdit({ rowIndex: 1, columnId: 'price' });
    g.commitEdit(1);
    expect(ev).toEqual(['start', 'commit']);
    expect(g.view[1].data.price).toBe(1);
  });
  it('붙여넣기는 편집 가능한 열만 채운다', () => {
    const g = grid();
    g.setFocus({ rowIndex: 0, columnId: 'name' });
    const n = g.pasteText('X\t42\nY\t43');
    expect(n).toBe(2);
    expect(g.view[0].data.name).toBe('사과');
    expect(g.view[0].data.price).toBe(42);
    expect(g.view[1].data.price).toBe(43);
  });
  it('복사할 글자는 탭·줄바꿈', () => {
    const g = grid();
    g.setRange({ from: { rowIndex: 0, columnId: 'id' }, to: { rowIndex: 1, columnId: 'name' } });
    expect(g.rangeToText()).toBe('1\t사과\n2\t바나나');
  });
});

describe('선택', () => {
  it('행 선택·범위·토글', () => {
    const g = grid({ selectionMode: 'row' });
    g.selectRow(1);
    g.selectRow(3, { add: true });
    expect(g.selectedRows.map((r) => r.id)).toEqual([1, 3]);
    g.selectRow(1, { toggle: true });
    expect(g.selectedRows.map((r) => r.id)).toEqual([3]);
    g.selectRowRange(0, 2, false);
    expect(g.selectedRows.length).toBe(3);
  });
  it('거르기로 사라진 행은 선택에서 빠진다', () => {
    const g = grid();
    g.selectAll();
    g.setFilter({ columnId: 'cat', op: 'equals', value: '채소' });
    expect(g.selection.rows.size).toBe(1);
  });
  it('포커스 이동은 화면 안에서만', () => {
    const g = grid();
    g.setFocus({ rowIndex: 0, columnId: 'id' });
    g.moveFocus(-1, -1);
    expect(g.focus).toEqual({ rowIndex: 0, columnId: 'id' });
    g.moveFocus(100, 100);
    expect(g.focus).toEqual({ rowIndex: 4, columnId: 'ok' });
  });
});

describe('가상 스크롤', () => {
  it('보이는 줄 범위', () => {
    const r = rowRange(1000, 400, 40, 100000, 2);
    expect(r.start).toBe(23);
    expect(r.end).toBe(25 + 11 + 2);
    expect(r.offsetTop).toBe(23 * 40);
  });
  it('줄 높이가 다를 때 이진 탐색', () => {
    const offs = buildOffsets([10, 20, 30, 40, 50]);
    expect(offs).toEqual([0, 10, 30, 60, 100, 150]);
    const r = rowRangeVariable(35, 30, offs, 0);
    expect(r.start).toBe(2);
    expect(r.end).toBeGreaterThanOrEqual(4);
  });
  it('보이는 열 범위', () => {
    const lefts = [0, 100, 200, 300, 400], widths = [100, 100, 100, 100, 100];
    const r = colRange(150, 200, lefts, widths, 0);
    expect(r).toEqual({ start: 1, end: 4 });
  });
});

describe('플러그인', () => {
  it('행 파이프라인에 끼어들고, 빼면 흔적이 없다', () => {
    const onlyFruit: GridPlugin<Row> = {
      name: 'only-fruit',
      setup(ctx) { ctx.addRowTransform('filter', (rs) => rs.filter((r) => r.data.cat === '과일')); },
    };
    const g = grid();
    g.use(onlyFruit);
    expect(g.rowCount).toBe(2);
    g.unuse('only-fruit');
    expect(g.rowCount).toBe(5);
  });
  it('필요한 플러그인이 없으면 거절한다', () => {
    const g = grid();
    expect(() => g.use({ name: 'b', requires: ['a'], setup() {} })).toThrow(/먼저 필요/);
  });
});

describe('확장 — 조건 여러 개·커스텀 정렬·열 그룹·고유값·총계', () => {
  it('AND/OR 조건', () => {
    const g = grid();
    g.setFilter({ columnId: 'price', op: 'lt', value: 400, conditions: [{ op: 'lt', value: 400 }, { op: 'gt', value: 1000 }], join: 'or' });
    expect(g.view.map((r) => r.data.id).sort()).toEqual([1, 4, 5]);
    g.setFilter({ columnId: 'price', op: 'gte', value: 300, conditions: [{ op: 'gte', value: 300 }, { op: 'lte', value: 800 }], join: 'and' });
    expect(g.view.map((r) => r.data.id).sort()).toEqual([2, 3, 5]);
  });
  it('세트 필터(in) 는 숫자·날짜·불리언에도 된다', () => {
    const g = grid();
    g.setFilter({ columnId: 'ok', op: 'in', value: [true] });
    expect(g.rowCount).toBe(3);
    g.setFilter({ columnId: 'price', op: 'in', value: [0, 300] }, 'price');
    g.setFilter(null, 'ok');
    expect(g.view.map((r) => r.data.id)).toEqual([4, 5]);
  });
  it('sortOrder 로 값 순서를 직접 정한다', () => {
    const g = new GridCore<Row>({ columns: [{ field: 'cat', sortOrder: ['기타', '채소', '과일'] }, { field: 'id', type: 'number' }], rows, getRowId: (r) => r.id });
    g.setSort([{ columnId: 'cat', dir: 'asc' }]);
    expect(g.view.map((r) => r.data.cat)).toEqual(['기타', '기타', '채소', '과일', '과일']);
  });
  it('열 그룹은 잎으로 펴지고 group 이 남는다', () => {
    const g = new GridCore<Row>({ columns: [{ header: '기본', children: [{ field: 'id' }, { field: 'name' }] }, { field: 'price' }], rows });
    expect(g.columns.map((c) => c.id)).toEqual(['id', 'name', 'price']);
    expect(g.column('id')!.group?.header).toBe('기본');
    expect(g.column('price')!.group).toBeUndefined();
  });
  it('고유값은 자기 열 필터를 빼고 센다', () => {
    const g = grid();
    g.setFilter({ columnId: 'cat', op: 'in', value: ['과일'] });
    const d = g.distinctValues('cat');
    expect(d.map((x) => [x.value, x.count])).toEqual([['과일', 2], ['기타', 2], ['채소', 1]]);
    g.setFilter({ columnId: 'ok', op: 'equals', value: true });
    expect(g.distinctValues('cat').map((x) => x.count)).toEqual([1, 1, 1]);
  });
  it('총계 줄', () => {
    const g = new GridCore<Row>({ columns: [{ field: 'cat' }, { field: 'price', type: 'number', aggregate: 'sum' }, { field: 'id', type: 'number', aggregate: 'count' }], rows, getRowId: (r) => r.id });
    expect(g.totalsRow()).toEqual({ price: 2800, id: 5 });
    g.setFilter({ columnId: 'cat', op: 'equals', value: '과일' });
    expect(g.totalsRow()!.price).toBe(2000);
  });
  it('줄 번호 열이 맨 앞에 붙는다', () => {
    const g = grid({ rowNumbers: true });
    expect(g.columns[0].id).toBe('__rownum');
    expect(g.getValue(g.view[2].data, g.columns[0], 2)).toBe(3);
  });
  it('serverSide 면 로컬 정렬·거르기를 건너뛰고 요청 이벤트를 낸다', () => {
    const g = grid({ serverSide: true });
    const reqs: any[] = [];
    g.on('serverRequest', (r) => reqs.push(r));
    g.setSort([{ columnId: 'price', dir: 'asc' }]);
    expect(g.view[0].data.id).toBe(1);       // 안 정렬됨
    g.setFilter({ columnId: 'cat', op: 'equals', value: '과일' });
    expect(g.rowCount).toBe(5);              // 안 걸러짐
    expect(reqs.length).toBe(2);
    expect(reqs[1].filters.length).toBe(1);
  });
});

describe('두 줄 열 · 실시간 갱신', () => {
  const g2 = () => new GridCore<any>({
    columns: [{ field: 'name' }, { field: 'spend', header: '지출', type: 'number', aggregate: 'sum', secondary: { field: 'budget', header: '예산', aggregate: 'sum' } }],
    rows: [{ id: 1, name: 'a', spend: 10, budget: 300 }, { id: 2, name: 'b', spend: 30, budget: 100 }, { id: 3, name: 'c', spend: 20, budget: 200 }],
    getRowId: (r) => r.id,
  });
  it('아랫줄로 따로 정렬한다', () => {
    const g = g2();
    g.toggleSort('spend');
    expect(g.view.map((r) => r.data.id)).toEqual([1, 3, 2]);
    g.toggleSort('spend', false, 'secondary');
    expect(g.view.map((r) => r.data.id)).toEqual([2, 3, 1]);
    expect(g.sortOf('spend')).toBeNull();
    expect(g.sortOf('spend', 'secondary')!.dir).toBe('asc');
  });
  it('총계 줄에 두 줄이 다 접힌다', () => {
    const t = g2().totalsRow()!;
    expect(t.spend).toBe(60);
    expect(t['spend::2']).toBe(600);
  });
  it('updateRows 는 바뀐 셀만 알리고, resort:false 면 자리를 지킨다', () => {
    const g = g2();
    g.setSort([{ columnId: 'spend', dir: 'asc' }]);
    const ev: any[] = [];
    g.on('cellsChanged', (e) => ev.push(...e.cells));
    g.updateRows([{ id: 1, name: 'a', spend: 999, budget: 300 }], { resort: false });
    expect(ev.map((c) => c.columnId)).toEqual(['spend']);
    expect(g.view[0].data.id).toBe(1);             // 자리 유지(값은 999 지만 맨 위)
    g.refresh();
    expect(g.view[2].data.id).toBe(1);             // 다시 정렬하면 뒤로
    g.patchRow(2, { spend: 0 });
    expect(g.sourceRows.find((r) => r.id === 2).spend).toBe(0);
  });
});

describe('가변 줄 높이', () => {
  it('줄마다 다른 높이를 쌓아 전체 높이를 낸다', () => {
    const g = grid({ rowHeight: (_r, i) => (i % 2 ? 60 : 30) });
    expect(g.variableRows).toBe(true);
    expect(g.rowHeightAt(0)).toBe(30);
    expect(g.rowHeightAt(1)).toBe(60);
    expect(g.rowTop(0)).toBe(0);
    expect(g.rowTop(1)).toBe(30);
    expect(g.rowTop(2)).toBe(90);
    expect(g.totalHeight).toBe(30 + 60 + 30 + 60 + 30);   // 5줄
  });
  it('보이는 범위를 이진 탐색으로 찾는다', () => {
    const g = grid({ rowHeight: () => 100, overscan: 0 });
    g.setViewport(800, 250);
    g.setScroll(120, 0);
    const r = g.visibleRowRange();
    expect(r.start).toBe(1);                 // 120px 는 둘째 줄
    expect(r.end).toBeGreaterThanOrEqual(4);
    expect(r.offsetTop).toBe(100);
  });
  it('줄이 걸러지면 높이 표도 다시 만든다', () => {
    const g = grid({ rowHeight: () => 40 });
    expect(g.totalHeight).toBe(200);
    g.setFilter({ columnId: 'cat', op: 'equals', value: '과일' });
    expect(g.totalHeight).toBe(80);          // 2줄만 남는다
  });
  it('숫자를 주면 예전처럼 빠른 길로 간다', () => {
    const g = grid({ rowHeight: 36 });
    expect(g.variableRows).toBe(false);
    expect(g.rowTop(3)).toBe(108);
    expect(g.totalHeight).toBe(180);
  });
  it('말이 안 되는 높이를 돌려주면 기본값으로 버틴다', () => {
    // ⚠️ 기본 줄 높이를 숫자로 박지 않는다 — 기본값을 손볼 때마다 검사가 깨진다
    const base = grid({}).rowHeightAt(0);
    const g = grid({ rowHeight: () => NaN });
    expect(g.rowHeightAt(0)).toBe(base);
  });
});
