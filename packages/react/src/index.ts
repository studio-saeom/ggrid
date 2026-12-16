import { createElement, forwardRef, useEffect, useImperativeHandle, useRef, type CSSProperties } from 'react';
import { Grid, type GridUIOptions, type GridCore, type GridEventMap, type GridEventName } from '@ggrid/grid';

type EventProps<T> = { [K in GridEventName as `on${Capitalize<K>}`]?: (p: GridEventMap<T>[K]) => void };

export interface GGridProps<T = any> extends Omit<GridUIOptions<T>, 'rows'>, EventProps<T> {
  rows?: T[];
  className?: string;
  style?: CSSProperties;
  /** 높이를 주지 않으면 400px. 그리드는 부모 높이를 채우므로 부모가 높이를 갖고 있어야 한다. */
  height?: number | string;
}

export interface GGridHandle<T = any> { grid: Grid<T> | null; api: GridCore<T> | null; }

/**
 * React 래퍼. 그리드 자체는 React 밖(순수 DOM)에서 돌고, 여기서는
 *   · rows 가 바뀌면 setRows  · columns 가 바뀌면 setColumns  · onXxx props 를 이벤트에 연결
 * 만 한다. 셀을 React 컴포넌트로 그리고 싶으면 `renderers` 에서 `createRoot` 를 쓰면 된다.
 */
export const GGrid = forwardRef(function GGrid<T>(props: GGridProps<T>, ref: React.Ref<GGridHandle<T>>) {
  const host = useRef<HTMLDivElement>(null);
  const grid = useRef<Grid<T> | null>(null);
  const { rows, className, style, height, ...rest } = props;

  useImperativeHandle(ref, () => ({ get grid() { return grid.current; }, get api() { return grid.current?.api ?? null; } }), []);

  // 첫 마운트에 한 번 만든다
  useEffect(() => {
    if (!host.current) return;
    const { columns, ...others } = rest;
    const opts: Record<string, unknown> = { columns, rows: rows ?? [] };
    for (const k in others) if (!/^on[A-Z]/.test(k)) opts[k] = (others as any)[k];
    grid.current = new Grid<T>(host.current, opts as unknown as GridUIOptions<T>);
    return () => { grid.current?.destroy(); grid.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 이벤트 props — 바뀔 때마다 다시 건다
  useEffect(() => {
    const g = grid.current; if (!g) return;
    const offs: (() => void)[] = [];
    for (const k in rest) {
      const m = /^on([A-Z]\w*)$/.exec(k);
      const fn = (rest as any)[k];
      if (m && typeof fn === 'function') {
        const ev = (m[1][0].toLowerCase() + m[1].slice(1)) as GridEventName;
        offs.push(g.api.on(ev, fn));
      }
    }
    return () => offs.forEach((o) => o());
  });

  useEffect(() => { if (grid.current && rows) grid.current.setRows(rows); }, [rows]);
  useEffect(() => { if (grid.current) grid.current.setColumns(rest.columns); }, [rest.columns]);
  useEffect(() => { if (grid.current && rest.theme) grid.current.setTheme(rest.theme); }, [rest.theme]);
  useEffect(() => { if (grid.current && rest.loading != null) grid.current.setLoading(!!rest.loading); }, [rest.loading]);
  useEffect(() => { if (grid.current && rest.quickFilter != null) grid.current.api.setQuickFilter(rest.quickFilter); }, [rest.quickFilter]);

  return createElement('div', { ref: host, className, style: { height: height ?? 400, ...style } });
}) as <T = any>(props: GGridProps<T> & { ref?: React.Ref<GGridHandle<T>> }) => React.ReactElement;

export * from '@ggrid/grid';
