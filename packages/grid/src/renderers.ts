import type { CellRenderer } from '@ggrid/core';
import { h, svg, escapeHtml } from './dom';

/**
 * 기본 셀 렌더러. 열의 `renderer` 이름으로 고른다.
 * 렌더러는 `el` 안에 **직접 그린다** — 프레임워크 없이도 되고, 프레임워크 래퍼는
 * 여기에 자기 컴포넌트를 마운트한다.
 */

export const checkboxRenderer: CellRenderer = ({ value, el, ctx }) => {
  const box = h('input', 'gg-checkbox', { type: 'checkbox' });
  box.checked = !!value;
  box.disabled = !ctx.api.isEditable(ctx.rowIndex, ctx.column.id);
  box.addEventListener('click', (e) => e.stopPropagation());
  box.addEventListener('change', () => ctx.api.setValue(ctx.rowIndex, ctx.column.id, box.checked));
  el.appendChild(box);
};

export const linkRenderer: CellRenderer = ({ value, formatted, el, params }) => {
  if (value == null || value === '') return;
  const a = h('a', 'gg-link', { href: String(params?.href ?? value), target: String(params?.target ?? '_blank'), rel: 'noopener' });
  a.textContent = formatted;
  a.addEventListener('click', (e) => e.stopPropagation());
  el.appendChild(a);
};

/** 0~100(또는 params.max) 를 막대로. */
export const progressRenderer: CellRenderer = ({ value, el, params }) => {
  const max = Number(params?.max ?? 100);
  const n = Math.max(0, Math.min(Number(value) || 0, max));
  const wrap = h('div', 'gg-progress');
  const bar = h('div', 'gg-progress-bar');
  bar.style.width = `${(n / max) * 100}%`;
  wrap.appendChild(bar);
  const label = h('span', 'gg-progress-label', { text: params?.label === false ? '' : `${Math.round((n / max) * 100)}%` });
  el.appendChild(wrap); el.appendChild(label);
};

/** 값 → 색 배지. `params.colors = { 완료:'green', 대기:'gray' }` 또는 함수. */
export const badgeRenderer: CellRenderer = ({ value, formatted, el, params }) => {
  if (value == null || value === '') return;
  const colors = params?.colors as Record<string, string> | ((v: unknown) => string) | undefined;
  const color = typeof colors === 'function' ? colors(value) : colors?.[String(value)] ?? 'gray';
  const b = h('span', `gg-badge gg-badge-${escapeHtml(color)}`, { text: formatted });
  el.appendChild(b);
};

export const imageRenderer: CellRenderer = ({ value, el, params }) => {
  if (!value) return;
  const img = h('img', 'gg-img', { src: String(value), alt: '', loading: 'lazy' });
  if (params?.size) img.style.height = `${params.size}px`;
  el.appendChild(img);
};

/** 여러 값을 콤마로 이어 준다. 배열 열에. */
export const tagsRenderer: CellRenderer = ({ value, el }) => {
  const arr = Array.isArray(value) ? value : value == null ? [] : [value];
  for (const v of arr) el.appendChild(h('span', 'gg-tag', { text: String(v) }));
};

/** 숫자 앞에 +/− 색을 준다(증감·수익률). */
export const deltaRenderer: CellRenderer = ({ value, formatted, el }) => {
  const n = Number(value);
  el.textContent = formatted;
  if (Number.isFinite(n) && n !== 0) el.classList.add(n > 0 ? 'gg-up' : 'gg-down');
};

/** 별점(0~5). */
export const ratingRenderer: CellRenderer = ({ value, el, params }) => {
  const max = Number(params?.max ?? 5);
  const n = Math.max(0, Math.min(Number(value) || 0, max));
  const s = h('span', 'gg-rating', { title: String(n) });
  s.textContent = '★'.repeat(Math.round(n)) + '☆'.repeat(max - Math.round(n));
  el.appendChild(s);
};

/** 스파크라인 — 숫자 배열을 작은 선/막대/면 차트로. `params.type = 'line' | 'bar' | 'area'`. */
export const sparklineRenderer: CellRenderer = ({ value, el, params }) => {
  const arr = (Array.isArray(value) ? value : []).map(Number).filter((n) => Number.isFinite(n));
  if (arr.length < 2) return;
  const type = String(params?.type ?? 'line');
  const W = Number(params?.width ?? 100), H = Number(params?.height ?? 22), pad = 1;
  const min = Math.min(...arr), max = Math.max(...arr), span = max - min || 1;
  const x = (i: number) => pad + (i / (arr.length - 1)) * (W - 2 * pad);
  const y = (v: number) => H - pad - ((v - min) / span) * (H - 2 * pad);
  const color = String(params?.color ?? 'var(--gg-accent)');
  const box = svg('svg', { class: 'gg-spark', width: W, height: H, viewBox: `0 0 ${W} ${H}` });
  if (type === 'bar') {
    const bw = (W - 2 * pad) / arr.length;
    arr.forEach((v, i) => box.appendChild(svg('rect', {
      x: (pad + i * bw).toFixed(1), y: y(v).toFixed(1),
      width: Math.max(1, bw - 1).toFixed(1), height: (H - pad - y(v)).toFixed(1),
      fill: color, opacity: v < 0 ? '.5' : '.9',
    })));
  } else {
    const pts = arr.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
    if (type === 'area') box.appendChild(svg('polygon', { points: `${x(0)},${H} ${pts} ${x(arr.length - 1)},${H}`, fill: color, opacity: '.18' }));
    box.appendChild(svg('polyline', { points: pts, fill: 'none', stroke: color, 'stroke-width': '1.5', 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    const last = arr.length - 1;
    box.appendChild(svg('circle', { cx: x(last).toFixed(1), cy: y(arr[last]).toFixed(1), r: 2, fill: color }));
  }
  el.appendChild(box);
  el.title = `${arr[0]} → ${arr[arr.length - 1]} (최소 ${min} · 최대 ${max})`;
};

export const BUILTIN_RENDERERS: Record<string, CellRenderer> = {
  sparkline: sparklineRenderer,
  checkbox: checkboxRenderer, link: linkRenderer, progress: progressRenderer,
  badge: badgeRenderer, image: imageRenderer, tags: tagsRenderer, delta: deltaRenderer, rating: ratingRenderer,
};
