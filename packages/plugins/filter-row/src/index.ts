import type { GridPlugin, ResolvedColumn, FilterOp } from '@ggrid/core';

export interface FilterRowOptions {
  /** 몇 ms 쉬었다 거를지(기본 250). 타이핑마다 10만 줄을 훑으면 화면이 끊긴다. */
  debounce?: number;
  /** 이 열에는 칸을 안 둔다. */
  skip?: string[];
  /** 글자 열의 기본 조건(기본 `contains`). */
  textOp?: FilterOp;
}

/**
 * **필터 행** — 머리 아래 한 줄에 열마다 입력칸을 둔다.
 *
 * 열 메뉴 안의 필터는 "이 열을 걸러야지" 하고 **찾아 들어가야** 쓴다.
 * 늘 거르며 보는 화면(주문·재고·로그)에서는 칸이 그냥 보이는 편이 훨씬 빠르다.
 *
 * 열 메뉴 필터와 **같은 상태를 공유한다** — 여기서 치면 메뉴에도 반영되고 그 반대도 된다.
 * 두 벌로 두면 한쪽만 지워지는 순간 사람은 왜 안 걸러지는지 영영 모른다.
 */
export function filterRowPlugin<T = any>(o: FilterRowOptions = {}): GridPlugin<T> {
  return {
    name: 'filter-row',
    version: '0.1.0',
    setup(ctx) {
      const api = ctx.api;
      if (typeof document === 'undefined') return;
      const root = api.store.get('rootEl') as HTMLElement | undefined;
      if (!root) return;
      const doc = root.ownerDocument;
      injectCss(doc);
      const L = api.locale;                       // 글자는 그리드 언어를 따른다(직접 박으면 영어 화면에 한글이 남는다)
      const wait = o.debounce ?? 250;
      const skip = new Set(o.skip ?? []);

      const bar = doc.createElement('div');
      bar.className = 'gg-fltrow';
      const inputs = new Map<string, HTMLInputElement | HTMLSelectElement>();
      let timer = 0;

      const opFor = (c: ResolvedColumn<T>): FilterOp =>
        c.type === 'number' ? 'equals' : c.type === 'boolean' ? 'equals' : (o.textOp ?? 'contains');

      const push = (c: ResolvedColumn<T>, raw: string) => {
        clearTimeout(timer);
        timer = doc.defaultView!.setTimeout(() => {
          if (raw === '') api.setFilter(null, c.id);   // 빈 칸이면 그 열 필터를 뗀다
          else {
            let value: unknown = raw;
            if (c.type === 'number') { const n = Number(raw.replace(/,/g, '')); if (Number.isFinite(n)) value = n; }
            if (c.type === 'boolean') value = raw === 'true';
            api.setFilter({ columnId: c.id, op: opFor(c), value });
          }
        }, wait);
      };

      /** 칸을 열 폭·자리에 맞춰 다시 그린다. 열이 움직이면 같이 움직여야 한다. */
      const build = () => {
        bar.replaceChildren();
        inputs.clear();
        for (const c of api.visibleColumns) {
          const cell = doc.createElement('div');
          cell.className = 'gg-fltrow-cell' + (c.pinned ? ` gg-pin-${c.pinned}` : '');
          cell.style.width = `${c.width}px`;
          if (c.pinned === 'left') cell.style.left = `${c.left}px`;
          if (c.pinned === 'right') cell.style.right = `${api.layout.right - c.left - c.width}px`;
          if (c.filterable === false || skip.has(c.id) || c.id.startsWith('__')) { bar.appendChild(cell); continue; }

          let el: HTMLInputElement | HTMLSelectElement;
          if (c.type === 'boolean') {
            const sel = doc.createElement('select');
            for (const [v, t] of [['', L.all], ['true', L.yes], ['false', L.no]]) {
              const op = doc.createElement('option'); op.value = v; op.textContent = t; sel.appendChild(op);
            }
            sel.addEventListener('change', () => push(c, sel.value));
            el = sel;
          } else {
            const inp = doc.createElement('input');
            inp.type = 'search';
            inp.placeholder = c.type === 'number' ? '=' : L.search;
            inp.addEventListener('input', () => push(c, inp.value));
            // 그리드 자판(방향키·Delete)이 가로채지 않게
            inp.addEventListener('keydown', (e) => {
              if (e.key === 'Escape') { inp.value = ''; push(c, ''); }
              e.stopPropagation();
            });
            el = inp;
          }
          el.className = 'gg-fltrow-input';
          cell.appendChild(el);
          inputs.set(c.id, el);
          bar.appendChild(cell);
        }
        sync();
      };

      /** 열 메뉴에서 건 필터를 칸에도 비춘다 — 상태는 하나여야 한다. */
      const sync = () => {
        const by = new Map(api.filters.map((f) => [f.columnId, f]));
        for (const [id, el] of inputs) {
          const f = by.get(id);
          const v = f && f.value != null ? String(f.value) : '';
          if (el.value !== v) el.value = v;
        }
      };

      const main = root.querySelector('.gg-main') ?? root;
      const body = main.querySelector('.gg-body');
      // 머리 바로 아래 = 스크롤 상자 **위**. 상자 안에 넣으면 같이 스크롤돼 사라진다.
      main.insertBefore(bar, body);
      build();

      ctx.on('columnsChanged', build);
      ctx.on('columnResized', build);
      ctx.on('columnMoved', build);
      ctx.on('filterChanged', sync);
      // 가로로 밀면 칸도 같이 밀려야 한다 — 머리와 어긋나면 어느 열인지 알 수 없다
      const onScroll = () => { bar.scrollLeft = (body as HTMLElement).scrollLeft; };
      body?.addEventListener('scroll', onScroll, { passive: true });

      return () => {
        clearTimeout(timer);
        body?.removeEventListener('scroll', onScroll);
        bar.remove();
      };
    },
  };
}

