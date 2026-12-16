/**
 * CSV 읽기.
 *
 * 내보내기만 있고 읽기가 없으면 반쪽이다 — 사람들은 늘 남이 준 csv 를 들고 온다.
 * 그리고 그 파일은 대개 우리가 쓴 것이 아니라서, 다음을 다 견뎌야 한다:
 *   · 따옴표 안의 쉼표·줄바꿈, `""` 로 쓴 따옴표
 *   · CRLF / LF 섞임, 맨 앞의 BOM(엑셀이 붙인다)
 *   · 구분자가 `,` 가 아님 — 유럽·한국 엑셀은 `;`, 붙여넣기는 탭
 *   · `1,234` 같은 천단위 숫자, `TRUE/FALSE`, ISO 날짜
 *
 * 의존성 없이 한 글자씩 읽는다. 정규식으로 자르면 따옴표 안 줄바꿈에서 반드시 깨진다.
 */

export interface ParseOptions {
  /** 구분자. 안 주면 첫 줄을 보고 고른다(`,` `;` `\t` `|`). */
  delimiter?: string;
  /** 첫 줄을 머리글로 볼지(기본 true). */
  header?: boolean;
  /** 숫자·불리언·날짜로 바꿀지(기본 true). false 면 전부 글자. */
  typed?: boolean;
  /** 빈 줄 건너뛰기(기본 true). */
  skipEmpty?: boolean;
}

export interface ParsedCsv {
  headers: string[];
  /** `header: true` 면 머리글을 열쇠로 하는 객체, 아니면 배열. */
  rows: Record<string, unknown>[];
  /** 실제로 쓴 구분자 — 화면에 "; 로 읽었습니다" 라고 알려 줄 때 쓴다. */
  delimiter: string;
}

/**
 * 첫 줄에서 가장 많이 나오는 후보를 고른다.
 * ⚠️ **따옴표 안은 안 센다** — `"a,a";b` 는 세미콜론 파일인데 쉼표를 세면 비긴다(실측).
 */
export function sniffDelimiter(text: string): string {
  const line = firstLineOutsideQuotes(text);
  const count = new Map<string, number>([[',', 0], [';', 0], ['\t', 0], ['|', 0]]);
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') { if (q && line[i + 1] === '"') { i++; continue; } q = !q; continue; }
    if (!q && count.has(c)) count.set(c, count.get(c)! + 1);
  }
  const best = [...count].sort((a, b) => b[1] - a[1])[0];
  return best[1] > 0 ? best[0] : ',';
}

function firstLineOutsideQuotes(text: string): string {
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') { if (q && text[i + 1] === '"') { i++; continue; } q = !q; continue; }
    if (!q && (c === '\n' || c === '\r')) return text.slice(0, i);
  }
  return text;
}

/** 표를 줄·칸의 글자 배열로. 타입 변환 전 단계. */
export function parseRows(text: string, delimiter: string): string[][] {
  const out: string[][] = [];
  let row: string[] = [], field = '', q = false, i = 0;
  if (text.charCodeAt(0) === 0xfeff) i = 1;          // 엑셀이 붙이는 BOM
  const push = () => { row.push(field); field = ''; };
  const endRow = () => { push(); out.push(row); row = []; };
  while (i < text.length) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 2; continue; }   // "" 는 따옴표 하나
        q = false; i++; continue;
      }
      field += c; i++; continue;
    }
    if (c === '"' && field === '') { q = true; i++; continue; }
    if (c === delimiter) { push(); i++; continue; }
    if (c === '\r') { if (text[i + 1] === '\n') i++; endRow(); i++; continue; }
    if (c === '\n') { endRow(); i++; continue; }
    field += c; i++;
  }
  if (field !== '' || row.length) endRow();
  return out;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?)?$/;

/** 글자 하나를 값으로. 엑셀이 셀에 넣을 법한 것만 알아본다. */
export function coerce(s: string): unknown {
  const t = s.trim();
  if (t === '') return null;
  if (/^(true|false)$/i.test(t)) return /^true$/i.test(t);
  // `1,234.5` · `-1 234` · `12%` · `₩1,500`
  if (/^-?[\d,\s]*\.?\d+%$/.test(t)) return Number(t.slice(0, -1).replace(/[,\s]/g, '')) / 100;
  if (/^-?[\d,\s]*\.?\d+(?:[eE][+-]?\d+)?$/.test(t)) {
    const n = Number(t.replace(/[,\s]/g, ''));
    // ⚠️ `007` 처럼 0 으로 시작하는 것은 숫자로 바꾸면 안 된다 — 사번·우편번호가 뭉개진다
    if (Number.isFinite(n) && !/^-?0\d/.test(t.replace(/[,\s]/g, ''))) return n;
  }
  if (ISO_DATE.test(t)) return t;                    // 날짜는 글자 그대로 둔다(열 type 이 정한다)
  return s;
}

export function parseCsv(text: string, o: ParseOptions = {}): ParsedCsv {
  const delimiter = o.delimiter ?? sniffDelimiter(text);
  let grid = parseRows(text, delimiter);
  if (o.skipEmpty !== false) grid = grid.filter((r) => r.some((c) => c !== ''));
  if (!grid.length) return { headers: [], rows: [], delimiter };

  const typed = o.typed !== false;
  const val = (s: string) => (typed ? coerce(s) : s);
  if (o.header === false) {
    const width = Math.max(...grid.map((r) => r.length));
    const headers = Array.from({ length: width }, (_, i) => `col${i + 1}`);
    return { headers, rows: grid.map((r) => Object.fromEntries(headers.map((h, i) => [h, val(r[i] ?? '')]))), delimiter };
  }
  const headers = dedupe(grid[0].map((h, i) => h.trim() || `col${i + 1}`));
  const rows = grid.slice(1).map((r) => Object.fromEntries(headers.map((h, i) => [h, val(r[i] ?? '')])));
  return { headers, rows, delimiter };
}

/** 같은 이름이 두 번 오면 뒤에 번호를 붙인다 — 아니면 앞 열이 조용히 덮인다. */
function dedupe(names: string[]): string[] {
  const seen = new Map<string, number>();
  return names.map((n) => {
    const k = seen.get(n) ?? 0;
    seen.set(n, k + 1);
    return k ? `${n}_${k + 1}` : n;
  });
}

/** 값들을 보고 열 타입을 정한다 — 가져온 표가 바로 정렬·거르기까지 되게. */
export function guessType(values: unknown[]): 'text' | 'number' | 'boolean' | 'date' {
  const seen = values.filter((v) => v !== null && v !== '');
  if (!seen.length) return 'text';
  if (seen.every((v) => typeof v === 'number')) return 'number';
  if (seen.every((v) => typeof v === 'boolean')) return 'boolean';
  if (seen.every((v) => typeof v === 'string' && ISO_DATE.test(v))) return 'date';
  return 'text';
}
