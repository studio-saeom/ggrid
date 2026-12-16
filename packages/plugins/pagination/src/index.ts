import type { GridPlugin, ViewRow } from '@ggrid/core';

/**
 * 쪽을 넘기는 방식.
 *
 *   pages    번호를 눌러 옮긴다. 업무 화면의 기본 — 몇 번째 쪽에 무엇이 있었는지 사람이 기억한다.
 *   more     `더 보기` 를 누르면 아래에 이어 붙는다. 목록형 화면.
 *   infinite 끝에 가까워지면 알아서 이어 붙는다. 손가락 화면.
 */
export type PagerMode = 'pages' | 'more' | 'infinite';

export interface PaginationOptions {
  /** 한 쪽에 몇 줄(기본 20). */
  pageSize?: number;
  /** 노출 개수 고르개에 넣을 값들. `0` 은 **전체**. 없으면 안 만든다. */
  pageSizes?: number[];
  mode?: PagerMode;
  /**
   * 번호를 몇 개씩 묶어 보일지(기본 10).
   * `[1]…[10] 다음` → `[11]…[20]` — 국내 목록 화면이 거의 다 이 모양이다.
   */
  blockSize?: number;
  /** 쪽 번호를 직접 치는 칸(기본 끔). */
  jump?: boolean;
  /** `more`·`infinite` 에서 한 번에 더 보여 줄 줄 수(기본 pageSize). */
  step?: number;
  /** `infinite` 에서 바닥까지 몇 px 남았을 때 이어 붙일지(기본 320). */
  threshold?: number;
  /** 컨트롤을 붙일 부모. 없으면 그리드 안(.gg-main) 맨 아래. */
  container?: HTMLElement;
}

/**
 * **쪽 나누기** — 정렬·거르기·묶기가 끝난 **마지막 단계**에서 한 쪽만 남긴다.
 * 그래서 다른 플러그인과 순서를 다툴 일이 없다(order 를 크게 준다).
 *
 * 세 방식이 **같은 한 가지 일**을 한다: 다 만들어진 표에서 보여 줄 구간만 잘라 낸다.
 * 그래서 방식을 바꿔도 정렬·거르기·합계는 그대로다.
 *
 * ⚠️ 여기서 자르는 것은 **이미 받아 온 줄**이다. 서버에서 나눠 받아야 하면
 *    [서버측 행 모델](/server-side)(`@ggrid/plugin-server`)이 할 일이고, 둘은 겹치지 않는다.
 */
