import type { GridPlugin, SortSpec, FilterSpec } from '@ggrid/core';
export interface ServerRequest {
  start: number;
  limit: number;
  sort: SortSpec[];
  filters: FilterSpec[];
  quickFilter: string;
  signal: AbortSignal;
}
export interface ServerResponse<T> {
  rows: T[];
  total?: number;
  aggregates?: Record<string, number | null>;
}
export interface ServerOptions<T> {
  getRows: (req: ServerRequest) => Promise<ServerResponse<T>>;
  pageSize?: number;
  threshold?: number;
  /** In block mode only one block is visible. Jump with api.serverSeek(globalIndex). */
  mode?: 'append' | 'block';
  maxBlocks?: number;
  onError?: (error: unknown, start: number) => void;
}
export function serverPlugin<T = any>(o: ServerOptions<T>): GridPlugin<T> {
  return {
    name: 'server',
    version: '0.2.0',
    setup(ctx) {
      const api = ctx.api;
      const size = o.pageSize ?? 100,
        capacity = o.maxBlocks ?? 8;
      if (![size, capacity].every((n) => Number.isSafeInteger(n) && n > 0))
        throw new RangeError('pageSize / maxBlocks');
      const blocks = new Map<number, ServerResponse<T>>();
      const block = o.mode === 'block';
      let total: number | null = null,
        done = false,
        start = 0,
        failed: number | null = null;
      let controller: AbortController | undefined, aggregates: ServerResponse<T>['aggregates'];
      const root = api.store.get('rootEl') as any;
      const status = (reason: string) => {
        root?.__ggrid?.setLoading?.(!!controller && !api.sourceRows.length);
        api.emit('stateChanged', { reason: 'server:' + reason });
      };
      async function request(offset: number, refresh = false) {
        controller?.abort();
        const current = (controller = new AbortController());
        failed = null;
        if (refresh) {
          blocks.clear();
          total = null;
          aggregates = undefined;
          done = false;
        }
        status('loading');
        try {
          const res =
            blocks.get(offset) ??
            (await o.getRows({
              start: offset,
              limit: size,
              sort: api.sort,
              filters: api.filters,
              quickFilter: api.quickFilter,
              signal: current.signal,
            }));
          if (controller !== current) return;
          total = res.total ?? total;
          aggregates = res.aggregates ?? aggregates;
          if (block) {
            blocks.delete(offset);
            blocks.set(offset, res);
            if (blocks.size > capacity) blocks.delete(blocks.keys().next().value!);
          }
          start = offset;
          if (block || !offset) api.setRows(res.rows.slice());
          else if (res.rows.length) api.addRows(res.rows);
          done = res.rows.length < size || (total != null && offset + res.rows.length >= total);
        } catch (err) {
          if (controller !== current) return;
          failed = offset;
          o.onError?.(err, offset);
        } finally {
          if (controller === current) {
            controller = undefined;
            status(failed === null ? 'idle' : 'error');
          }
        }
      }
      const reload = () => request(0, true);
      ctx.on('serverRequest', reload);
      ctx.on('scroll', () => {
        if (
          !block &&
          !done &&
          !controller &&
          failed === null &&
          api.visibleRowRange().end >= api.sourceRows.length - (o.threshold ?? 30)
        )
          void request(api.sourceRows.length);
      });
      const methods = {
        serverReload: reload,
        serverTotal: () => total,
        serverLoading: () => !!controller,
        serverRetry: () => (failed === null ? Promise.resolve() : request(failed)),
        serverState: () => ({ start, total, failed, aggregates, cached: [...blocks.keys()] }),
        serverSeek: (index: number) => {
          if (!block || !Number.isSafeInteger(index) || index < 0 || (total != null && index >= total))
            throw new RangeError('block index');
          return request(Math.floor(index / size) * size);
        },
      };
      Object.assign(api, methods);
      void reload();
      return () => {
        controller?.abort();
        controller = undefined;
        blocks.clear();
        for (const key of Object.keys(methods)) delete api[key];
      };
    },
  };
}
export default serverPlugin;
