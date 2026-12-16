import type { GridPlugin } from '@ggrid/core';

export interface StatusBarOptions {
  /** 그리드 요소 아래에 붙일 부모. 없으면 그리드 루트(`api.store.get('rootEl')`) 뒤에 붙는다. */
  container?: HTMLElement;
  /** 표시할 항목. 기본 전부. */
  items?: ('rows' | 'selected' | 'sum' | 'avg' | 'min' | 'max')[];
}

/**
 * 상태 줄. 엑셀 아래처럼 "행 1,234 · 선택 3 · 합계 45,000" 을 보여준다.
 * 범위를 잡으면 그 안의 숫자로 합계·평균을 낸다 — 계산기 대신 쓰는 그 기능.
 */
export function statusBarPlugin<T = any>(o: StatusBarOptions = {}): GridPlugin<T> {
  return {
    name: 'status-bar',
    version: '0.1.0',
    setup(ctx) {
      const api = ctx.api;
      if (typeof document === 'undefined') return;
      const root = api.store.get('rootEl') as HTMLElement | undefined;
      const bar = document.createElement('div');
      bar.className = 'gg-statusbar';
      // 🔴 루트 **밖**(afterend)에 붙이면 높이가 고정된 부모를 넘쳐 아래 요소를 덮는다(실측: 페이지 버튼이 다음 그리드 머리에 가려 못 눌림).
      //    루트 안 .gg-main(세로 flex)의 마지막 자식으로 넣으면 그리드 높이 안에서 자리를 나눠 쓴다.
      const host = o.container ?? (root?.querySelector('.gg-main') as HTMLElement | null) ?? root;
      if (!host) return;
      host.appendChild(bar);
      const items = o.items ?? ['rows', 'selected', 'sum', 'avg', 'min', 'max'];
      const fmt = new Intl.NumberFormat();
      const L = api.locale;

      const render = () => {
        const parts: string[] = [];
        if (items.includes('rows')) {
          const total = api.sourceRows.length, shown = api.view.filter((r) => r.kind === 'data').length;
          parts.push(shown === total ? `${L.rows} ${fmt.format(total)}` : `${L.rows} ${fmt.format(shown)} ${L.of} ${fmt.format(total)}`);
        }
        if (items.includes('selected') && api.selection.rows.size) parts.push(`${L.selected} ${fmt.format(api.selection.rows.size)}`);
        const r = api.selection.ranges[0];
        if (r) {
          const vis = api.visibleColumns;
          const c1 = vis.findIndex((c) => c.id === r.from.columnId), c2 = vis.findIndex((c) => c.id === r.to.columnId);
          if (c1 < 0 || c2 < 0) { bar.textContent = parts.join('  ·  '); return; }
          const nums: number[] = [];
          for (let i = r.from.rowIndex; i <= r.to.rowIndex; i++) {
            const vr = api.view[i]; if (!vr || vr.kind !== 'data') continue;
            for (let j = Math.min(c1, c2); j <= Math.max(c1, c2); j++) {
              const v = api.getValue(vr.data, vis[j], i);
              const n = typeof v === 'number' ? v : Number(v);
              if (v !== '' && v != null && Number.isFinite(n)) nums.push(n);
            }
          }
          if (nums.length > 1) {
            const sum = nums.reduce((a, b) => a + b, 0);
            if (items.includes('sum')) parts.push(`합계 ${fmt.format(sum)}`);
            if (items.includes('avg')) parts.push(`평균 ${fmt.format(Math.round((sum / nums.length) * 100) / 100)}`);
            if (items.includes('min')) parts.push(`최소 ${fmt.format(Math.min(...nums))}`);
            if (items.includes('max')) parts.push(`최대 ${fmt.format(Math.max(...nums))}`);
            parts.push(`개수 ${nums.length}`);
          }
        }
        bar.textContent = parts.join('  ·  ');
      };
      render();
      ctx.on('viewChanged', render);
      ctx.on('selectionChanged', render);
      ctx.on('rowsChanged', render);
      return () => bar.remove();
    },
  };
}

export default statusBarPlugin;
