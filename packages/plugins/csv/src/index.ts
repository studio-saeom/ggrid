import type { GridPlugin, GridApiLike, ResolvedColumn, ColumnDef } from '@ggrid/core';
import { parseCsv, guessType, type ParseOptions, type ParsedCsv } from './parse';

export * from './parse';

export interface ImportOptions extends ParseOptions {
  /**
   * 가져온 줄을 어떻게 할지. 기본 `'replace'`.
   *   · `replace` 표를 통째로 갈아 끼운다(열도 파일에 맞춰 다시 만든다)
   *   · `append`  지금 표 뒤에 붙인다(열은 그대로)
   */
  mode?: 'replace' | 'append';
  /** 열을 파일 머리글로 다시 만들지(기본: mode 가 replace 면 true). */
  rebuildColumns?: boolean;
  /** 줄마다 id 를 만든다. 없으면 1부터 센다. */
  makeId?: (row: Record<string, unknown>, index: number) => unknown;
}

/**
 * 읽은 표를 그리드에 앉힌다.
 *
 * 열을 다시 만들 때 **타입까지 맞힌다** — 안 그러면 숫자 열이 글자로 들어와
 * 정렬이 1, 10, 2 로 나오고 합계도 안 잡힌다(가져오기에서 제일 자주 겪는 실망).
 */
export function applyCsv<T>(api: GridApiLike<T>, parsed: ParsedCsv, o: ImportOptions = {}): number {
  const mode = o.mode ?? 'replace';
  const rebuild = o.rebuildColumns ?? mode === 'replace';
  const rows = parsed.rows.map((r, i) => ({ ...r, id: o.makeId ? o.makeId(r, i) : i + 1 }));
  if (rebuild && parsed.headers.length) {
    const defs: ColumnDef[] = parsed.headers.map((h) => ({
      field: h, header: h,
      type: guessType(parsed.rows.map((r) => r[h])),
      sortable: true, filterable: true, editable: true,
      flex: 1, minWidth: 110,
    }));
    api.setColumns(defs);
  }
  api.setRows(mode === 'append' ? [...api.sourceRows, ...(rows as unknown as T[])] : (rows as unknown as T[]));
  return rows.length;
}

/** 글자나 파일에서 바로 가져온다. */
export async function importCsv<T>(api: GridApiLike<T>, src: string | File | Blob, o: ImportOptions = {}): Promise<number> {
  const text = typeof src === 'string' ? src : await readText(src);
  return applyCsv(api, parseCsv(text, o), o);
}

/**
 * ⚠️ 한국에서 받는 csv 는 UTF-8 이 아닌 경우가 흔하다(엑셀이 CP949 로 저장한다).
 *    UTF-8 로 읽어 깨진 글자(U+FFFD)가 나오면 EUC-KR 로 한 번 더 읽어 본다.
 */
async function readText(file: File | Blob): Promise<string> {
  const buf = await file.arrayBuffer();
  const utf8 = new TextDecoder('utf-8').decode(buf);
  if (!utf8.includes('�')) return utf8;
  try { return new TextDecoder('euc-kr').decode(buf); } catch { return utf8; }
}

export interface CsvOptions {
  /** 파일 이름(확장자 없이). 기본 'export'. */
  filename?: string;
  /** 구분자. 기본 ','. 엑셀 한국어판은 ';' 를 더 잘 받는 경우가 있다. */
  delimiter?: string;
  /** 보이는 열만(기본 true). */
  visibleOnly?: boolean;
  /** 선택한 행만. */
  selectedOnly?: boolean;
  /** 화면에 보이는 글자(포맷 적용)로 내보낼지(기본 true). false 면 원래 값. */
  formatted?: boolean;
  /** 엑셀이 한글을 깨뜨리지 않게 BOM 을 붙인다(기본 true). */
  bom?: boolean;
  /** 특정 열만. */
  columnIds?: string[];
  /** 파일을 그리드에 떨어뜨려 가져오기(기본 켬). */
  drop?: boolean;
}

/** 파일 고르기 창. 취소하면 null. */
export function pickFile(accept: string): Promise<File | null> {
  return new Promise((ok) => {
    const i = document.createElement('input');
    i.type = 'file';
    i.accept = accept;
    i.style.display = 'none';
    // ⚠️ 취소를 눌렀는지 알 길이 없던 시절이 길었다 — 요즘 브라우저는 `cancel` 을 준다.
    i.addEventListener('change', () => { ok(i.files?.[0] ?? null); i.remove(); });
    i.addEventListener('cancel', () => { ok(null); i.remove(); });
    document.body.appendChild(i);
    i.click();
  });
}

