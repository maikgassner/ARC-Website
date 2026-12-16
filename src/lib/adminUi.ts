// Admin UI builders: the design system pieces for content that renders in
// the browser. Styles live in styles/admin-ui.css, tokens in
// styles/admin-tokens.css, the rules in docs/admin-ui.md.
//
// Security: every builder takes text as plain strings (set via el() as text,
// never parsed as HTML) or ready DOM nodes. Links go through el()'s href,
// which only lets web, mail, blob and in-site links through (safeHref).
import { el, add, svgIcon, safeHref, initials, avatarTone, errorText, type Child } from './admin';

const ICON = {
  back: 'm15 18-6-6 6-6',
  chevron: 'm9 18 6-6-6-6',
  down: 'm6 9 6 6 6-6',
  plus: 'M12 5v14M5 12h14',
  close: 'M18 6 6 18M6 6l12 12',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-3.5-3.5',
  warning: 'M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
  check: 'M20 6 9 17l-5-5',
  image: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM21 15l-5-5L5 21',
};

// 1'284, 4'000, 12'500.5 (Swiss style, as in the app and the template).
export function formatNumber(n: number, digits = 0): string {
  return n.toLocaleString('en-US', { maximumFractionDigits: digits }).replace(/,/g, "'");
}

// "48 %": a space before the sign, as everywhere in the admin.
export const formatPercent = (v: number, digits = 0) => `${formatNumber(v, digits)} %`;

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
    el('div', { class: 'a-card-head-text' },
      o.title && el('h2', { class: 'a-card-title', textContent: o.title }),
      o.sub && el('p', { class: 'a-card-sub', textContent: o.sub })),
    o.aside);
  return el('section', { class: 'a-card' + (o.flush ? ' flush' : '') }, head, ...children);
}

// ---------- Stat / filter tiles ----------

// A number with a label. With onSelect it's a filter: a button, coral ring when active.
// unit: small grey text after the number ("6.4 GB"). tone: coral (something
// to act on, e.g. unused files) or warn (amber, close to a limit). meter: a
// thin bar under the number (used against a limit). delta: change against an
// earlier period ("↑ +86"), always in text colour, with the note after it.
// info: how the number is counted, behind a small (i).
export type Delta = { text: string; dir: 'up' | 'down' | 'flat' };
export function statTile(o: { label: string; value: number | string; unit?: string; note?: string; active?: boolean; onSelect?: () => void; tone?: 'coral' | 'warn'; meter?: { value: number; max: number }; delta?: Delta; info?: string }) {
  const label = el('span', { class: 'a-tl', textContent: o.label });
  const kids = [
    o.info ? el('span', { class: 'a-tile-top' }, label, infoDot(o.info)) : label,
    el('span', { class: 'a-tile-num' }, typeof o.value === 'number' ? formatNumber(o.value) : o.value, o.unit && el('span', { class: 'a-tile-unit', textContent: ` ${o.unit}` })),
    o.meter && progressBar({ value: o.meter.value, max: o.meter.max, label: o.label, showCount: false, tone: o.tone === 'warn' ? 'warn' : undefined }),
    o.delta
      ? el('span', { class: 'a-tile-delta' },
        el('span', { 'aria-hidden': 'true', textContent: o.delta.dir === 'up' ? '↑' : o.delta.dir === 'down' ? '↓' : '' }),
        el('span', { textContent: o.delta.text }),
        o.note && el('span', { class: 'a-tile-note', textContent: o.note }))
      : o.note && el('span', { class: 'a-tile-note', textContent: o.note }),
  ];
  const cls = 'a-tile' + (o.tone ? ` ${o.tone}` : '');
  if (!o.onSelect) return el('div', { class: cls }, ...kids);
  return el('button', { type: 'button', class: cls + (o.active ? ' active' : ''), 'aria-pressed': String(!!o.active), onclick: o.onSelect }, ...kids);
}

// A small (i) that says how a number is counted. Native tooltip on hover,
// read out by screen readers, and shown as a toast-free title on tap.
// The text shows in a small bubble at once on hover, focus and tap (Maik
// 2026-12-16: the browser's own title tooltip came late and never on a
// click). One bubble for the page, wired once by event delegation, so dots
// added later (async tiles, drawers) work too. Esc or a click elsewhere closes it.
export function infoDot(text: string) {
  wireInfoTips();
  return el('span', { class: 'a-info', role: 'button', tabIndex: 0, 'data-tip': text, 'aria-label': `How this is counted: ${text}`, textContent: 'i' });
}

