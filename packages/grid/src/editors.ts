import type { CellEditor, CellEditorArgs, CellEditorHandle } from '@ggrid/core';
import { h } from './dom';

/**
 * 기본 편집기. 열의 `editor` 이름으로 고른다. 없으면 type 에 따라 자동:
 *   number → 'number', boolean → 'checkbox', date → 'date', 그 외 → 'text'.
 * 플러그인이 `registerEditor()` 로 같은 이름을 덮어쓸 수 있다.
 */

function inputEditor(type: string, toValue: (s: string) => unknown, toText: (v: unknown) => string): CellEditor {
  return ({ value, el, commit, cancel, params }: CellEditorArgs): CellEditorHandle => {
    const input = h('input', 'gg-editor-input', { type });
    input.value = toText(value);
    if (params?.placeholder) input.placeholder = String(params.placeholder);
    if (params?.max != null) input.max = String(params.max);
    if (params?.min != null) input.min = String(params.min);
    if (params?.step != null) input.step = String(params.step);
    el.appendChild(input);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); commit(toValue(input.value)); }
      else if (e.key === 'Escape') { e.preventDefault(); cancel(); }
      else if (e.key === 'Tab') { e.preventDefault(); commit(toValue(input.value)); }
      e.stopPropagation();
    });
    input.addEventListener('blur', () => commit(toValue(input.value)));
    return {
      getValue: () => toValue(input.value),
      focus: () => { input.focus(); if (type === 'text') input.select(); },
    };
  };
}

export const textEditor = inputEditor('text', (s) => s, (v) => (v == null ? '' : String(v)));

export const numberEditor = inputEditor(
  'number',
  (s) => { if (s.trim() === '') return null; const n = Number(s); return Number.isFinite(n) ? n : s; },
  (v) => (v == null ? '' : String(v)),
);

export const dateEditor = inputEditor(
  'date',
  (s) => (s ? s : null),
  (v) => {
    if (!v) return '';
    const d = v instanceof Date ? v : new Date(v as any);
    if (isNaN(d.getTime())) return '';
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  },
);

/** 드롭다운. `editorParams.options` 는 `['a','b']` 또는 `[{value,label}]`. */
export const selectEditor: CellEditor = ({ value, el, commit, cancel, params }) => {
  const sel = h('select', 'gg-editor-select');
  const opts = (params?.options as any[]) ?? [];
  for (const o of opts) {
    const opt = h('option');
    const v = typeof o === 'object' && o !== null ? o.value : o;
    opt.value = String(v);
    opt.textContent = typeof o === 'object' && o !== null ? (o.label ?? String(v)) : String(o);
    if (String(v) === String(value)) opt.selected = true;
    sel.appendChild(opt);
  }
  el.appendChild(sel);
  const raw = () => {
    const o = opts.find((x: any) => String(typeof x === 'object' && x !== null ? x.value : x) === sel.value);
    return typeof o === 'object' && o !== null ? o.value : o;
  };
  sel.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); commit(raw()); }
    else if (e.key === 'Escape') { e.preventDefault(); cancel(); }
    e.stopPropagation();
  });
  sel.addEventListener('change', () => commit(raw()));
  sel.addEventListener('blur', () => commit(raw()));
  return { getValue: raw, focus: () => sel.focus() };
};

/** 체크박스는 편집기를 띄우지 않고 **바로 뒤집는다**. 그게 사람이 기대하는 동작이다. */
export const checkboxEditor: CellEditor = ({ value, commit }) => {
  commit(!value);
  return { getValue: () => !value };
};

/** 여러 줄 글. Shift+Enter 로 줄바꿈, Enter 로 확정. */
export const textareaEditor: CellEditor = ({ value, el, commit, cancel }) => {
  const ta = h('textarea', 'gg-editor-textarea');
  ta.value = value == null ? '' : String(value);
  el.appendChild(ta);
  ta.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); commit(ta.value); }
    else if (e.key === 'Escape') { e.preventDefault(); cancel(); }
    e.stopPropagation();
  });
  ta.addEventListener('blur', () => commit(ta.value));
  return { getValue: () => ta.value, focus: () => ta.focus() };
};

export const BUILTIN_EDITORS: Record<string, CellEditor> = {
  text: textEditor, number: numberEditor, date: dateEditor,
  select: selectEditor, checkbox: checkboxEditor, textarea: textareaEditor,
};

export function defaultEditorFor(type: string): string {
  return type === 'number' ? 'number' : type === 'boolean' ? 'checkbox' : type === 'date' ? 'date' : 'text';
}
