/**
 * 헤드리스는 화면이 없으므로 **여기서 다 시험할 수 있다.** 브라우저 검사로 미루면
 * 단축키 한 줄 바꿀 때마다 크롬을 띄워야 한다.
 */
import { describe, it, expect, vi } from 'vitest';
import { createHeadless } from './index';

const rows = () => [
  { id: 1, name: '가나상사', amount: 1200, team: '영업' },
  { id: 2, name: '나다물산', amount: 340, team: '개발' },
  { id: 3, name: '다라유통', amount: 890, team: '영업' },
];
const columns = [
  { field: 'name', header: '거래처', editable: true },
  { field: 'amount', header: '금액', type: 'number' as const, editable: true },
  { field: 'team', header: '팀' },
];
const make = (o: any = {}) => createHeadless({ columns, rows: rows(), getRowId: (r: any) => r.id, ...o });

describe('상태 한 덩이', () => {
  it('줄과 칸을 그릴 수 있는 모양으로 준다', () => {
    const g = make();
    const s = g.snapshot();
    expect(s.rows.length).toBe(3);
    expect(s.columns.map((c) => c.header)).toEqual(['거래처', '금액', '팀']);
    expect(s.rows[0].cells[0].text).toBe('가나상사');
  });
  // 🔴 매번 새 객체를 만들면 React 가 끝없이 다시 그린다
  it('안 바뀌었으면 같은 객체를 준다', () => {
    const g = make();
    expect(g.snapshot()).toBe(g.snapshot());
  });
  it('바뀌면 새 객체를 준다', () => {
    const g = make();
    const a = g.snapshot();
    g.setQuickFilter('가나');
    expect(g.snapshot()).not.toBe(a);
  });
  // ⚠️ 코어는 한 번 고쳐도 이벤트를 여러 번 낸다 — 쓰는 쪽에는 **한 번만** 알려야 한다
  it('한 번 바뀌면 한 번만 알린다', async () => {
    const g = make();
    const fn = vi.fn();
    const off = g.subscribe(fn);
    g.setQuickFilter('가나');
    g.toggleSort('amount');
    await Promise.resolve();
    expect(fn).toHaveBeenCalledTimes(1);
    off();
    g.setQuickFilter('');
    await Promise.resolve();
    expect(fn).toHaveBeenCalledTimes(1);
  });
  it('거르기 전후 줄 수를 같이 준다', () => {
    const g = make();
    g.setQuickFilter('가나');
    const s = g.snapshot();
    expect(s.total).toBe(3);
    expect(s.shown).toBe(1);
  });
});

describe('정렬', () => {
  it('누르면 오름→내림→해제', () => {
    const g = make();
    g.toggleSort('amount');
    expect(g.snapshot().rows[0].data.amount).toBe(340);
    g.toggleSort('amount');
    expect(g.snapshot().rows[0].data.amount).toBe(1200);
  });
});

describe('편집', () => {
  it('고치면 값이 바뀐다', () => {
    const g = make();
    g.focus(0, 'name');
    g.beginEdit();
    g.setEditValue('라마상사');
    g.commitEdit();
    expect(g.snapshot().rows[0].data.name).toBe('라마상사');
  });
  it('그만두면 안 바뀐다', () => {
    const g = make();
    g.focus(0, 'name');
    g.beginEdit();
    g.setEditValue('라마상사');
    g.cancelEdit();
    expect(g.snapshot().rows[0].data.name).toBe('가나상사');
  });
  // ⚠️ 못 고치는 칸에서 편집이 시작되면 쓰는 쪽이 입력 칸을 띄우고 아무 일도 안 일어난다
  it('못 고치는 칸은 편집이 안 열린다', () => {
    const g = make();
    g.focus(0, 'team');
    g.beginEdit();
    expect(g.snapshot().editing).toBe(null);
  });
  // 🔴 글자를 칠 때마다 알리면 입력 칸이 새로 생겨 커서를 잃는다
  it('치는 동안에는 안 알린다', async () => {
    const g = make();
    g.focus(0, 'name');
    g.beginEdit();
    await Promise.resolve();
    const fn = vi.fn();
    g.subscribe(fn);
    g.setEditValue('가');
    g.setEditValue('가나');
    await Promise.resolve();
    expect(fn).not.toHaveBeenCalled();
    g.commitEdit();
    await Promise.resolve();
    expect(fn).toHaveBeenCalledTimes(1);
    expect(g.snapshot().rows[0].data.name).toBe('가나');
  });
  it('고치면 알려 준다', () => {
    const onEdit = vi.fn();
    const g = make({ onEdit });
    g.focus(1, 'amount');
    g.beginEdit();
    g.setEditValue(999);
    g.commitEdit();
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ columnId: 'amount', value: 999 }));
  });
});