export function paginationPlugin<T = any>(o: PaginationOptions = {}): GridPlugin<T> {
  return {
    name: 'pagination',
    version: '0.2.0',
    setup(ctx) {
      const api = ctx.api;
      const L = api.locale;
      const mode: PagerMode = o.mode ?? 'pages';
      const blockSize = Math.max(1, o.blockSize ?? 10);
      let size = Math.max(1, o.pageSize ?? 20);
      const step = () => Math.max(1, o.step ?? size);
      let page = 0;
      let shown = step();                          // more·infinite 에서 지금까지 보여 준 줄 수
      let total = 0;                               // 거른 뒤 전체 줄 수

      ctx.addRowTransform('group', (rows: ViewRow<T>[]) => {
        total = rows.length;
        if (mode === 'pages') {
          if (size >= total && size !== 0) page = 0;
          const pages = Math.max(1, Math.ceil(total / size));
          if (page >= pages) page = pages - 1;
          return rows.slice(page * size, (page + 1) * size);
        }
        if (shown > total) shown = total;
        return rows.slice(0, Math.max(step(), shown));
      }, 1000);

      const pageCount = () => Math.max(1, Math.ceil(total / size));

      api.setPage = (p: number) => { page = Math.min(Math.max(0, p), pageCount() - 1); api.refresh(); };
      api.getPage = () => page;
      api.setPageSize = (s: number) => {
        // 0 = 전체. 큰 수 하나로 두면 `pages` 계산이 저절로 1쪽이 된다.
        size = s > 0 ? s : Number.MAX_SAFE_INTEGER;
        page = 0; shown = step(); api.refresh();
      };
      api.getPageSize = () => size;
      api.getPageCount = pageCount;
      api.getRowTotal = () => total;
      /** more·infinite 에서 한 뭉치 더. 더 없으면 false. */
      api.loadMoreRows = () => {
        if (mode === 'pages' || shown >= total) return false;
        shown = Math.min(total, shown + step());
        api.refresh();
        return true;
      };

      // 정렬·거르기가 바뀌면 처음으로 — 안 그러면 빈 쪽을 보게 된다
      const reset = () => { page = 0; shown = step(); };
      ctx.on('sortChanged', reset);
      ctx.on('filterChanged', reset);
      ctx.on('rowsChanged', reset);

      if (typeof document === 'undefined') return;
      const root = api.store.get('rootEl') as HTMLElement | undefined;
      const doc = root?.ownerDocument ?? document;
      injectCss(doc);
      const bar = doc.createElement('div');
      bar.className = `gg-pager gg-pager-${mode}`;
      bar.setAttribute('role', 'navigation');
      bar.setAttribute('aria-label', L.pageOf.replace(/\{[pn]\}/g, '').trim() || 'pagination');
      // 🔴 루트 **밖**(afterend)에 붙이면 높이가 고정된 부모를 넘쳐 아래 요소를 덮는다
      //    (실측: 쪽 단추가 다음 그리드 머리에 가려 못 눌렸다).
      //    루트 안 .gg-main(세로 flex)의 마지막 자식으로 넣으면 높이를 나눠 쓴다.
      const host = o.container ?? (root?.querySelector('.gg-main') as HTMLElement | null) ?? root;
      if (!host) return;
      host.appendChild(bar);

      const n = (v: number) => v.toLocaleString();
      const fill = (t: string, vals: Record<string, number>) =>
        t.replace(/\{(\w+)\}/g, (_, k) => (vals[k] != null ? n(vals[k]) : ''));

      /* ── 좁으면 번호를 접는다. 390px 화면에 번호 열 개를 늘어놓으면 줄이 넘친다 ── */
      let narrow = false;
      const ro = typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            const next = bar.clientWidth > 0 && bar.clientWidth < 560;
            if (next !== narrow) { narrow = next; render(); }
          })
        : null;
      ro?.observe(bar);

      const render = () => {
        bar.replaceChildren();
        bar.classList.toggle('gg-pager-narrow', narrow);

        /* 왼쪽 — 총 건수와 지금 보고 있는 구간. 이게 없으면 사람이 어디쯤인지 모른다. */
        const left = doc.createElement('div');
        left.className = 'gg-pager-left';
        const totalEl = doc.createElement('b');
        totalEl.className = 'gg-pager-total';
        totalEl.textContent = fill(L.rowsTotal, { n: total });
        left.appendChild(totalEl);
        if (total) {
          const from = mode === 'pages' ? page * Math.min(size, total) + 1 : 1;
          const to = mode === 'pages' ? Math.min(total, (page + 1) * size) : Math.min(total, Math.max(step(), shown));
          const range = doc.createElement('span');
          range.className = 'gg-pager-range';
          range.textContent = `${n(from)}–${n(to)}`;
          left.appendChild(range);
        }
        bar.appendChild(left);

        /* 가운데 — 방식마다 다른 조작부 */
        const mid = doc.createElement('div');
        mid.className = 'gg-pager-mid';
        if (mode === 'pages') renderPages(mid);
        else renderMore(mid);
        bar.appendChild(mid);

        /* 오른쪽 — 노출 개수 */
        if (o.pageSizes?.length) {
          const sel = doc.createElement('select');
          sel.className = 'gg-pager-size';
          sel.setAttribute('aria-label', fill(L.perPage, { n: 0 }).replace(/^0/, '').trim() || 'page size');
          for (const s of o.pageSizes) {
            const op = doc.createElement('option');
            op.value = String(s);
            op.textContent = s > 0 ? fill(L.perPage, { n: s }) : L.showAll;
            if (s > 0 ? s === size : size === Number.MAX_SAFE_INTEGER) op.selected = true;
            sel.appendChild(op);
          }
          sel.addEventListener('change', () => api.setPageSize(Number(sel.value)));
          bar.appendChild(sel);
        }
      };

      /** 한국식 번호 묶음 — `처음 이전 [1]…[10] 다음 맨끝`. */
      function renderPages(mid: HTMLElement): void {
        const pages = pageCount();
        const block = Math.floor(page / blockSize);
        const start = block * blockSize;
        const end = Math.min(pages, start + blockSize);

        const nav = (label: string, to: number, dis: boolean, cls = '') => {
          const b = doc.createElement('button');
          b.type = 'button';
          b.className = `gg-pg-nav ${cls}`.trim();
          b.textContent = label;
          b.disabled = dis;
          b.addEventListener('click', () => api.setPage(to));
          mid.appendChild(b);
        };

        if (!narrow) nav(L.first, 0, page === 0);
        // ⚠️ `이전`·`다음` 은 **한 쪽씩**이다. 국내 화면 중에는 이걸 묶음(10쪽) 이동으로 쓰는 곳도
        //    있는데, 글자만 보고 한 쪽을 기대한 사람이 갑자기 11쪽에 가 있으면 길을 잃는다.
        //    묶음은 지금 쪽을 따라 저절로 넘어간다(10쪽에서 다음을 누르면 11–20 이 보인다).
        nav(L.prev, page - 1, page === 0);

        if (narrow) {
          const cur = doc.createElement('span');
          cur.className = 'gg-pg-cur';
          cur.textContent = fill(L.pageOf, { p: page + 1, n: pages });
          mid.appendChild(cur);
        } else {
          for (let i = start; i < end; i++) {
            const b = doc.createElement('button');
            b.type = 'button';
            b.className = 'gg-pg-num' + (i === page ? ' gg-on' : '');
            b.textContent = n(i + 1);
            if (i === page) b.setAttribute('aria-current', 'page');
            b.addEventListener('click', () => api.setPage(i));
            mid.appendChild(b);
          }
        }

        nav(L.next, page + 1, page >= pages - 1);
        if (!narrow) nav(L.last, pages - 1, page >= pages - 1);

        if (o.jump && !narrow) {
          const box = doc.createElement('span');
          box.className = 'gg-pg-jump';
          const inp = doc.createElement('input');
          inp.type = 'text';
          inp.inputMode = 'numeric';
          inp.value = String(page + 1);
          inp.setAttribute('aria-label', fill(L.pageOf, { p: page + 1, n: pages }));
          const go = () => {
            const v = Number(inp.value.replace(/\D/g, ''));
            if (v >= 1) api.setPage(v - 1); else inp.value = String(page + 1);
          };
          // ⚠️ 그리드 자판(방향키·Enter)이 가로채지 않게 여기서 멈춘다
          inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); e.stopPropagation(); });
          inp.addEventListener('blur', go);
          box.append(inp, doc.createTextNode(` / ${n(pages)}`));
          mid.appendChild(box);
        }
      }

      /** `더 보기` — infinite 에서도 남겨 둔다(스크롤이 안 먹는 상황이 있다). */
      function renderMore(mid: HTMLElement): void {
        const done = shown >= total;
        const b = doc.createElement('button');
        b.type = 'button';
        b.className = 'gg-pg-more';
        b.disabled = done;
        b.textContent = done ? L.allLoaded : `${L.loadMore} (+${n(Math.min(step(), total - shown))})`;
        b.addEventListener('click', () => api.loadMoreRows!());
        mid.appendChild(b);
      }

      /* ── 무한 — 바닥에 가까워지면 이어 붙인다 ── */
      let pending = false;
      const onScroll = () => {
        if (mode !== 'infinite' || pending || shown >= total) return;
        const body = root?.querySelector('.gg-body') as HTMLElement | null;
        if (!body) return;
        if (body.scrollHeight - body.scrollTop - body.clientHeight > (o.threshold ?? 320)) return;
        // ⚠️ 한 번에 여러 번 부르면 한 화면에 몇 뭉치가 한꺼번에 붙는다 — 다음 프레임까지 막는다
        pending = true;
        requestAnimationFrame(() => { pending = false; api.loadMoreRows!(); });
      };
      if (mode === 'infinite') ctx.on('scroll', onScroll);

      render();
      ctx.on('viewChanged', render);
      return () => {
        ro?.disconnect();
        bar.remove();
        delete api.setPage; delete api.getPage; delete api.setPageSize; delete api.getPageSize;
        delete api.getPageCount; delete api.getRowTotal; delete api.loadMoreRows;
      };
    },
  };
}