/** 표를 CSV 글자로 만든다. 파일 저장 없이 글자만 원하면 이걸 쓴다. */
export function toCsv<T>(api: GridApiLike<T>, o: CsvOptions = {}): string {
  const d = o.delimiter ?? ',';
  const cols = (o.visibleOnly === false ? api.columns : api.visibleColumns)
    .filter((c: ResolvedColumn<T>) => !o.columnIds || o.columnIds.includes(c.id));
  const esc = (s: string) => (/[",\n\r\t;]/.test(s) || s.includes(d) ? `"${s.replace(/"/g, '""')}"` : s);
  const lines = [cols.map((c) => esc(c.header)).join(d)];
  const rows = api.view.filter((r) => r.kind === 'data' && (!o.selectedOnly || api.selection.rows.has(r.id)));
  for (const r of rows) {
    lines.push(cols.map((c) => {
      const v = api.getValue(r.data, c, r.index);
      return esc(o.formatted === false ? (v == null ? '' : String(v)) : api.format(v, c, r.data, r.index));
    }).join(d));
  }
  return lines.join('\r\n');
}

/** 브라우저에서 파일로 내려받는다. */
export function downloadCsv<T>(api: GridApiLike<T>, o: CsvOptions = {}): void {
  const text = toCsv(api, o);
  const blob = new Blob([(o.bom === false ? '' : '﻿') + text], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${o.filename ?? 'export'}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/**
 * 플러그인으로 쓰면 열 메뉴에 'CSV 내보내기' 가 붙고 `api.exportCsv()` 가 생긴다.
 */
export function csvPlugin<T = any>(defaults: CsvOptions = {}): GridPlugin<T> {
  return {
    name: 'csv',
    version: '0.1.0',
    setup(ctx) {
      const api = ctx.api;
      api.exportCsv = (o: CsvOptions = {}) => downloadCsv(api, { ...defaults, ...o });
      api.toCsv = (o: CsvOptions = {}) => toCsv(api, { ...defaults, ...o });
      ctx.addColumnMenuItem({
        id: 'csv', order: 900, separatorBefore: true, icon: '⇩',
        label: () => api.locale.exportCsv,
        action: () => downloadCsv(api, defaults),
      });
      ctx.addContextMenuItem({ id: 'csv', order: 900, separatorBefore: true, icon: '⇩', label: () => api.locale.exportCsv, action: () => downloadCsv(api, defaults) });
      ctx.addContextMenuItem({ id: 'csv-sel', order: 901, label: api.locale.csvSelected, hidden: () => !api.selection.rows.size, action: () => downloadCsv(api, { ...defaults, selectedOnly: true }) });

      /* ── 가져오기 ─────────────────────────────────────────────── */
      api.importCsv = (src: string | File | Blob, o: ImportOptions = {}) => importCsv(api, src, o);
      api.pickCsvFile = (o: ImportOptions = {}) => pickFile('.csv,.tsv,.txt,text/csv').then((f) => (f ? importCsv(api, f, o) : 0));
      ctx.addContextMenuItem({ id: 'csv-in', order: 899, icon: '⇧', label: 'CSV 가져오기', action: () => api.pickCsvFile() });

      // 파일을 그리드 위에 떨어뜨리면 바로 가져온다 — 사람들이 제일 먼저 해 보는 동작이다
      const root = api.store.get('rootEl') as HTMLElement | undefined;
      const offs: (() => void)[] = [];
      if (root && typeof document !== 'undefined' && defaults.drop !== false) {
        const over = (e: DragEvent) => {
          if (!e.dataTransfer?.types.includes('Files')) return;
          e.preventDefault();
          root.classList.add('gg-dropping');
        };
        const leave = () => root.classList.remove('gg-dropping');
        const drop = (e: DragEvent) => {
          root.classList.remove('gg-dropping');
          const f = e.dataTransfer?.files?.[0];
          if (!f || !/\.(csv|tsv|txt)$/i.test(f.name)) return;   // xlsx 는 엑셀 플러그인이 받는다
          e.preventDefault(); e.stopPropagation();
          importCsv(api, f, defaults).then((n) => api.emit('csvImported' as any, { rows: n } as any));
        };
        root.addEventListener('dragover', over);
        root.addEventListener('dragleave', leave);
        root.addEventListener('drop', drop);
        offs.push(() => { root.removeEventListener('dragover', over); root.removeEventListener('dragleave', leave); root.removeEventListener('drop', drop); });
      }
      return () => {
        for (const f of offs) f();
        delete api.exportCsv; delete api.toCsv; delete api.importCsv; delete api.pickCsvFile;
      };
    },
  };
}

export default csvPlugin;
