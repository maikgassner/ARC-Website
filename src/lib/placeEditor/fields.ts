// One field of the place form by its type (FIELDS in lib/places.ts). (/admin/places/edit, see state.ts)
import { el } from '../admin';
import { chip } from '../adminUi';
import { richTextEditor } from '../richText';
import { parseNumberText, fieldOf, textOf, list, type Field } from '../places';
import { S, view, cur } from './state';
import { NOT_A_NUMBER, numberValue, setVal, showFieldError, tile } from './form';
import { hoursField } from './hours';
import { addressField } from './address';

export function textField(f: Field) {
  const { values, original } = cur();
  const isNum = f.type === 'number';
  const input = el('input', {
    type: 'text', value: textOf(values[f.key]), placeholder: f.placeholder ?? '',
    inputMode: isNum ? (f.decimal ? 'decimal' : 'numeric') : undefined,
  });
  input.addEventListener('input', () => {
    setVal(f.key, isNum ? numberValue(f, input.value) : input.value);
    if (f.key === 'name' && !original) view.paintHead();
  });
  if (isNum) input.addEventListener('blur', () => { if (parseNumberText(input.value) === undefined) showFieldError(f.key, NOT_A_NUMBER); });
  const renaming = f.key === 'name' && original !== null;
  return tile(f.key, f.label, input, renaming ? 'Renaming keeps photos, reviews, favourites and home DZs.' : f.hint);
}

export function selectField(f: Field) {
  const v = textOf(cur().values[f.key]);
  const options = f.options ?? [];
  // A stored value outside the list still shows (and stays selected).
  const opts = v && !options.some(([val]) => val === v) ? [...options, [v, v] as [string, string]] : options;
  const select = el('select', { onchange: () => setVal(f.key, select.value || null) },
    ...opts.map(([val, label]) => el('option', { value: val, textContent: label, selected: v === val })));
  return tile(f.key, f.label, select, f.hint);
}

// Description: **bold**, [text](url) links and "- " bullets (lib/richText.ts).
// Text only: the preview builds nodes with el(), links through safeHref.
export function richField(f: Field) {
  const rt = richTextEditor(textOf(cur().values[f.key]), f.placeholder ?? '', (v) => setVal(f.key, v));
  return el('div', { class: 'pe-group' },
    rt.toolbar,
    tile(f.key, f.label, rt.textarea, f.hint),
    rt.label,
    rt.preview);
}

// chipsText = stored as one comma-separated text (aircraft), chips = text[].
export function chipsField(f: Field) {
  const read = (): string[] => {
    const v = cur().values[f.key];
    if (Array.isArray(v)) return list(v);
    const s = textOf(v);
    return s.trim() ? s.split(/\s*[,;\n]\s*/).filter(Boolean) : [];
  };
  const write = (items: string[]) => setVal(f.key, f.type === 'chipsText' ? (items.join(', ') || null) : items);
  const input = el('input', { type: 'text', placeholder: f.placeholder ?? 'Type and press Enter', 'aria-label': `Add to ${f.label.toLowerCase()}` });
  const adder = el('label', { class: 'a-field pe-chip-add' }, input);
  const row = el('div', { class: 'a-chips' });
  const paint = () => {
    const items = read();
    row.replaceChildren(
      ...items.map((item, i) => chip({ label: item, kind: 'selected', onRemove: () => { write(read().filter((_, j) => j !== i)); paint(); } })),
      ...(f.suggest ?? []).filter((s) => !items.includes(s)).map((s) => chip({ label: s, kind: 'suggest', onClick: () => { write([...read(), s]); paint(); } })),
      adder);
  };
  const commit = () => {
    const parts = input.value.split(',').map((s) => s.trim()).filter(Boolean);
    if (!parts.length) return;
    const items = read();
    write([...items, ...parts.filter((p) => !items.includes(p))]);
    input.value = '';
    paint();
    input.focus();
  };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } });
  input.addEventListener('blur', () => { if (input.value.trim()) commit(); });
  paint();
  const flagged = S.fromWeb.has(f.key);
  const label = el('span', { class: 'a-tl pe-tl', textContent: flagged ? `${f.label} · From website` : f.label, 'data-label': f.label });
  return el('div', { class: `pe-chipfield${flagged ? ' flagged' : ''}`, 'data-key': f.key },
    label, row,
    el('p', { class: 'a-field-error', role: 'alert', hidden: !S.errors[f.key], textContent: S.errors[f.key] ?? '' }),
    el('p', { class: 'a-hint', textContent: f.hint ?? (f.suggest ? 'Tap a suggestion, or type one and press Enter.' : 'Type one and press Enter.') }));
}

export function field(key: string): HTMLElement | null {
  const f = fieldOf(cur().kind, key);
  if (!f) return null;
  switch (f.type) {
    case 'text': case 'number': return textField(f);
    case 'select': return selectField(f);
    case 'textarea': return richField(f);
    case 'chips': case 'chipsText': return chipsField(f);
    case 'address': return addressField(f);
    case 'hours': return hoursField();
  }
}
export const fields = (...keys: string[]) => keys.map(field).filter((n): n is HTMLElement => !!n);