const CSS_ID = 'gg-pager-css';
const CSS = `
.gg-pager { flex: none; display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 6px 10px;
  font-size: 12.5px; color: var(--gg-fg); border-top: 1px solid var(--gg-border); background: var(--gg-surface); }
.gg-pager-left { display: flex; align-items: baseline; gap: 8px; flex: none; }
.gg-pager-total { font-weight: 600; }
.gg-pager-range { color: var(--gg-muted); font-variant-numeric: tabular-nums; }
/* 가운데 조작부는 **화면 가운데**에 온다 — 왼쪽 글자 길이에 따라 번호가 춤추면 누르기 어렵다 */
.gg-pager-mid { flex: 1; display: flex; align-items: center; justify-content: center; gap: 3px; min-width: 0; flex-wrap: nowrap; }
.gg-pg-num, .gg-pg-nav, .gg-pg-more {
  height: 28px; min-width: 28px; padding: 0 8px; border: 1px solid transparent; border-radius: 7px;
  background: transparent; color: var(--gg-fg); font: inherit; font-size: 12.5px; cursor: pointer;
  font-variant-numeric: tabular-nums; }
.gg-pg-num:hover, .gg-pg-nav:hover:not(:disabled), .gg-pg-more:hover:not(:disabled) { background: var(--gg-row-hover); }
.gg-pg-nav { color: var(--gg-muted); }
.gg-pg-nav:disabled { opacity: .3; cursor: default; }
/* 지금 쪽은 **채워서** 보여 준다 — 밑줄이나 색만으로는 작은 글씨에서 안 보인다 */
.gg-pg-num.gg-on { background: var(--gg-accent); border-color: var(--gg-accent); color: #fff; font-weight: 600; }
.gg-pg-cur { color: var(--gg-muted); font-variant-numeric: tabular-nums; padding: 0 6px; }
.gg-pg-more { border-color: var(--gg-border-strong); padding: 0 16px; }
.gg-pg-more:disabled { opacity: .45; cursor: default; border-color: var(--gg-border); }
.gg-pg-jump { display: inline-flex; align-items: center; gap: 4px; margin-left: 8px; color: var(--gg-muted); }
.gg-pg-jump input { width: 46px; height: 26px; text-align: center; border: 1px solid var(--gg-border-strong);
  border-radius: 6px; background: var(--gg-bg); color: var(--gg-fg); font: inherit; font-size: 12.5px; }
.gg-pager-size { flex: none; height: 28px; border: 1px solid var(--gg-border-strong); border-radius: 7px;
  background: var(--gg-bg); color: var(--gg-fg); font: inherit; font-size: 12.5px; padding: 0 6px; }
/* 좁으면 번호를 접고(가운데가 '3 / 25 쪽' 하나가 된다) 구간 표시를 감춘다 */
.gg-pager-narrow .gg-pager-range { display: none; }
`;
function injectCss(doc: Document): void {
  if (doc.getElementById(CSS_ID)) return;
  const s = doc.createElement('style');
  s.id = CSS_ID; s.textContent = CSS;
  doc.head.appendChild(s);
}

export default paginationPlugin;