const CSS_ID = 'gg-fltrow-css';
const CSS = `
/* ⚠️ 이 줄은 머리글과 **칸 하나까지 맞아야** 어느 열의 입력칸인지 알 수 있다.
   그러니 자리를 밀 수 있는 것(gap·padding·margin)은 물려받지 말고 여기서 0으로 못 박는다 —
   전에 코어의 같은 이름 규칙(사이드바 필터 목록의 .gg-frow)에서 gap:6px 이 새어 들어와
   열마다 6px 씩 밀렸다(마지막 열은 30px 넘게 어긋났다). 이름은 갈랐지만 남의 사이트에
   얹히면 또 무슨 규칙이 있을지 알 수 없다. */
.gg-fltrow { flex: none; display: flex; position: relative; overflow: hidden;
  gap: 0; padding: 0; margin: 0; border-radius: 0;
  border-bottom: 1px solid var(--gg-border); background: var(--gg-bg); }
.gg-fltrow-cell { flex: none; padding: 4px 6px; border-right: 1px solid var(--gg-border); background: inherit; }
.gg-fltrow-cell.gg-pin-left, .gg-fltrow-cell.gg-pin-right { position: sticky; z-index: 2; background: var(--gg-bg); }
.gg-fltrow-input { width: 100%; height: 26px; padding: 0 8px; font: inherit; font-size: 12px;
  border: 1px solid var(--gg-border); border-radius: 6px; background: var(--gg-bg); color: var(--gg-fg); }
.gg-fltrow-input:focus { outline: 2px solid var(--gg-focus); outline-offset: -1px; border-color: transparent; }
`;
function injectCss(doc: Document): void {
  if (doc.getElementById(CSS_ID)) return;
  const s = doc.createElement('style');
  s.id = CSS_ID; s.textContent = CSS;
  doc.head.appendChild(s);
}

export default filterRowPlugin;