let tipWired = false;
function wireInfoTips() {
  if (tipWired || typeof document === 'undefined') return;
  tipWired = true;
  let bubble: HTMLDivElement | null = null;
  let owner: HTMLElement | null = null;
  let pinned = false;
  const hide = () => { bubble?.remove(); bubble = null; owner = null; pinned = false; };
  const show = (dot: HTMLElement) => {
    if (owner === dot && bubble) return;
    hide();
    owner = dot;
    bubble = document.createElement('div');
    bubble.className = 'a-tip';
    bubble.setAttribute('role', 'tooltip');
    bubble.textContent = dot.dataset.tip ?? '';
    document.body.appendChild(bubble);
    const r = dot.getBoundingClientRect();
    const w = bubble.offsetWidth, h = bubble.offsetHeight;
    const left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), window.innerWidth - w - 8);
    const below = r.bottom + 8 + h <= window.innerHeight;
    bubble.style.left = `${left}px`;
    bubble.style.top = `${below ? r.bottom + 8 : r.top - 8 - h}px`;
  };
  const dotOf = (t: EventTarget | null) => (t instanceof Element ? t.closest<HTMLElement>('.a-info[data-tip]') : null);
  document.addEventListener('mouseover', (e) => { const d = dotOf(e.target); if (d) show(d); });
  document.addEventListener('mouseout', (e) => { if (!pinned && dotOf(e.target) && !dotOf(e.relatedTarget)) hide(); });
  document.addEventListener('focusin', (e) => { const d = dotOf(e.target); if (d) show(d); });
  document.addEventListener('focusout', (e) => { if (dotOf(e.target)) hide(); });
  document.addEventListener('click', (e) => {
    const d = dotOf(e.target);
    if (d) { e.preventDefault(); e.stopPropagation(); show(d); pinned = true; return; }
    hide();
  }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
  window.addEventListener('scroll', hide, true);
  window.addEventListener('resize', hide);
}

// "n = 8 people" next to a card title. Below `min` it turns amber and says
// "small sample": read it as a hint, not a result.
// "1 people", "1 runs" read wrong: the units passed in are plurals.
const singular = (unit: string) => (unit === 'people' ? 'person' : unit.replace(/s$/, ''));
export const countOf = (n: number, unit: string) => `${formatNumber(n)} ${n === 1 ? singular(unit) : unit}`;

