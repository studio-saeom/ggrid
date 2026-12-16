/**
 * 가상 스크롤 계산. DOM 을 모른다 — 숫자만 받아 숫자만 돌려준다.
 *
 * 10만 행을 다 그리면 브라우저가 죽는다. 보이는 줄 + 위아래 여유(overscan)만 그리고
 * 스크롤할 때 자리를 바꿔 끼운다. 그 "어디부터 어디까지" 를 여기서 정한다.
 */

export interface RowRange { start: number; end: number; offsetTop: number; }
export interface ColRange { start: number; end: number; }

/** 줄 높이가 전부 같을 때. 나눗셈 두 번이면 끝난다. */
export function rowRange(scrollTop: number, viewportH: number, rowHeight: number,
                         total: number, overscan = 4): RowRange {
  if (total <= 0 || rowHeight <= 0) return { start: 0, end: 0, offsetTop: 0 };
  const first = Math.floor(scrollTop / rowHeight);
  const visible = Math.ceil(viewportH / rowHeight) + 1;
  const start = Math.max(0, first - overscan);
  const end = Math.min(total, first + visible + overscan);
  return { start, end, offsetTop: start * rowHeight };
}

/**
 * 줄 높이가 제각각일 때(펼친 묶음·긴 글 줄바꿈). 누적 높이 표에서 이진 탐색한다.
 * `offsets[i]` = i 번째 줄의 윗변 y, 길이는 total+1.
 */
export function rowRangeVariable(scrollTop: number, viewportH: number, offsets: number[],
                                 overscan = 4): RowRange {
  const total = offsets.length - 1;
  if (total <= 0) return { start: 0, end: 0, offsetTop: 0 };
  const first = lowerBound(offsets, scrollTop) ;
  let end = lowerBound(offsets, scrollTop + viewportH) + 1;
  const start = Math.max(0, first - overscan);
  end = Math.min(total, end + overscan);
  return { start, end, offsetTop: offsets[start] };
}

export function buildOffsets(heights: ArrayLike<number>): number[] {
  const out = new Array(heights.length + 1);
  out[0] = 0;
  for (let i = 0; i < heights.length; i++) out[i + 1] = out[i] + heights[i];
  return out;
}

/** offsets 에서 y 를 품는 줄의 번호(offsets[i] <= y < offsets[i+1]). */
function lowerBound(offsets: number[], y: number): number {
  let lo = 0, hi = offsets.length - 2;
  if (y <= 0) return 0;
  if (y >= offsets[hi + 1]) return hi;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (offsets[mid] <= y) lo = mid; else hi = mid - 1;
  }
  return lo;
}

/**
 * 가운데(고정 안 된) 열 중 보이는 범위. `lefts[i]` = i 번째 가운데 열의 왼쪽 x.
 * 열은 수십 개라 선형 탐색이면 충분하고 오히려 빠르다.
 */
export function colRange(scrollLeft: number, viewportW: number, lefts: number[], widths: number[],
                         overscan = 1): ColRange {
  const n = lefts.length;
  if (!n) return { start: 0, end: 0 };
  let start = 0;
  while (start < n - 1 && lefts[start] + widths[start] <= scrollLeft) start++;
  let end = start;
  while (end < n && lefts[end] < scrollLeft + viewportW) end++;
  return { start: Math.max(0, start - overscan), end: Math.min(n, end + overscan) };
}
