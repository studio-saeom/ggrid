import type { CellRef, RangeRef, SelectionState, RowId } from './types';

export function emptySelection(): SelectionState {
  return { rows: new Set<RowId>(), ranges: [], anchor: null };
}

/** 네모 범위를 항상 (작은 → 큰) 으로 정리한다. 드래그 방향이 어떻든 같은 모양이 되게. */
export function normalizeRange(r: RangeRef, colIndex: (id: string) => number, colAt: (i: number) => string): RangeRef {
  const r1 = Math.min(r.from.rowIndex, r.to.rowIndex), r2 = Math.max(r.from.rowIndex, r.to.rowIndex);
  const c1 = Math.min(colIndex(r.from.columnId), colIndex(r.to.columnId));
  const c2 = Math.max(colIndex(r.from.columnId), colIndex(r.to.columnId));
  return { from: { rowIndex: r1, columnId: colAt(c1) }, to: { rowIndex: r2, columnId: colAt(c2) } };
}

export function cellInRange(cell: CellRef, r: RangeRef, colIndex: (id: string) => number): boolean {
  const ci = colIndex(cell.columnId);
  return cell.rowIndex >= r.from.rowIndex && cell.rowIndex <= r.to.rowIndex
      && ci >= colIndex(r.from.columnId) && ci <= colIndex(r.to.columnId);
}

export function sameCell(a: CellRef | null, b: CellRef | null): boolean {
  return !!a && !!b && a.rowIndex === b.rowIndex && a.columnId === b.columnId;
}