export function sampleBadge(n: number, unit: string, min = 20) {
  const low = n < min;
  return el('span', {
    class: 'a-sample' + (low ? ' low' : ''),
    title: low ? `Fewer than ${min}: read it as a hint, not a result.` : undefined,
    textContent: `n = ${formatNumber(n)} ${n === 1 ? singular(unit) : unit}${low ? ' · small sample' : ''}`,
  });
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

// Underlined tabs for views of one page (Analytics: Overview, Onboarding, …).
export function tabs<T extends string>(o: { label: string; options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const nav = el('div', { class: 'a-tabs', role: 'tablist', 'aria-label': o.label });
  const paint = (v: T) => Array.from(nav.children).forEach((b) => {
    const on = (b as HTMLElement).dataset.value === v;
    b.setAttribute('aria-selected', String(on));
    (b as HTMLElement).tabIndex = on ? 0 : -1;
  });
  o.options.forEach((opt, i) => add(nav, el('button', {
    type: 'button', role: 'tab', 'data-value': opt.value, textContent: opt.label,
    onclick: () => { paint(opt.value); o.onChange(opt.value); },
    onkeydown: (e: KeyboardEvent) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const next = o.options[(i + (e.key === 'ArrowRight' ? 1 : o.options.length - 1)) % o.options.length];
      paint(next.value); o.onChange(next.value);
      (nav.querySelector(`[data-value="${next.value}"]`) as HTMLElement | null)?.focus();
    },
  })));
  paint(o.value);
  return nav;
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

// On / off pill: grey at rest, coral when pressed. For filters that are a
// yes / no ("Hide club meetings", "Show skipped") and for picking values
// (event type, disciplines). aria-pressed carries the state.
export function togglePill(o: { label: string; pressed: boolean; onChange: (pressed: boolean) => void }) {
  const b = el('button', { type: 'button', class: 'a-chip a-toggle', 'aria-pressed': String(o.pressed), textContent: o.label });
  b.addEventListener('click', () => {
    const next = b.getAttribute('aria-pressed') !== 'true';
    b.setAttribute('aria-pressed', String(next));
    o.onChange(next);
  });
  return b;
}

// Pick one of a few big options (Import: where from). Each a title and a
// sub line. The picked one has a coral tint and ring.
export function optionTiles<T extends string>(o: { label: string; options: { value: T; title: string; sub?: string }[]; value: T; onChange: (v: T) => void }) {
  const group = el('div', { class: 'a-options', role: 'radiogroup', 'aria-label': o.label });
  const paint = (v: T) => Array.from(group.children).forEach((b) => b.setAttribute('aria-checked', String((b as HTMLElement).dataset.value === v)));
  o.options.forEach((opt) => add(group, el('button', {
    type: 'button', role: 'radio', class: 'a-option', 'data-value': opt.value,
    onclick: () => { paint(opt.value); o.onChange(opt.value); },
  }, el('span', { class: 'a-option-title', textContent: opt.title }), opt.sub && el('span', { class: 'a-subtext', textContent: opt.sub }))));
  paint(o.value);
  return group;
}

// ---------- Buttons ----------

// primary: one per view, the main action. secondary: grey fill. ghost: text
// only. danger: coral text for delete / decline (always asks first).
// small: compact size for buttons inside table rows. link: plain coral
// text without padding ("Show 50 more" in a table footer).
export function button(o: { label: string; kind?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'link'; plus?: boolean; href?: string; onClick?: (e: MouseEvent) => void; disabled?: boolean; type?: 'button' | 'submit'; small?: boolean; title?: string }) {
  const cls = o.kind === 'link' ? 'a-link-btn' : `a-btn ${o.kind ?? 'primary'}${o.small ? ' small' : ''}`;
  const kids = [o.plus && svgIcon(ICON.plus, 16, 2.4), o.label];
  if (o.href) return el('a', { class: cls, href: o.href, onclick: o.onClick, title: o.title }, ...kids);
  return el('button', { type: o.type ?? 'button', class: cls, disabled: !!o.disabled, onclick: o.onClick, title: o.title }, ...kids);
}

// Link to another site: only http(s), new tab, no opener, no referrer.
// Anything else (javascript:, data:, a bare word) shows as plain text.
export function externalLink(label: string, url: string) {
  const href = safeHref(url);
  if (!/^https?:\/\//i.test(href)) return el('span', { textContent: label });
  return el('a', { class: 'a-link', href, target: '_blank', rel: 'noopener noreferrer', textContent: label });
}

// ---------- Media cards (events) ----------

// A card with a picture on top (media: mediaCover()) and text under it.
// href: the whole card is a link. Without it the body can hold buttons.
export function mediaCard(o: { href?: string; label?: string; dim?: boolean }, media: Node, ...body: Child[]) {
  const cls = 'a-media-card' + (o.dim ? ' dim' : '');
  const inner = el('div', { class: 'a-media-body' }, ...body);
  return o.href
    ? el('a', { class: cls, href: o.href, 'aria-label': o.label }, media, inner)
    : el('article', { class: cls, 'aria-label': o.label }, media, inner);
}

export const mediaGrid = (...cards: Child[]) => el('div', { class: 'a-media-grid' }, ...cards);

// The picture area: a picture (img node) or a tinted placeholder with an
// image icon. topLeft: a dateChip(). bottomLeft: a mediaTag().
type MediaTint = 'coral' | 'slate' | 'amber' | 'green' | 'ink';
export function mediaCover(o: { picture?: Node | null; tint?: MediaTint; topLeft?: Node; bottomLeft?: Node; tall?: boolean }) {
  return el('div', { class: `a-media${o.tall ? ' tall' : ''}${o.picture ? '' : ` tint-${o.tint ?? 'ink'}`}` },
    o.picture ?? el('span', { class: 'a-media-icon' }, svgIcon(ICON.image, 22, 1.8)),
    o.topLeft && el('span', { class: 'a-media-tl' }, o.topLeft),
    o.bottomLeft && el('span', { class: 'a-media-bl' }, o.bottomLeft));
}

// White pill on a picture ("By Arc", "19 to 21 Mar").
export const mediaTag = (text: string) => el('span', { class: 'a-media-tag', textContent: text });

// "DEC / 25" calendar chip (event cards and rows).
export const dateChip = (o: { month: string; day: string; tinted?: boolean }) =>
  el('span', { class: 'a-datechip' + (o.tinted ? ' tinted' : ''), 'aria-hidden': 'true' },
    el('span', { class: 'a-datechip-m', textContent: o.month }), el('span', { class: 'a-datechip-d', textContent: o.day }));

// ---------- Badge, progress, avatar ----------

// Neutral label pill ("Dropzone", "Tunnel", "By Arc"). Not a status colour.
export const badge = (text: string, tone: 'neutral' | 'coral' | 'slate' = 'neutral') =>
  el('span', { class: `a-badge ${tone}`, textContent: text });

// tone warn: amber fill (close to a limit).
export function progressBar(o: { value: number; max: number; label?: string; showCount?: boolean; tone?: 'warn' }) {
  const pct = o.max > 0 ? Math.max(0, Math.min(100, (o.value / o.max) * 100)) : 0;
  const fill = el('span', { class: 'a-progress-fill' + (o.tone ? ` ${o.tone}` : '') });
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

// Dropzone / tunnel avatar, same as the app's components/LocationAvatar.tsx:
// rounded square (radius 28 % of the size), the logo when there is one,
// otherwise lucide Plane on coral50 (DZ) or Wind turned 90° left on slate50 (tunnel).
const PLANE = 'M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z';
const WIND = 'M12.8 19.6A2 2 0 1 0 14 16H2 M17.5 8a2.5 2.5 0 1 1 2 4H2 M9.8 4.4A2 2 0 1 1 11 8H2';
export function placeAvatar(o: { kind: 'dz' | 'tunnel'; src?: string; size?: number; className?: string }) {
  const size = o.size ?? 36;
  const node = el('span', { class: ['a-place-avatar', o.src ? 'has-img' : o.kind === 'tunnel' ? 'tunnel' : 'dz', o.className].filter(Boolean).join(' '), 'aria-hidden': 'true' });
  node.style.width = node.style.height = `${size}px`;
  node.style.borderRadius = `${Math.round(size * 0.28)}px`;
  if (o.src) node.append(el('img', { src: o.src, alt: '', loading: 'lazy' }));
  else {
    const icon = svgIcon(o.kind === 'tunnel' ? WIND : PLANE, Math.round(size * 0.45), 2);
    if (o.kind === 'tunnel') icon.style.transform = 'rotate(-90deg)';
    node.append(icon);
  }
  return node;
}

// ---------- Field tile ----------

// Uppercase label above a value. Pass an input / textarea / select as
// `control`, or a plain `value` for read-only. flagged: amber, "check this"
// (e.g. filled from a website). error: coral line under the tile.
// value can also be a node (a mail link, a badge), never an HTML string.
export function fieldTile(o: { label: string; control?: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement; value?: string | Node; flagged?: boolean; hint?: string; error?: string }) {
  const cls = 'a-field' + (o.flagged ? ' flagged' : '') + (o.error ? ' invalid' : '');
  const tile = o.control
    ? el('label', { class: cls }, el('span', { class: 'a-field-label', textContent: o.label }), o.control)
    : el('div', { class: cls }, el('span', { class: 'a-field-label', textContent: o.label }), el('span', { class: 'a-field-value' }, o.value ?? ''));
  if (!o.hint && !o.error) return tile;
  return el('div', { class: 'a-field-wrap' }, tile,
    o.error ? el('p', { class: 'a-field-error', role: 'alert', textContent: o.error }) : el('p', { class: 'a-hint', textContent: o.hint ?? '' }));
}

export const fieldGrid = (...kids: Child[]) => el('div', { class: 'a-grid2' }, ...kids);

// ---------- Data table ----------

type Column = { label: string; width: string; align?: 'start' | 'end' };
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

// tag: a small grey pill under the sub line ("Bug", "2 new").
export function inboxItem(o: { lead: Node; title: string; meta?: string; sub?: string; tag?: string; active?: boolean; onClick: () => void }) {
  return el('button', { type: 'button', role: 'listitem', class: 'a-inbox-item' + (o.active ? ' active' : ''), 'aria-current': o.active ? 'true' : undefined, onclick: o.onClick },
    o.lead,
    el('span', { class: 'a-inbox-body' },
      el('span', { class: 'a-inbox-top' },
        el('span', { class: 'a-inbox-title', textContent: o.title }),
        o.meta && el('span', { class: 'a-inbox-meta', textContent: o.meta })),
      o.sub && el('span', { class: 'a-inbox-sub', textContent: o.sub }),
      o.tag && el('span', { class: 'a-inbox-tag', textContent: o.tag })));
}

// The right side of an inbox: kicker ("SUGGESTED EDIT"), title, sub line,
// something on the right (a link or a button), then the content.
export function detailPane(o: { kicker: string; title: string; sub?: Child; aside?: Node }, ...children: Child[]) {
  return el('section', { class: 'a-card a-detail', 'aria-label': o.title },
    el('div', { class: 'a-detail-head' },
      el('div', { class: 'a-detail-text' },
        el('span', { class: 'a-tl', textContent: o.kicker }),
        el('h2', { class: 'a-detail-title', textContent: o.title }),
        o.sub && el('p', { class: 'a-detail-sub' }, o.sub)),
      o.aside),
    ...children);
}

// Decision row at the bottom of a detail: danger on the left, the rest on
// the right, an optional line under it (who gets told, keyboard keys).
// keys: the keyboard hint ("Keys: J next"), hidden on touch and narrow screens.
export function decisionBar(o: { start?: Node; actions: Node[]; note?: string; keys?: string }) {
  return el('div', { class: 'a-decide-wrap' },
    el('div', { class: 'a-decide' }, o.start, el('span', { class: 'a-savebar-gap' }), ...o.actions),
    o.note
      ? el('p', { class: 'a-decide-note' }, o.note, o.keys && el('span', { class: 'a-decide-keys', textContent: ` ${o.keys}` }))
      : o.keys && el('p', { class: 'a-decide-note a-decide-keys', textContent: o.keys }));
}

// Field / Now / Suggested: the current value grey, the suggested one coral.
export function compareTable(o: { headers: [string, string, string]; rows: { label: string; now: Child; next: Child }[] }) {
  const line = (...kids: Child[]) => el('div', { class: 'a-compare-row' }, ...kids);
  return el('div', { class: 'a-compare', role: 'table' },
    line(...o.headers.map((h) => el('span', { class: 'a-tl', role: 'columnheader', textContent: h }))),
    ...o.rows.map((r) => line(
      el('span', { class: 'a-compare-label', role: 'cell', textContent: r.label }),
      el('span', { class: 'a-compare-now', role: 'cell' }, r.now),
      el('span', { class: 'a-compare-next', role: 'cell' }, r.next))));
}

// Text someone wrote (a note, a report, a message): grey box, label above,
// line breaks kept. Always plain text.
export function noteBox(o: { label: string; text: string; quote?: boolean }) {
  return el('div', { class: 'a-note' + (o.quote ? ' quote' : '') },
    el('span', { class: 'a-tl', textContent: o.label }),
    el('p', { class: 'a-note-text', textContent: o.text }));
}

// A picture you can open big (lightbox). size: square edge in px, or 'wide'
// for a full-width preview.
export function thumb(o: { src: string; alt: string; onOpen: () => void; size?: number | 'wide' }) {
  const img = el('img', { src: o.src, alt: o.alt, loading: 'lazy' });
  const node = el('button', { type: 'button', class: 'a-thumb' + (o.size === 'wide' ? ' wide' : ''), 'aria-label': `Open ${o.alt}`, onclick: o.onOpen }, img);
  if (typeof o.size === 'number') node.style.width = node.style.height = `${o.size}px`;
  return node;
}

export const thumbs = (...kids: Child[]) => el('div', { class: 'a-thumbs' }, ...kids);

// A chat message. mine: right-aligned coral bubble (sent by us, as Arc).
export function bubble(o: { text: string; meta: string; mine: boolean }) {
  return el('div', { class: 'a-bubble' + (o.mine ? ' mine' : '') }, o.text, el('small', { textContent: o.meta }));
}

export function checkbox(o: { label: string; checked?: boolean; onChange?: (v: boolean) => void }) {
  const input = el('input', { type: 'checkbox', checked: !!o.checked, onchange: () => o.onChange?.(input.checked) });
  return el('label', { class: 'a-check' }, input, o.label);
}

// One line with a label, a note, an amount and a bar (storage per bucket).
export function meter(o: { label: string; sub?: string; amount: string; value: number; max: number; tone?: 'warn' }) {
  return el('div', { class: 'a-meter' },
    el('div', { class: 'a-meter-top' },
      el('span', { class: 'a-meter-label', textContent: o.label }),
      el('span', { class: 'a-meter-amount', textContent: o.amount })),
    o.sub && el('span', { class: 'a-meter-sub', textContent: o.sub }),
    progressBar({ value: o.value, max: o.max, label: o.label, showCount: false, tone: o.tone }));
}

// On / off switch with a label ("Also show fixed opening hours in the app").
export function toggleSwitch(o: { label: string; checked?: boolean; onChange: (v: boolean) => void }) {
  const input = el('input', { type: 'checkbox', role: 'switch', checked: !!o.checked, onchange: () => o.onChange(input.checked) });
  return el('label', { class: 'a-switch' }, input, el('span', { class: 'a-switch-track', 'aria-hidden': 'true' }), el('span', { textContent: o.label }));
}

// A button that opens the file picker. Files can also be dropped on it, or
// on `dropTarget` (a whole card row) when given. Only images by default.
export function fileButton(o: { label: string; kind?: 'primary' | 'secondary'; small?: boolean; multiple?: boolean; accept?: string; onFiles: (files: File[]) => void; dropTarget?: HTMLElement }) {
  const accept = o.accept ?? 'image/*';
  const input = el('input', { type: 'file', accept, multiple: !!o.multiple, class: 'sr-only' });
  const take = (files: FileList | null | undefined) => {
    const picked = Array.from(files ?? []).filter((f) => accept !== 'image/*' || f.type.startsWith('image/'));
    if (picked.length) o.onFiles(o.multiple ? picked : picked.slice(0, 1));
  };
  input.addEventListener('change', () => { take(input.files); input.value = ''; });
  const node = el('label', { class: `a-btn ${o.kind ?? 'secondary'}${o.small ? ' small' : ''} a-file` }, input, o.label);
  const target = o.dropTarget ?? node;
  target.addEventListener('dragover', (e) => { e.preventDefault(); target.classList.add('a-drag'); });
  target.addEventListener('dragleave', () => target.classList.remove('a-drag'));
  target.addEventListener('drop', (e) => { e.preventDefault(); target.classList.remove('a-drag'); take(e.dataTransfer?.files); });
  return node;
}

// Steps of a flow (Import: region, candidates, add). done: green tick,
// active: coral ring and number, todo: grey number.
export function stepper(steps: { label: string; state: 'done' | 'active' | 'todo' }[]) {
  return el('ol', { class: 'a-steps', 'aria-label': 'Steps' },
    ...steps.map((s, i) => el('li', { class: `a-step ${s.state}`, 'aria-current': s.state === 'active' ? 'step' : undefined },
      el('span', { class: 'a-step-dot', 'aria-hidden': 'true' }, s.state === 'done' ? svgIcon(ICON.check, 14, 3) : String(i + 1)),
      el('span', { class: 'a-step-label', textContent: s.label }),
      s.state === 'done' && el('span', { class: 'sr-only', textContent: ' (done)' }))));
}

// Ticked list (an edit page's Checklist card). Open items can carry an
// action ("Add") that jumps to the field.
export function checkList(items: { label: string; done: boolean; action?: { label: string; onClick: () => void } }[]) {
  return el('ul', { class: 'a-checklist' },
    ...items.map((i) => el('li', { class: i.done ? 'done' : '' },
      el('span', { class: 'a-check-dot', 'aria-hidden': 'true' }, i.done ? svgIcon(ICON.check, 12, 3.2) : null),
      el('span', { class: 'a-checklist-label', textContent: i.label }),
      el('span', { class: 'sr-only', textContent: i.done ? ', done' : ', missing' }),
      !i.done && i.action && el('button', { type: 'button', class: 'a-checklist-btn', textContent: i.action.label, onclick: i.action.onClick }))));
}

// A failed action, said where it happened (the list stays as it was).
export const alertLine = (text: string) => el('p', { class: 'a-alert', role: 'alert', textContent: text });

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

// Inside a card: the same three states, smaller.
export function inlineEmpty(title: string, text?: string) {
  return el('div', { class: 'a-inline-state' }, el('strong', { textContent: title }), text && el('span', { textContent: text }));
}
export function inlineError(o: { message: string; onRetry: () => void }) {
  return el('div', { class: 'a-inline-state error', role: 'alert' },
    el('strong', { textContent: 'Could not load this' }),
    el('span', { textContent: o.message }),
    button({ label: 'Try again', kind: 'secondary', small: true, onClick: o.onRetry }));
}
export function inlineLoading(rows = 3) {
  return el('div', { class: 'a-inline-loading', 'aria-busy': 'true', role: 'status' },
    el('span', { class: 'sr-only', textContent: 'Loading' }),
    ...Array.from({ length: rows }, () => el('span', { class: 'a-bone' })));
}

// A card that loads its own content: grey bones first, then what load()
// returns (body, and a sub line / aside that need the data, e.g. "n = 86"),
// or the error with "Try again". Cards of one page load side by side, so
// one slow or failing query never blanks the others.
export type CardContent = { body: Child[]; sub?: string; aside?: Node | null };

// Thrown by the load() of an asyncCard / asyncTile when its data source is
// not on this database yet (a migration that has not run on PROD): the card
// or tile hides itself instead of showing an error.
export class NotAvailable extends Error {}
// minHeight: the loading placeholder's height in px (charts ~220), so the
// page doesn't jump when the content comes in.
// keep: a key for "the same card again" (a Refresh rebuilds the cards). The
// last content shown under that key stays, dimmed, until the new one is in.
const shownBodies = new Map<string, HTMLElement>();
export function asyncCard(o: { title: string; sub?: string; wide?: boolean; aside?: Node; minHeight?: number; keep?: string }, load: () => Promise<CardContent>) {
  const sub = el('p', { class: 'a-card-sub', textContent: o.sub ?? '' });
  sub.hidden = !o.sub;
  const aside = el('div', { class: 'a-card-aside' }, o.aside);
  const body = el('div', { class: 'a-card-body' });
  const node = el('section', { class: 'a-card' + (o.wide ? ' a-wide' : '') },
    el('div', { class: 'a-card-head' }, el('div', { class: 'a-card-head-text' }, el('h2', { class: 'a-card-title', textContent: o.title }), sub), aside),
    body);
  const waiting = (on: boolean) => {
    body.classList.toggle('a-stale', on && body.dataset.state === 'stale');
    body.style.minHeight = on && o.minHeight && body.dataset.state !== 'stale' ? `${o.minHeight}px` : '';
    if (on) body.setAttribute('aria-busy', 'true'); else body.removeAttribute('aria-busy');
  };
  const run = () => {
    node.hidden = false;
    const before = o.keep ? shownBodies.get(o.keep) : undefined;
    if (before && before !== body && before.childNodes.length) {
      body.replaceChildren(...Array.from(before.childNodes));
      body.dataset.state = 'stale';
    } else {
      body.replaceChildren(inlineLoading());
      body.dataset.state = 'loading';
    }
    waiting(true);
    load().then((c) => {
      if (c.sub !== undefined) { sub.textContent = c.sub; sub.hidden = !c.sub; }
      if (c.aside !== undefined) aside.replaceChildren(...(c.aside ? [c.aside] : []), ...(o.aside ? [o.aside] : []));
      body.replaceChildren();
      add(body, ...c.body);
      body.dataset.state = 'done';
      if (o.keep) shownBodies.set(o.keep, body);
    }).catch((e: unknown) => {
      if (o.keep) shownBodies.delete(o.keep);
      if (e instanceof NotAvailable) { node.hidden = true; return; }
      body.replaceChildren(inlineError({ message: errorText(e instanceof Error ? e.message : String(e)), onRetry: run }));
      body.dataset.state = 'error';
    }).finally(() => waiting(false));
  };
  run();
  return node;
}

// A stat tile that loads its own number: a grey bone first, then the tile,
// or "Could not load" with "Try again" inside the tile.
export type TileData = { value: number | string; unit?: string; note?: string; delta?: Delta };
export function asyncTile(o: { label: string; info?: string }, load: () => Promise<TileData>) {
  const box = el('div', { class: 'a-tile-slot' });
  const run = () => {
    box.hidden = false;
    box.replaceChildren(el('div', { class: 'a-tile', 'aria-busy': 'true' }, el('span', { class: 'a-tl', textContent: o.label }), el('span', { class: 'a-bone short' }), el('span', { class: 'a-bone' })));
    load().then((d) => box.replaceChildren(statTile({ label: o.label, info: o.info, ...d })))
      .catch((e: unknown) => {
        if (e instanceof NotAvailable) { box.hidden = true; return; }
        box.replaceChildren(el('div', { class: 'a-tile', role: 'alert' },
          el('span', { class: 'a-tl', textContent: o.label }),
          el('span', { class: 'a-tile-note', textContent: errorText(e instanceof Error ? e.message : String(e)) }),
          button({ label: 'Try again', kind: 'ghost', small: true, onClick: run })));
      });
  };
  run();
  return box;
}

// ---------- Time and page header ----------

// "Just now", "35 min ago", "5 h ago", "Yesterday", "3 days ago", "12 Mar 2026".
export function timeAgo(iso: string, now = Date.now()): string {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return '';
  const min = Math.round((now - t) / 60000);
  if (min < 1) return 'Just now';
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d < 2) return 'Yesterday';
  if (d < 30) return `${d} days ago`;
  return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

// ---------- Days ----------
// A calendar day ("2026-12-09", a longer timestamp is cut to its day) as a
// Date at local noon. new Date('2026-12-09') is UTC midnight, which is the
// day before anywhere west of UTC.
export const dayDate = (isoDay: string) => new Date(`${isoDay.slice(0, 10)}T12:00:00`);

// Zurich wall-clock time of an instant, as a UTC timestamp with the same fields.
const zurichFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Zurich', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
function zurichWall(t: number): number {
  const p: Record<string, number> = {};
  for (const x of zurichFmt.formatToParts(new Date(t))) if (x.type !== 'literal') p[x.type] = Number(x.value);
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
}
// Today in Zurich as "2026-12-09".
export const zurichToday = (now = Date.now()) => new Date(zurichWall(now)).toISOString().slice(0, 10);
// Monday 00:00 in Zurich (summer and winter time) as an instant.
export function zurichWeekStart(now = Date.now()): number {
  const wall = new Date(zurichWall(now));
  const monday = Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate() - ((wall.getUTCDay() + 6) % 7));
  let t = monday - (zurichWall(monday) - monday);
  t = monday - (zurichWall(t) - t);
  return t;
}

// 212 MB, 1.4 GB, 640 KB. Binary units (1 GB = 1024 MB), as Supabase counts.
export const MB = 1048576;
export const GB = 1073741824;
export function formatBytes(b: number): string {
  if (b >= GB) return `${formatNumber(b / GB, 2)} GB`;
  if (b >= MB) return `${formatNumber(b / MB, 1)} MB`;
  return `${formatNumber(Math.max(0, Math.round(b / 1024)))} KB`;
}

// The shell's static sub line under the page title, updated with real numbers.
export function setPageSub(text: string) {
  const sub = document.querySelector<HTMLElement>('[data-page-sub]');
  if (sub) sub.textContent = text;
}

// J / K / A / D style shortcuts: never while typing, never with a modifier,
// never while a dialog is open.
export function onShortcut(handler: (key: string) => boolean | void) {
  document.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (document.querySelector('dialog[open]')) return;
    if (handler(e.key.toLowerCase()) === true) e.preventDefault();
  });
}
