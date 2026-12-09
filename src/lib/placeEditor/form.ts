// Field tiles and their values: errors, the amber "From website" flag, number fields. (/admin/places/edit, see state.ts)
import { el } from '../admin';
import { fieldTile } from '../adminUi';
import { parseNumberText, fieldOf, type Kind, type Val, type Field } from '../places';
import { S, view, cur, byKey } from './state';

// A field tile inside a [data-key] wrapper (errors and the amber flag find it).
export function tile(key: string, label: string, control: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement, hint?: string) {
  const flagged = S.fromWeb.has(key);
  const t = fieldTile({ label: flagged ? `${label} · From website` : label, control, flagged });
  t.querySelector('.a-field-label')?.setAttribute('data-label', label);
  if (S.errors[key]) t.classList.add('invalid');
  return el('div', { class: 'a-field-wrap', 'data-key': key },
    t,
    el('p', { class: 'a-field-error', role: 'alert', hidden: !S.errors[key], textContent: S.errors[key] ?? '' }),
    hint && el('p', { class: 'a-hint', textContent: hint }));
}

export function unflag(key: string) {
  if (!S.fromWeb.delete(key)) return;
  const wrap = byKey(key);
  if (!wrap) return;
  wrap.classList.remove('flagged');
  wrap.querySelectorAll('.flagged').forEach((n) => n.classList.remove('flagged'));
  wrap.querySelectorAll<HTMLElement>('[data-label]').forEach((n) => { n.textContent = n.dataset.label ?? ''; });
}

export function clearError(key: string) {
  if (!S.errors[key]) return;
  delete S.errors[key];
  const wrap = byKey(key);
  wrap?.querySelector('.a-field.invalid')?.classList.remove('invalid');
  const p = wrap?.querySelector<HTMLElement>('.a-field-error');
  if (p) { p.hidden = true; p.textContent = ''; }
}

export function setVal(key: string, v: Val) {
  cur().values[key] = v;
  unflag(key);
  clearError(key);
  view.touch();
}

// Sets a value and the input showing it (the address fills country / location / currency).
export function setField(key: string, v: string) {
  cur().values[key] = v;
  const input = byKey(key)?.querySelector<HTMLInputElement | HTMLSelectElement>('input, select');
  if (input) input.value = v;
  clearError(key);
}

// ---------- Fields ----------

// A number field holds the number, or the typed text while it is not one
// ("4000 m"): validate() flags that text, so it never saves as empty.
export const NOT_A_NUMBER = 'Numbers only, e.g. 4000';
export function numberValue(f: Field, raw: string): Val {
  const n = parseNumberText(raw);
  if (n === undefined) return raw;
  if (n === null) return null;
  return f.decimal ? Math.round(n * 100) / 100 : Math.round(n);
}
export const isNumberField = (kind: Kind, key: string) => fieldOf(kind, key)?.type === 'number';

// One field's error on its tile, without the save toast (number fields on blur).
export function showFieldError(key: string, text: string) {
  S.errors[key] = text;
  const wrap = byKey(key);
  wrap?.querySelector('.a-field')?.classList.add('invalid');
  const p = wrap?.querySelector<HTMLElement>('.a-field-error');
  if (p) { p.hidden = false; p.textContent = text; }
}
