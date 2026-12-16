/** 아주 작은 DOM 도우미. 프레임워크 없이 그리므로 이것만으로 충분해야 한다. */

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K, cls?: string, attrs?: Record<string, string | number | boolean | undefined>,
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (attrs) for (const k in attrs) {
    const v = attrs[k];
    if (v === undefined || v === false) continue;
    if (k === 'text') el.textContent = String(v);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  return el;
}

/**
 * SVG 요소. HTML 과 이름 공간이 달라 `createElement` 로 만들면 **화면에 안 나온다**
 * (모양은 맞는데 아무것도 안 보이는 그 증상). 문자열로 붙이지 않으려면 이게 필요하다.
 */
export function svg<K extends keyof SVGElementTagNameMap>(
  tag: K, attrs?: Record<string, string | number | undefined>,
): SVGElementTagNameMap[K] {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  if (attrs) for (const k in attrs) {
    const v = attrs[k];
    if (v !== undefined) el.setAttribute(k, String(v));
  }
  return el;
}

export function on<K extends keyof HTMLElementEventMap>(
  el: HTMLElement | Document | Window, type: K,
  fn: (e: HTMLElementEventMap[K]) => void, opts?: AddEventListenerOptions,
): () => void {
  el.addEventListener(type, fn as EventListener, opts);
  return () => el.removeEventListener(type, fn as EventListener, opts);
}

export function px(n: number): string { return `${n}px`; }

export function closest(el: EventTarget | null, sel: string): HTMLElement | null {
  return el instanceof Element ? (el.closest(sel) as HTMLElement | null) : null;
}

let _canvas: CanvasRenderingContext2D | null = null;
/** 글자 폭을 잰다(폭 자동 맞춤용). DOM 에 넣어 재는 것보다 100배 빠르다. */
export function textWidth(text: string, font: string): number {
  if (!_canvas) _canvas = document.createElement('canvas').getContext('2d');
  if (!_canvas) return text.length * 8;
  _canvas.font = font;
  return _canvas.measureText(text).width;
}

/** 프레임당 한 번만 부르게 묶는다. 스크롤 이벤트는 프레임보다 잦다. */
export function raf(fn: () => void): { schedule: () => void; cancel: () => void } {
  let id = 0;
  return {
    schedule() { if (!id) id = requestAnimationFrame(() => { id = 0; fn(); }); },
    cancel() { if (id) { cancelAnimationFrame(id); id = 0; } },
  };
}

export function clamp(v: number, lo: number, hi: number): number { return Math.max(lo, Math.min(v, hi)); }

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