describe('되돌리기', () => {
  it('고친 것을 되돌리고 다시 한다', () => {
    const g = make();
    g.focus(0, 'name');
    g.beginEdit();
    g.setEditValue('라마상사');
    g.commitEdit();
    expect(g.snapshot().canUndo).toBe(true);
    g.undo();
    expect(g.snapshot().rows[0].data.name).toBe('가나상사');
    g.redo();
    expect(g.snapshot().rows[0].data.name).toBe('라마상사');
  });
});

describe('단축키', () => {
  it('화살표로 칸을 옮긴다', () => {
    const g = make();
    g.focus(0, 'name');
    expect(g.handleKey({ key: 'ArrowDown' })).toBe(true);
    expect(g.snapshot().focus).toEqual({ rowIndex: 1, columnId: 'name' });
    g.handleKey({ key: 'ArrowRight' });
    expect(g.snapshot().focus).toEqual({ rowIndex: 1, columnId: 'amount' });
  });
  // ⚠️ 끝에서 한 번 더 누르면 밖으로 나가면 안 된다
  it('끝에서 더 안 나간다', () => {
    const g = make();
    g.focus(0, 'name');
    for (let i = 0; i < 9; i++) g.handleKey({ key: 'ArrowUp' });
    expect(g.snapshot().focus!.rowIndex).toBe(0);
  });
  it('Enter 로 편집을 연다', () => {
    const g = make();
    g.focus(0, 'name');
    g.handleKey({ key: 'Enter' });
    expect(g.snapshot().editing).not.toBe(null);
  });
  it('편집 중 Escape 는 그만둔다', () => {
    const g = make();
    g.focus(0, 'name');
    g.handleKey({ key: 'Enter' });
    g.setEditValue('x');
    g.handleKey({ key: 'Escape' });
    expect(g.snapshot().editing).toBe(null);
    expect(g.snapshot().rows[0].data.name).toBe('가나상사');
  });
  it('Ctrl+Z 로 되돌린다', () => {
    const g = make();
    g.focus(0, 'name');
    g.beginEdit(); g.setEditValue('바뀜'); g.commitEdit();
    expect(g.handleKey({ key: 'z', ctrlKey: true })).toBe(true);
    expect(g.snapshot().rows[0].data.name).toBe('가나상사');
  });
  // 🔴 못 고치는 칸에서 Delete 가 먹으면 남의 데이터를 조용히 날린다
  it('못 고치는 칸에서 Delete 는 안 먹는다', () => {
    const g = make();
    g.focus(0, 'team');
    expect(g.handleKey({ key: 'Delete' })).toBe(false);
    expect(g.snapshot().rows[0].data.team).toBe('영업');
  });
  it('고칠 수 있는 칸에서는 지운다', () => {
    const g = make();
    g.focus(0, 'name');
    expect(g.handleKey({ key: 'Delete' })).toBe(true);
    expect(g.snapshot().rows[0].data.name).toBe(null);
  });
  it('모르는 키는 안 먹었다고 한다', () => {
    const g = make();
    expect(g.handleKey({ key: 'F5' })).toBe(false);
  });
});

describe('붙여넣기', () => {
  it('탭으로 나뉜 글자를 그 자리부터 넣는다', () => {
    const g = make();
    g.focus(0, 'name');
    const n = g.pasteText('라마상사\t500\n마바물산\t600');
    expect(n).toBe(4);
    expect(g.snapshot().rows[0].data.name).toBe('라마상사');
    expect(g.snapshot().rows[1].data.amount).toBe(600);
  });
  // 🔴 숫자 열에 "1,234" 가 글자로 들어가면 정렬이 1, 10, 2 로 무너진다
  it('숫자 열에는 숫자로 넣는다', () => {
    const g = make();
    g.focus(0, 'amount');
    g.pasteText('1,234');
    expect(g.snapshot().rows[0].data.amount).toBe(1234);
  });
  it('못 고치는 칸은 건너뛴다', () => {
    const g = make();
    g.focus(0, 'team');
    expect(g.pasteText('영업')).toBe(0);
  });
});
