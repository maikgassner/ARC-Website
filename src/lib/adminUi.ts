// Admin UI builders: the design system pieces for content that renders in
// the browser. Styles live in styles/admin-ui.css, tokens in
// styles/admin-tokens.css, the rules in docs/admin-ui.md.
//
// Security: every builder takes text as plain strings (set via el() as text,
// never parsed as HTML) or ready DOM nodes. Links go through el()'s href,
// which only lets web, mail, blob and in-site links through (safeHref).
import { el, add, svgIcon, safeHref, initials, avatarTone, type Child } from './admin';

const ICON = {
  back: 'm15 18-6-6 6-6',
  chevron: 'm9 18 6-6-6-6',
  down: 'm6 9 6 6 6-6',
  plus: 'M12 5v14M5 12h14',
  close: 'M18 6 6 18M6 6l12 12',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-3.5-3.5',
  warning: 'M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
};

// 1'284, 4'000, 12'500.5 (Swiss style, as in the app and the template).
export function formatNumber(n: number, digits = 0): string {
  return n.toLocaleString('en-US', { maximumFractionDigits: digits }).replace(/,/g, "'");
}

// ---------- Page header ----------

export function pageHeader(o: { title: string; sub?: string; back?: { href: string; label: string }; lead?: Node; actions?: Node[] }) {
  return el('header', { class: 'a-head' },
    o.back && el('a', { class: 'a-back', href: o.back.href }, svgIcon(ICON.back, 18, 2), o.back.label),
    el('div', { class: 'a-head-row' },
      el('div', { class: 'a-head-text' + (o.lead ? ' with-lead' : '') },
        o.lead,
        el('div', {},
          el('h1', { class: 'a-title', textContent: o.title }),
          o.sub && el('p', { class: 'a-sub', textContent: o.sub }))),
      o.actions?.length ? el('div', { class: 'a-head-actions' }, ...o.actions) : null));
}

// ---------- Card ----------

export function card(o: { title?: string; sub?: string; aside?: Node; flush?: boolean }, ...children: Child[]) {
  const head = (o.title || o.aside) && el('div', { class: 'a-card-head' },
    el('div', {},
      o.title && el('h2', { class: 'a-card-title', textContent: o.title }),
      o.sub && el('p', { class: 'a-card-sub', textContent: o.sub })),
    o.aside);
  return el('section', { class: 'a-card' + (o.flush ? ' flush' : '') }, head, ...children);
}

// ---------- Stat / filter tiles ----------

// A number with a label. With onSelect it's a filter: a button, coral ring when active.
export function statTile(o: { label: string; value: number | string; note?: string; active?: boolean; onSelect?: () => void }) {
  const kids = [
    el('span', { class: 'a-tl', textContent: o.label }),
    el('span', { class: 'a-tile-num', textContent: typeof o.value === 'number' ? formatNumber(o.value) : o.value }),
    o.note && el('span', { class: 'a-tile-note', textContent: o.note }),
  ];
  if (!o.onSelect) return el('div', { class: 'a-tile' }, ...kids);
  return el('button', { type: 'button', class: 'a-tile' + (o.active ? ' active' : ''), 'aria-pressed': String(!!o.active), onclick: o.onSelect }, ...kids);
}

export const tileRow = (...tiles: Child[]) => el('div', { class: 'a-tiles' }, ...tiles);

// ---------- Filter row: segments, pill selects, search, chips ----------

