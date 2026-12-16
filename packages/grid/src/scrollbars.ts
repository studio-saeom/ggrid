import { h, on, px } from './dom';

export interface BarMetrics {
  /** 세로 막대가 시작할 y — 머리(+위 고정 줄) 아래. */
  top: number;
  /** 아래에서 띄울 거리 — 바닥(총계·고정 줄) 위. */
  bottom: number;
  /** 가로 막대가 시작할 x — 왼쪽 고정 열 다음. */
  left: number;
  /** 오른쪽에서 띄울 거리 — 오른쪽 고정 열 앞. */
  right: number;
}

/**
 * 직접 그리는 스크롤 막대.
 *
 * 왜 필요한가: 이 그리드는 **스크롤 상자가 하나**고 머리·바닥은 그 안에서 sticky 로 붙는다
 * (그래서 머리·고정열 동기화 JS 가 없다). 그 대가로 브라우저가 그리는 세로 막대가
 * **머리글 옆까지 올라온다** — 표의 머리 옆에 막대가 붙어 있으면 지저분하다(사용자 지적).
 *
 * 그래서 native 막대는 숨기고, 머리 아래·바닥 위에서만 도는 막대를 직접 그린다.
 * 스크롤 자체는 그대로 native 다(휠·트랙패드·키보드·관성 전부 브라우저가 한다) —
 * 우리는 **위치를 비추고, 끌면 scrollTop 을 옮길** 뿐이다.
 */
export class Scrollbars {
  private v: HTMLElement;
  private vt: HTMLElement;
  private hb: HTMLElement;
  private ht: HTMLElement;
  private offs: (() => void)[] = [];
  private hideTimer = 0;
  private dragging = false;

  constructor(private host: HTMLElement, private body: HTMLElement, private metrics: () => BarMetrics) {
    this.v = h('div', 'gg-vbar');
    this.vt = h('div', 'gg-thumb');
    this.v.appendChild(this.vt);
    this.hb = h('div', 'gg-hbar');
    this.ht = h('div', 'gg-thumb');
    this.hb.appendChild(this.ht);
    host.appendChild(this.v);
    host.appendChild(this.hb);

    this.offs.push(on(body, 'scroll', () => { this.update(); this.flash(); }, { passive: true }));
    // 손이 표 위에 있으면 계속 보인다(어디쯤인지 알아야 하니까)
    this.offs.push(on(host, 'mouseenter', () => this.show(true)));
    this.offs.push(on(host, 'mouseleave', () => { if (!this.dragging) this.show(false); }));
    this.drag(this.vt, 'y');
    this.drag(this.ht, 'x');
    // 막대 빈 곳을 누르면 한 화면씩
    this.offs.push(on(this.v, 'mousedown', (e) => {
      if (e.target === this.vt) return;
      const r = this.v.getBoundingClientRect();
      this.body.scrollTop += (e.clientY < this.vt.getBoundingClientRect().top ? -1 : 1) * this.body.clientHeight * 0.9;
      void r;
    }));
    this.offs.push(on(this.hb, 'mousedown', (e) => {
      if (e.target === this.ht) return;
      this.body.scrollLeft += (e.clientX < this.ht.getBoundingClientRect().left ? -1 : 1) * this.body.clientWidth * 0.9;
    }));
  }

  private drag(thumb: HTMLElement, axis: 'x' | 'y'): void {
    this.offs.push(on(thumb, 'mousedown', (e) => {
      e.preventDefault(); e.stopPropagation();
      this.dragging = true;
      this.host.classList.add('gg-scrolling');
      const startPos = axis === 'y' ? e.clientY : e.clientX;
      const startScroll = axis === 'y' ? this.body.scrollTop : this.body.scrollLeft;
      const track = axis === 'y' ? this.v.clientHeight : this.hb.clientWidth;
      const thumbSize = axis === 'y' ? thumb.offsetHeight : thumb.offsetWidth;
      const scrollable = axis === 'y'
        ? this.body.scrollHeight - this.body.clientHeight
        : this.body.scrollWidth - this.body.clientWidth;
      const room = Math.max(1, track - thumbSize);
      const move = on(document, 'mousemove', (ev) => {
        const d = ((axis === 'y' ? ev.clientY : ev.clientX) - startPos) / room * scrollable;
        if (axis === 'y') this.body.scrollTop = startScroll + d;
        else this.body.scrollLeft = startScroll + d;
      });
      const up = on(document, 'mouseup', () => {
        move(); up();
        this.dragging = false;
        this.host.classList.remove('gg-scrolling');
        if (!this.host.matches(':hover')) this.show(false);
      });
    }));
  }

  private show(on_: boolean): void {
    this.host.classList.toggle('gg-show-bars', on_);
  }
  /** 스크롤하는 동안 잠깐 보였다 사라진다(macOS 처럼). */
  private flash(): void {
    this.show(true);
    clearTimeout(this.hideTimer);
    this.hideTimer = window.setTimeout(() => { if (!this.dragging && !this.host.matches(':hover')) this.show(false); }, 900);
  }

  /** 렌더러가 그린 뒤·스크롤할 때 부른다. */
  update(): void {
    const b = this.body, m = this.metrics();
    const MIN = 28;

    const vTrack = Math.max(0, b.clientHeight - m.top - m.bottom);
    const vNeed = b.scrollHeight - b.clientHeight > 1 && vTrack > MIN;
    // ⚠️ `display = ''` 로 지우면 CSS 의 `display: none` 이 다시 이겨 막대가 영영 안 보인다(실측).
    //    보일 때는 값을 **명시**해야 한다.
    this.v.style.display = vNeed ? 'block' : 'none';
    if (vNeed) {
      this.v.style.top = px(m.top);
      this.v.style.height = px(vTrack);
      const size = Math.max(MIN, vTrack * (b.clientHeight / b.scrollHeight));
      const max = b.scrollHeight - b.clientHeight;
      this.vt.style.height = px(size);
      this.vt.style.transform = `translateY(${((vTrack - size) * (b.scrollTop / max)).toFixed(1)}px)`;
    }

    const hTrack = Math.max(0, b.clientWidth - m.left - m.right);
    const hNeed = b.scrollWidth - b.clientWidth > 1 && hTrack > MIN;
    this.hb.style.display = hNeed ? 'block' : 'none';
    if (hNeed) {
      this.hb.style.left = px(m.left);
      this.hb.style.width = px(hTrack);
      const size = Math.max(MIN, hTrack * (b.clientWidth / b.scrollWidth));
      const max = b.scrollWidth - b.clientWidth;
      this.ht.style.width = px(size);
      this.ht.style.transform = `translateX(${((hTrack - size) * (b.scrollLeft / max)).toFixed(1)}px)`;
    }
  }

  destroy(): void {
    clearTimeout(this.hideTimer);
    for (const o of this.offs) o();
    this.v.remove(); this.hb.remove();
  }
}
