import type { FilterSpec, FilterOp, CellValue, ColumnType } from './types';

/**
 * 거르기 조건 하나를 **함수로** 바꾼다. 행마다 switch 를 다시 타지 않게
 * 조건을 한 번 컴파일해서 돌려준다(10만 행 × 열 수만큼 부르는 자리다).
 */
export function compileFilter(f: FilterSpec, type: ColumnType): (v: CellValue, row: any) => boolean {
  if (f.predicate) return f.predicate;
  // 조건이 둘 이상이면 각각 컴파일해서 AND/OR 로 묶는다
  const conds = f.conditions && f.conditions.length ? f.conditions : null;
  if (conds) {
    const fns = conds.map((c) => compileOne(c.op, c.value, c.value2, type));
    return f.join === 'or'
      ? (v, row) => fns.some((fn) => fn(v, row))
      : (v, row) => fns.every((fn) => fn(v, row));
  }
  return compileOne(f.op, f.value, f.value2, type);
}

function compileOne(op: FilterOp, value: unknown, value2: unknown, type: ColumnType): (v: CellValue, row: any) => boolean {
  const f = { op, value, value2 };
  if (op === 'empty') return (v) => v == null || v === '';
  if (op === 'notEmpty') return (v) => !(v == null || v === '');

  if (type === 'number') {
    const a = num(f.value), b = num(f.value2);
    switch (op) {
      case 'equals': return (v) => num(v) === a;
      case 'notEquals': return (v) => num(v) !== a;
      case 'gt': return (v) => { const n = num(v); return n != null && a != null && n > a; };
      case 'gte': return (v) => { const n = num(v); return n != null && a != null && n >= a; };
      case 'lt': return (v) => { const n = num(v); return n != null && a != null && n < a; };
      case 'lte': return (v) => { const n = num(v); return n != null && a != null && n <= a; };
      case 'between': return (v) => { const n = num(v); return n != null && a != null && b != null && n >= Math.min(a, b) && n <= Math.max(a, b); };
      case 'in': { const set = new Set((Array.isArray(f.value) ? f.value : [f.value]).map(num)); return (v) => set.has(num(v)); }
    }
  }
  if (type === 'date') {
    const a = time(f.value), b = time(f.value2);
    switch (op) {
      case 'equals': return (v) => sameDay(time(v), a);
      case 'notEquals': return (v) => !sameDay(time(v), a);
      case 'gt': return (v) => { const t = time(v); return t != null && a != null && t > a; };
      case 'gte': return (v) => { const t = time(v); return t != null && a != null && t >= a; };
      case 'lt': return (v) => { const t = time(v); return t != null && a != null && t < a; };
      case 'lte': return (v) => { const t = time(v); return t != null && a != null && t <= a; };
      case 'between': return (v) => { const t = time(v); return t != null && a != null && b != null && t >= Math.min(a, b) && t <= Math.max(a, b); };
      case 'in': { const set = new Set((Array.isArray(f.value) ? f.value : [f.value]).map((x) => str(x))); return (v) => set.has(str(v)); }
    }
  }
  if (type === 'boolean') {
    const a = bool(f.value);
    switch (op) {
      case 'equals': return (v) => bool(v) === a;
      case 'notEquals': return (v) => bool(v) !== a;
      case 'in': { const set = new Set((Array.isArray(f.value) ? f.value : [f.value]).map(bool)); return (v) => set.has(bool(v)); }
    }
  }
  // 글자(기본). 대소문자는 무시한다 — 사람은 거의 항상 그걸 바란다.
  const s = str(f.value).toLowerCase();
  switch (op) {
    case 'contains': return (v) => str(v).toLowerCase().includes(s);
    case 'notContains': return (v) => !str(v).toLowerCase().includes(s);
    case 'equals': return (v) => str(v).toLowerCase() === s;
    case 'notEquals': return (v) => str(v).toLowerCase() !== s;
    case 'startsWith': return (v) => str(v).toLowerCase().startsWith(s);
    case 'endsWith': return (v) => str(v).toLowerCase().endsWith(s);
    case 'in': { const set = new Set((Array.isArray(f.value) ? f.value : [f.value]).map((x) => str(x).toLowerCase())); return (v) => set.has(str(v).toLowerCase()); }
    case 'gt': return (v) => str(v) > str(f.value);
    case 'gte': return (v) => str(v) >= str(f.value);
    case 'lt': return (v) => str(v) < str(f.value);
    case 'lte': return (v) => str(v) <= str(f.value);
    case 'between': return (v) => { const x = str(v); return x >= str(f.value) && x <= str(f.value2); };
  }
  return () => true;
}

/** 어떤 열에서 어떤 연산이 말이 되는지. 필터 UI 가 이 목록으로 메뉴를 만든다. */
export function opsFor(type: ColumnType): FilterOp[] {
  switch (type) {
    case 'number':
    case 'date':
      return ['equals', 'notEquals', 'gt', 'gte', 'lt', 'lte', 'between', 'empty', 'notEmpty'];
    case 'boolean':
      return ['equals', 'notEquals', 'empty', 'notEmpty'];
    default:
      return ['contains', 'notContains', 'equals', 'notEquals', 'startsWith', 'endsWith', 'empty', 'notEmpty'];
  }
}

export function num(v: unknown): number | null {
  if (v == null || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).replace(/[,\s]/g, ''));
  return Number.isFinite(n) ? n : null;
}
export function time(v: unknown): number | null {
  if (v == null || v === '') return null;
  if (v instanceof Date) return isNaN(v.getTime()) ? null : v.getTime();
  const t = typeof v === 'number' ? v : Date.parse(String(v));
  return Number.isFinite(t) ? t : null;
}
export function bool(v: unknown): boolean | null {
  if (v == null || v === '') return null;
  if (typeof v === 'boolean') return v;
  const s = String(v).toLowerCase();
  if (['true', '1', 'y', 'yes', '예', '참'].includes(s)) return true;
  if (['false', '0', 'n', 'no', '아니오', '거짓'].includes(s)) return false;
  return null;
}
export function str(v: unknown): string {
  return v == null ? '' : typeof v === 'string' ? v : String(v);
}
function sameDay(a: number | null, b: number | null): boolean {
  if (a == null || b == null) return false;
  const da = new Date(a), db = new Date(b);
  return da.getFullYear() === db.getFullYear() && da.getMonth() === db.getMonth() && da.getDate() === db.getDate();
}

/** 전체 검색 — 보이는 모든 열의 글자를 훑는다. 낱말 단위로 다 들어 있어야 한다. */
export function compileQuickFilter(q: string): ((haystack: string) => boolean) | null {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  return (h) => { const s = h.toLowerCase(); return words.every((w) => s.includes(w)); };
}
