import type { GridPlugin, RowId, CellValue } from '@ggrid/core';

export interface Change<T = any> {
  rowId: RowId;
  columnId: string;
  /** 고치기 전 값 — 되돌릴 때 이걸로 되돌린다. */
  before: CellValue;
  after: CellValue;
  row: T;
}

export interface EditStateOptions<T = any> {
  /** 저장 단추를 눌렀을 때. 실패하면 던지면 된다 — 표시가 그대로 남는다. */
  save?: (changes: Change<T>[], api: any) => void | Promise<void>;
  /** 아래 막대를 붙일지(기본 켬). 끄면 `api.pendingChanges()` 로 직접 만들면 된다. */
  bar?: boolean;
  /** 나갈 때 "저장 안 한 것이 있다" 고 막을지(기본 켬). */
  warnOnLeave?: boolean;
}

/**
 * **편집 상태** — 고친 칸에 표시가 남고, 한 번에 저장하거나 되돌린다.
 *
 * 그리드는 값을 바꾸면 그걸로 끝이다. 업무 화면에서는 그게 곤란하다 —
 * 무엇을 고쳤는지 눈에 안 보이고, 실수로 고친 것을 되돌릴 방법도 없고,
 * 저장이 실패해도 화면은 이미 새 값을 보여 준다.
 *
 * 그래서 **고치기 전 값**을 들고 있는다. 되돌리기는 그 값을 다시 넣는 것이고,
 * 저장이 실패하면 표시를 지우지 않는다 — 사람이 다시 누를 수 있어야 한다.
 * 원래 값으로 되돌려 놓으면 그 칸은 표시에서 **빠진다**(고친 게 없으니까).
 */
