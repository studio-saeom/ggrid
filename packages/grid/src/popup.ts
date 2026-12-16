import { h, on, px } from './dom';

/**
 * 떠 있는 판(메뉴·필터·컨텍스트 메뉴)의 공통 뼈대.
 *
 * 🔴 처음엔 그리드 안에 붙였는데, 그리드가 `overflow:hidden` 이라 **메뉴 아랫부분이 잘렸다**
 *    (실제 화면에서 거르기 칸이 반쯤 가려짐). 그래서 `document.body` 에 `position:fixed` 로 띄운다.
 *    대신 테마 변수(`--gg-*`)가 `.gg-root` 에 있어서 밖에서는 안 먹는다 → 루트의 테마 클래스를
 *    판에도 붙이고, 테마 CSS 는 `.gg-root` 와 `.gg-popup` 둘 다에 걸어 둔다.
 */
export class Popup {
  el: HTMLElement | null = null;
  private offs: (() => void)[] = [];
  onClose?: () => void;

  constructor(private root: HTMLElement) {}

  open(content: HTMLElement, anchor: DOMRect | { x: number; y: number }, opts: { align?: 'left' | 'right'; minWidth?: number } = {}): HTMLElement {
    this.close();
    // 테마와 밀도 설정은 판에도 따라와야 한다(판은 .gg-root 밖, body 에 뜬다)
    const carry = Array.from(this.root.classList).filter((c) => c.startsWith('gg-theme-') || c === 'gg-compact');
    const p = h('div', ['gg-popup', ...carry].join(' '), { role: 'menu' });
    p.style.font = getComputedStyle(this.root).font;
    if (opts.minWidth) p.style.minWidth = px(opts.minWidth);
    p.appendChild(content);
    document.body.appendChild(p);
    this.place(p, anchor, opts.align ?? 'right');
    p.addEventListener('mousedown', (e) => e.stopPropagation());
    p.addEventListener('click', (e) => e.stopPropagation());
    this.el = p;
    setTimeout(() => {
      // ⚠️ mousedown 은 터치에서 **손을 뗀 뒤에야** 가짜로 온다 — 그동안 판이 안 닫힌다.
      //    pointerdown 은 마우스·손가락 모두 누르는 즉시 온다.
      this.offs.push(on(document, 'pointerdown', (e) => { if (!p.contains(e.target as Node)) this.close(); }, { capture: true }));
      this.offs.push(on(document, 'keydown', (e) => { if (e.key === 'Escape') this.close(); }));
      // 그리드가 스크롤되면 붙어 있던 자리가 어긋난다 → 닫는다
      this.offs.push(on(this.root, 'scroll', () => this.close(), { capture: true, passive: true }));
      // 🔴 모바일에서 **누르자마자 사라지던** 원인이 여기였다.
      //    폰은 주소창이 접히거나 자판이 올라오기만 해도 `resize` 를 쏜다 — 높이만 바뀐다.
      //    · 아래에서 올라온 판은 바닥에 붙어 있어 크기가 바뀌어도 어긋날 일이 없다 → 아예 안 닫는다
      //    · 붙어 뜨는 판은 **가로가 바뀔 때만** 닫는다(회전·창 크기 변경)
      let w = window.innerWidth;
      this.offs.push(on(window, 'resize', () => {
        if (window.innerWidth === w) return;      // 폰은 주소창만 접혀도 resize 를 쏜다(높이만 바뀜)
        w = window.innerWidth;
        this.close();
      }));
    }, 0);
    return p;
  }

  /**
   * 붙일 자리 정하기.
   *
   * ⚠️ 예전엔 "아래에 안 들어가면 위로 뒤집는다" 였다. 폰에서는 필터 판이 화면보다 길어서
   *    **위로 뒤집어도 안 들어가고**, 맨 위(8px)에 붙어 **누른 열을 덮어 버렸다**(실측: 열 위 59px).
   *    이제는 위·아래 중 **자리가 더 넓은 쪽**을 고르고, 그 자리에 맞게 높이를 줄인다.
   *    누른 곳이 보이는 채로 남는 게 짧은 판보다 중요하다.
   */
  private place(p: HTMLElement, a: DOMRect | { x: number; y: number }, align: 'left' | 'right'): void {
    p.style.visibility = 'hidden';
    p.style.maxHeight = '';
    const w = p.offsetWidth, hgt = p.offsetHeight;
    const vw = window.innerWidth, vh = window.innerHeight;
    const M = 8;
    let left: number, top: number, maxH: number;
    if ('width' in a) {
      left = align === 'right' ? a.right - w : a.left;
      const below = vh - a.bottom - M - 4, above = a.top - M - 4;
      if (hgt <= below || below >= above) { top = a.bottom + 4; maxH = below; }
      else { maxH = above; top = Math.max(M, a.top - Math.min(hgt, above) - 4); }
    } else {
      left = a.x;
      const below = vh - a.y - M;
      if (hgt <= below) { top = a.y; maxH = below; }
      else { top = Math.max(M, vh - Math.min(hgt, vh - 2 * M) - M); maxH = vh - top - M; }
    }
    left = Math.max(M, Math.min(left, vw - w - M));
    p.style.left = px(left); p.style.top = px(top);
    p.style.maxHeight = px(Math.max(120, maxH));
    p.style.visibility = '';
  }

  close(): void {
    for (const o of this.offs) o();
    this.offs = [];
    if (this.el) { this.el.remove(); this.el = null; this.onClose?.(); }
  }

  get isOpen(): boolean { return !!this.el; }
}

/** 메뉴 항목 버튼 하나. */
export function menuItem(label: string, act: () => void, opts: { icon?: string; disabled?: boolean; check?: boolean; sub?: string } = {}): HTMLElement {
  const b = h('button', 'gg-menu-item' + (opts.check ? ' gg-on' : ''), { type: 'button', role: 'menuitem' });
  b.appendChild(h('span', 'gg-menu-icon', { text: opts.icon ?? '' }));
  b.appendChild(h('span', 'gg-menu-label', { text: label }));
  if (opts.sub) b.appendChild(h('span', 'gg-menu-sub', { text: opts.sub }));
  if (opts.disabled) b.disabled = true;
  b.addEventListener('click', act);
  return b;
}
export function menuSep(): HTMLElement { return h('div', 'gg-menu-sep'); }