export function segmented<T extends string>(o: { label: string; options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const group = el('div', { class: 'a-seg', role: 'radiogroup', 'aria-label': o.label });
  const paint = (v: T) => Array.from(group.children).forEach((b) => b.setAttribute('aria-checked', String((b as HTMLElement).dataset.value === v)));
  o.options.forEach((opt) => add(group, el('button', {
    type: 'button', role: 'radio', 'data-value': opt.value, textContent: opt.label,
    onclick: () => { paint(opt.value); o.onChange(opt.value); },
  })));
  paint(o.value);
  return group;
}

// "Country: All ▾": a native select dressed as a pill.
export function pillSelect<T extends string>(o: { label: string; options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const select = el('select', { 'aria-label': o.label, onchange: () => o.onChange(select.value as T) },
    ...o.options.map((opt) => el('option', { value: opt.value, textContent: opt.label, selected: opt.value === o.value })));
  return el('label', { class: 'a-pill' }, el('span', { textContent: `${o.label}:` }), select, svgIcon(ICON.down, 14, 2.2));
}

export function searchField(o: { label: string; placeholder: string; value?: string; onInput: (v: string) => void }) {
  const input = el('input', { type: 'search', placeholder: o.placeholder, 'aria-label': o.label, value: o.value ?? '', oninput: () => o.onInput(input.value) });
  return el('label', { class: 'a-search' }, svgIcon(ICON.search, 16, 1.8), input);
}

export const filterRow = (...kids: Child[]) => el('div', { class: 'a-filters' }, ...kids);

// rest: grey, tap to pick. selected: coral fill with remove x. suggest: coral tint "+ label".
export function chip(o: { label: string; kind?: 'rest' | 'selected' | 'suggest'; onClick?: () => void; onRemove?: () => void }) {
  const kind = o.kind ?? 'rest';
  if (kind === 'selected') {
    return el('span', { class: 'a-chip selected' }, o.label,
      o.onRemove && el('button', { type: 'button', class: 'a-chip-x', 'aria-label': `Remove ${o.label}`, onclick: o.onRemove }, svgIcon(ICON.close, 14, 2.4)));
  }
  return el('button', { type: 'button', class: `a-chip ${kind}`, onclick: o.onClick }, kind === 'suggest' ? `+ ${o.label}` : o.label);
}

export const chips = (...kids: Child[]) => el('div', { class: 'a-chips' }, ...kids);

// ---------- Buttons ----------

// primary: one per view, the main action. secondary: grey fill. ghost: text
// only. danger: coral text for delete / decline (always asks first).
export function button(o: { label: string; kind?: 'primary' | 'secondary' | 'ghost' | 'danger'; plus?: boolean; href?: string; onClick?: (e: MouseEvent) => void; disabled?: boolean; type?: 'button' | 'submit' }) {
  const cls = `a-btn ${o.kind ?? 'primary'}`;
  const kids = [o.plus && svgIcon(ICON.plus, 16, 2.4), o.label];
  if (o.href) return el('a', { class: cls, href: o.href, onclick: o.onClick }, ...kids);
  return el('button', { type: o.type ?? 'button', class: cls, disabled: !!o.disabled, onclick: o.onClick }, ...kids);
}

// Link to another site: only http(s), new tab, no opener, no referrer.
// Anything else (javascript:, data:, a bare word) shows as plain text.
export function externalLink(label: string, url: string) {
  const href = safeHref(url);
  if (!/^https?:\/\//i.test(href)) return el('span', { textContent: label });
  return el('a', { class: 'a-link', href, target: '_blank', rel: 'noopener noreferrer', textContent: label });
}

// ---------- Badge, progress, avatar ----------

// Neutral label pill ("Dropzone", "Tunnel", "By Arc"). Not a status colour.
export const badge = (text: string, tone: 'neutral' | 'coral' | 'slate' = 'neutral') =>
  el('span', { class: `a-badge ${tone}`, textContent: text });

export function progressBar(o: { value: number; max: number; label?: string; showCount?: boolean }) {
  const pct = o.max > 0 ? Math.max(0, Math.min(100, (o.value / o.max) * 100)) : 0;
  const fill = el('span', { class: 'a-progress-fill' });
  fill.style.width = `${pct}%`;
  return el('div', { class: 'a-progress' },
    el('span', { class: 'a-progress-track', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(o.max), 'aria-valuenow': String(o.value), 'aria-label': o.label ?? 'Progress' }, fill),
    o.showCount !== false && el('span', { class: 'a-progress-count', textContent: `${o.value}/${o.max}` }));
}

// Initials on --avatar1..8, picked from the id so a person keeps one colour.
export function avatar(o: { id: string; name: string; size?: number }) {
  const node = el('span', { class: 'a-avatar', 'aria-hidden': 'true', textContent: initials(o.name) });
  const size = o.size ?? 36;
  node.style.width = node.style.height = `${size}px`;
  node.style.fontSize = `${Math.round(size / 3)}px`;
  node.style.background = `var(--avatar${avatarTone(o.id)})`;
  return node;
}

// ---------- Field tile ----------

// Uppercase label above a value. Pass an input / textarea / select as
// `control`, or a plain `value` for read-only. flagged: amber, "check this"
// (e.g. filled from a website). error: coral line under the tile.
export function fieldTile(o: { label: string; control?: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement; value?: string; flagged?: boolean; hint?: string; error?: string }) {
  const cls = 'a-field' + (o.flagged ? ' flagged' : '') + (o.error ? ' invalid' : '');
  const tile = o.control
    ? el('label', { class: cls }, el('span', { class: 'a-field-label', textContent: o.label }), o.control)
    : el('div', { class: cls }, el('span', { class: 'a-field-label', textContent: o.label }), el('span', { class: 'a-field-value', textContent: o.value ?? '' }));
  if (!o.hint && !o.error) return tile;
  return el('div', { class: 'a-field-wrap' }, tile,
    o.error ? el('p', { class: 'a-field-error', role: 'alert', textContent: o.error }) : el('p', { class: 'a-hint', textContent: o.hint ?? '' }));
}

export const fieldGrid = (...kids: Child[]) => el('div', { class: 'a-grid2' }, ...kids);

// ---------- Data table ----------

export type Column = { label: string; width: string; align?: 'start' | 'end' };
export type Row = { cells: Child[]; href?: string; onClick?: () => void; label?: string };

// Rows are links (href) or buttons (onClick); either way they get a chevron.
// Column widths are CSS grid tracks, e.g. 'minmax(0,2.4fr)' or '110px'.
export function dataTable(o: { columns: Column[]; rows: Row[]; footer?: Node; empty?: Node }) {
  const clickable = o.rows.some((r) => r.href || r.onClick);
  const tracks = o.columns.map((c) => c.width).join(' ') + (clickable ? ' 24px' : '');
  const line = (node: HTMLElement) => { node.style.gridTemplateColumns = tracks; return node; };
  const cell = (c: Column | undefined, kid: Child) => el('div', { class: 'a-td' + (c?.align === 'end' ? ' end' : '') }, kid);

  const head = line(el('div', { class: 'a-tr a-th', role: 'row' },
    ...o.columns.map((c) => el('span', { class: 'a-tl' + (c.align === 'end' ? ' end' : ''), role: 'columnheader', textContent: c.label })),
    clickable && el('span', { 'aria-hidden': 'true' })));

  const rows = o.rows.map((r) => {
    const kids = [...r.cells.map((k, i) => cell(o.columns[i], k)), clickable && el('span', { class: 'a-chev' }, svgIcon(ICON.chevron, 16, 2))];
    if (r.href) return line(el('a', { class: 'a-tr', href: r.href, 'aria-label': r.label }, ...kids));
    if (r.onClick) {
      const onClick = r.onClick;
      return line(el('div', {
        class: 'a-tr', role: 'button', tabIndex: 0, 'aria-label': r.label, onclick: onClick,
        onkeydown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } },
      }, ...kids));
    }
    return line(el('div', { class: 'a-tr' }, ...kids));
  });

  return el('section', { class: 'a-card flush a-table' }, head, ...(rows.length ? rows : [o.empty]), o.footer && el('div', { class: 'a-table-foot' }, o.footer));
}

// ---------- Banner ----------

// Warning box above the content ("4 imported events to check").
export function banner(o: { title: string; text?: string; action?: { label: string; onClick: () => void } }) {
  return el('div', { class: 'a-banner', role: 'status' },
    svgIcon(ICON.warning, 20, 1.8),
    el('div', { class: 'a-banner-text' },
      el('strong', { textContent: o.title }),
      o.text && el('span', { textContent: o.text })),
    o.action && el('button', { type: 'button', class: 'a-banner-btn', textContent: o.action.label, onclick: o.action.onClick }));
}

// ---------- Save bar ----------

// Sticky footer of an edit page: danger action left, status + Cancel + Save right.
export function saveBar(o: { start?: Node; status?: Node; actions: Node[] }) {
  return el('div', { class: 'a-savebar' }, o.start, el('span', { class: 'a-savebar-gap' }), o.status, ...o.actions);
}

// ---------- Inbox (list + detail) ----------

export const inboxLayout = (list: Node, detail: Node) => el('div', { class: 'a-inbox' }, list, detail);

export const inboxList = (...items: Child[]) => el('section', { class: 'a-card flush a-inbox-list', role: 'list' }, ...items);

export function inboxItem(o: { lead: Node; title: string; meta?: string; sub?: string; active?: boolean; onClick: () => void }) {
  return el('button', { type: 'button', role: 'listitem', class: 'a-inbox-item' + (o.active ? ' active' : ''), 'aria-current': o.active ? 'true' : undefined, onclick: o.onClick },
    o.lead,
    el('span', { class: 'a-inbox-body' },
      el('span', { class: 'a-inbox-top' },
        el('span', { class: 'a-inbox-title', textContent: o.title }),
        o.meta && el('span', { class: 'a-inbox-meta', textContent: o.meta })),
      o.sub && el('span', { class: 'a-inbox-sub', textContent: o.sub })));
}

// ---------- States ----------

export function emptyState(o: { title: string; text?: string; action?: Node }) {
  return el('div', { class: 'a-state' },
    el('h2', { class: 'a-state-title', textContent: o.title }),
    o.text && el('p', { class: 'a-state-text', textContent: o.text }),
    o.action);
}

// Grey bones while a list loads. Announced once as "Loading".
export function loadingState(rows = 4) {
  return el('div', { class: 'a-card a-skeleton', 'aria-busy': 'true', role: 'status' },
    el('span', { class: 'sr-only', textContent: 'Loading' }),
    ...Array.from({ length: rows }, () => el('div', { class: 'a-bone-row' }, el('span', { class: 'a-bone short' }), el('span', { class: 'a-bone' }))));
}

// Something failed: say what, and offer "Try again". Never an empty list.
export function errorState(o: { message: string; onRetry: () => void }) {
  return el('div', { class: 'a-state error', role: 'alert' },
    el('h2', { class: 'a-state-title', textContent: 'Could not load this' }),
    el('p', { class: 'a-state-text', textContent: o.message }),
    button({ label: 'Try again', kind: 'secondary', onClick: o.onRetry }));
}