export function editStatePlugin<T = any>(o: EditStateOptions<T> = {}): GridPlugin<T> {
  return {
    name: 'edit-state',
    version: '0.1.0',
    setup(ctx) {
      const api = ctx.api;
      const L = api.locale;
      if (typeof document === 'undefined') return;
      const root = api.store.get('rootEl') as HTMLElement | undefined;
      const doc = root?.ownerDocument ?? document;
      injectCss(doc);

      /** `행id::열id` → 변경. 같은 칸을 여러 번 고쳐도 **처음 값**을 지킨다. */
      const changes = new Map<string, Change<T>>();
      const key = (r: RowId, c: string) => `${r}::${c}`;
      let saving = false;
      /** 되돌리는 중에는 우리가 만든 editCommit 을 다시 주워 담지 않는다. */
      let reverting = false;

      const off = ctx.on('editCommit', ({ cell, oldValue, newValue, row }) => {
        // 🔴 되돌리기도 setValue 를 쓰므로 editCommit 이 온다. 막지 않으면 **되돌린 것이
        //    다시 '고친 것' 으로 쌓여** 아무리 눌러도 표시가 안 사라진다(실측: 2개 → 2개).
        if (reverting) return;
        const vr = api.view[cell.rowIndex];
        if (!vr || vr.kind !== 'data') return;
        const k = key(vr.id, cell.columnId);
        const had = changes.get(k);
        const before = had ? had.before : oldValue;
        // 원래 값으로 돌아왔으면 고친 것이 아니다
        if (Object.is(before, newValue)) changes.delete(k);
        else changes.set(k, { rowId: vr.id, columnId: cell.columnId, before, after: newValue, row: row as T });
        paint();
      });

      /** 고친 칸에 표시를 붙인다. 줄 요소는 다시 쓰이므로 매번 전부 다시 칠한다. */
      const paint = () => {
        if (!root) return;
        for (const el of root.querySelectorAll('.gg-cell.gg-dirty')) el.classList.remove('gg-dirty');
        for (const ch of changes.values()) {
          const i = api.rowIndexOf(ch.rowId);
          if (i < 0) continue;
          const el = root.querySelector(`.gg-row[data-idx="${i}"] .gg-cell[data-col="${cssEscape(ch.columnId)}"]`);
          el?.classList.add('gg-dirty');
        }
        renderBar();
      };
      ctx.on('invalidate', () => queueMicrotask(paint));
      ctx.on('scroll', () => queueMicrotask(paint));

      /* ── 아래 막대 ── */
      let bar: HTMLElement | null = null;
      let label: HTMLElement | null = null;
      let saveBtn: HTMLButtonElement | null = null;
      let undoBtn: HTMLButtonElement | null = null;
      if (o.bar !== false && root) {
        bar = doc.createElement('div');
        bar.className = 'gg-editbar';
        bar.setAttribute('role', 'status');
        label = doc.createElement('span');
        label.className = 'gg-editbar-label';
        undoBtn = doc.createElement('button');
        undoBtn.type = 'button'; undoBtn.className = 'gg-editbar-btn'; undoBtn.textContent = L.revert;
        undoBtn.addEventListener('click', () => revertAll());
        saveBtn = doc.createElement('button');
        saveBtn.type = 'button'; saveBtn.className = 'gg-editbar-btn gg-pri'; saveBtn.textContent = L.save;
        saveBtn.addEventListener('click', () => save());
        bar.append(label, undoBtn, saveBtn);
        (root.querySelector('.gg-main') ?? root).appendChild(bar);
      }
      const renderBar = () => {
        if (!bar || !label) return;
        const n = changes.size;
        bar.classList.toggle('gg-on', n > 0);
        label.textContent = n ? L.edited.replace('{n}', String(n)) : '';
        if (saveBtn) saveBtn.disabled = saving || n === 0;
        if (undoBtn) undoBtn.disabled = saving || n === 0;
        if (saveBtn) saveBtn.textContent = saving ? L.saving : L.save;
      };

      const revertAll = () => {
        // 뒤에서부터 되돌린다 — 같은 칸을 여러 번 고쳤어도 처음 값 하나만 들고 있으니 순서는 상관없지만,
        // 되돌리는 동안 editCommit 이 또 오므로 목록을 먼저 비운다
        const list = [...changes.values()];
        changes.clear();
        reverting = true;
        try {
          for (const ch of list) {
            const i = api.rowIndexOf(ch.rowId);
            if (i >= 0) api.setValue(i, ch.columnId, ch.before, { record: false });
          }
        } finally { reverting = false; }
        paint();
        api.emit('editReverted' as any, { count: list.length } as any);
      };

      const save = async () => {
        if (saving || !changes.size) return;
        const list = [...changes.values()];
        saving = true; renderBar();
        try {
          await o.save?.(list, api);
          changes.clear();                       // 성공했을 때만 표시를 지운다
          api.emit('editSaved' as any, { changes: list } as any);
        } catch (e) {
          // 실패하면 표시를 그대로 둔다 — 사람이 다시 누를 수 있어야 한다
          api.emit('editSaveFailed' as any, { error: e, changes: list } as any);
          console.error('[ggrid] 저장 실패:', e);
        } finally {
          saving = false;
          paint();
        }
      };

      api.pendingChanges = () => [...changes.values()];
      api.hasPendingChanges = () => changes.size > 0;
      api.saveChanges = () => save();
      api.revertChanges = () => revertAll();

      // 저장 안 한 채로 창을 닫으려 하면 붙잡는다
      const beforeUnload = (e: BeforeUnloadEvent) => {
        if (!changes.size) return;
        e.preventDefault();
        e.returnValue = '';
      };
      if (o.warnOnLeave !== false) window.addEventListener('beforeunload', beforeUnload);

      renderBar();
      return () => {
        off();
        window.removeEventListener('beforeunload', beforeUnload);
        bar?.remove();
        delete api.pendingChanges; delete api.hasPendingChanges;
        delete api.saveChanges; delete api.revertChanges;
      };
    },
  };
}

const cssEscape = (s: string) => (typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(s) : s);

const CSS_ID = 'gg-editstate-css';
const CSS_TEXT = `
/* 고친 칸 — 모서리 세모 하나. 배경을 칠하면 조건부 서식과 싸운다 */
.gg-cell.gg-dirty { position: relative; }
.gg-cell.gg-dirty::after {
  content: ''; position: absolute; right: 0; top: 0; z-index: 3;
  border: 5px solid transparent; border-right-color: var(--gg-accent); border-top-color: var(--gg-accent);
}
.gg-editbar { flex: none; display: none; align-items: center; gap: 8px; height: 44px; padding: 0 12px;
  border-top: 1px solid var(--gg-border); background: var(--gg-surface); }
.gg-editbar.gg-on { display: flex; }
.gg-editbar-label { flex: 1; min-width: 0; font-size: 12.5px; color: var(--gg-fg); }
.gg-editbar-btn { height: 30px; padding: 0 12px; border: 1px solid var(--gg-border-strong); border-radius: 8px;
  background: var(--gg-bg); color: var(--gg-fg); font: inherit; font-size: 13px; cursor: pointer; }
.gg-editbar-btn:disabled { opacity: .45; cursor: default; }
.gg-editbar-btn.gg-pri { background: var(--gg-accent); border-color: var(--gg-accent); color: #fff; }
`;
function injectCss(doc: Document): void {
  if (doc.getElementById(CSS_ID)) return;
  const s = doc.createElement('style');
  s.id = CSS_ID; s.textContent = CSS_TEXT;
  doc.head.appendChild(s);
}

export default editStatePlugin;
