import type { GridPlugin, ViewRow, ResolvedColumn, CellValue } from '@ggrid/core';
import { aggregateValues, secondaryAsColumn } from '@ggrid/core';

export interface SummaryOptions {
  /** 처음에 요약할 열들(순서대로 중첩 — 거래처 → 채널 이면 채널 소계 뒤에 거래처 소계). */
  by?: string[];
  /** 소계 줄을 묶음 뒤에(기본) 또는 앞에. */
  position?: 'after' | 'before';
}

/**
 * 중간 요약(소계) 줄. **행 묶기와 다르다** — 표는 평평한 채로 두고, 정렬된 열의 값이 바뀌는
 * 자리마다 소계 줄을 끼운다(보고서의 "중간 요약" 같은 것). 접히지 않고, 자리도 안 바뀐다.
 * 합계 방법은 열의 `aggregate`(두 줄 열이면 아랫줄도). 총계는 코어 `totals` 가 따로 붙인다.
 *
 * ⚠️ 요약 열로 **정렬돼 있어야** 같은 값이 붙어 있다. 그래서 켤 때 그 열을 정렬 맨 앞에 넣어 준다.
 */
export function summaryPlugin<T = any>(o: SummaryOptions = {}): GridPlugin<T> {
  return {
    name: 'summary',
    version: '0.1.0',
    setup(ctx) {
      const api = ctx.api;
      let by: string[] = [...(o.by ?? [])];
      const pos = o.position ?? 'after';

      const aggFor = (col: ResolvedColumn<T>, items: ViewRow<T>[]): Record<string, CellValue> | null => {
        const out: Record<string, CellValue> = {};
        for (const c of api.columns) {
          if (c.aggregate) out[c.id] = aggregateValues(items.map((r) => api.getValue(r.data, c, r.index)), c.aggregate);
          if (c.secondary) { const c2 = secondaryAsColumn(c); const how = c2.aggregate ?? c.aggregate; if (how) out[c.id + '::2'] = aggregateValues(items.map((r) => api.getValue(r.data, c2, r.index)), how); }
        }
        void col;
        return out;
      };

      // group 단계, 행 묶기(0)·트리(-10) 뒤·페이지(1000) 앞
      ctx.addRowTransform('group', (rows: ViewRow<T>[]) => {
        if (!by.length) return rows;
        const cols = by.map((id) => api.column(id)).filter(Boolean) as ResolvedColumn<T>[];
        if (!cols.length) return rows;
        const data = rows.filter((r) => r.kind === 'data');
        const others = rows.filter((r) => r.kind !== 'data');
        // 깊은 레벨(마지막 열)부터 바깥으로: 연속 구간을 끊어 소계를 끼운다
        const emit = (items: ViewRow<T>[], depth: number): ViewRow<T>[] => {
          if (depth >= cols.length) return items;
          const col = cols[depth];
          const out: ViewRow<T>[] = [];
          let i = 0;
          while (i < items.length) {
            const key = api.getValue(items[i].data, col, items[i].index);
            let j = i;
            while (j < items.length && api.getValue(items[j].data, col, items[j].index) === key) j++;
            const run = items.slice(i, j);
            const sub: ViewRow<T> = {
              kind: 'total', id: `__s:${depth}:${String(key)}:${i}`, data: run[0].data, sourceIndex: -1, index: -1, depth,
              group: { columnId: col.id, key, count: run.length, expanded: true, aggregates: aggFor(col, run) ?? {} },
            };
            const inner = emit(run, depth + 1);
            if (pos === 'before') out.push(sub, ...inner); else out.push(...inner, sub);
            i = j;
          }
          return out;
        };
        return [...emit(data, 0), ...others];
      }, 5);

      const ensureSorted = () => {
        // 요약 열이 정렬 맨 앞에 있어야 같은 값이 붙어 있다
        const cur = api.sort.filter((s: any) => !by.includes(s.columnId));
        api.setSort([...by.map((id) => ({ columnId: id, dir: 'asc' as const })), ...cur]);
      };
      api.setSummary = (ids: string[]) => { by = [...ids]; if (by.length) ensureSorted(); else api.refresh(); };
      api.getSummary = () => [...by];
      ctx.addColumnMenuItem({
        id: 'summary', order: 510, icon: 'Σ',
        label: (col) => (by.includes(col.id) ? api.locale.summaryOff : api.locale.summaryOn),
        action: (col) => api.setSummary(by.includes(col.id) ? by.filter((x) => x !== col.id) : [...by, col.id]),
      });
      ctx.addContextMenuItem({ id: 'summary-off', order: 810, label: api.locale.summaryOff, hidden: () => !by.length, action: () => api.setSummary([]) });
      if (by.length) ensureSorted();
      return () => { delete api.setSummary; delete api.getSummary; };
    },
  };
}

export default summaryPlugin;
