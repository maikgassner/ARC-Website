// Shared by the Places list (/admin/places), the place editor
// (/admin/places/edit) and the import (/admin/import): row types, the
// field lists (they mirror ARC/app/suggest-edit.tsx), opening hours and
// season parsing (ports of ARC/utils/openingHours.ts), the completeness
// checklist and small helpers. Writes go through admin_save_location() and
// friends (ARC/supabase/migrations/0089_admin_locations.sql).
import type { SupabaseClient } from '@supabase/supabase-js';
import { fetchAllRows } from './admin';

export type Kind = 'dz' | 'tunnel';
// Every column value a place row or the editor holds.
export type Val = string | number | boolean | string[] | null | undefined;
export type Values = Record<string, Val>;
export type PlaceRow = Values & { name: string; kind: Kind };

export const kindLabel = (k: Kind) => (k === 'dz' ? 'Dropzone' : 'Wind tunnel');

// ---------- Reading values ----------
export const str = (v: Val): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
export const num = (v: Val): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
export const list = (v: Val): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
export const isEmpty = (v: Val) => v == null || v === '' || (Array.isArray(v) && v.length === 0);

// A number typed into a form: "4000", "4'000", "4 000", "32.50", "32,50".
// A comma before exactly 3 digits groups thousands ("1,200" = 1200),
// any other comma is the decimal mark. null: empty. undefined: not a
// number ("4000 m", "abc"), the form says so instead of saving nothing.
export function parseNumberText(raw: string): number | null | undefined {
  let t = raw.trim();
  if (!t) return null;
  t = t.replace(/(\d)['’\s\u00a0\u202f](?=\d{3}(\D|$))/g, '$1');
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) t = t.replace(/,/g, '');
  else if (/^\d+,\d+$/.test(t)) t = t.replace(',', '.');
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(t)) return undefined;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
}

// ---------- Loading ----------
function toRows(data: unknown, kind: Kind): PlaceRow[] {
  if (!Array.isArray(data)) return [];
  return data.map((r) => {
    const row = r as Values;
    return { ...row, name: str(row.name), kind };
  });
}

// Every dropzone and tunnel (both tables, past 1000 rows), sorted by name.
// The one loader for places: columns as in a select ('*', 'name, website').
export async function loadPlaces(sb: SupabaseClient, columns = '*'): Promise<{ places: PlaceRow[] } | { error: string }> {
  const all = (table: 'dropzones' | 'tunnels') =>
    fetchAllRows<unknown>((from, to) => sb.from(table).select(columns).order('name').range(from, to));
  try {
    const [dz, tu] = await Promise.all([all('dropzones'), all('tunnels')]);
    const places = [...toRows(dz, 'dz'), ...toRows(tu, 'tunnel')].sort((a, b) => a.name.localeCompare(b.name));
    return { places };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

// One key per place name: accents, case, spaces and punctuation don't count
// ("Skydive Zürich" = "skydive zurich" = "SkydiveZurich").
export const placeKey = (name: string) => name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');

// Places by placeKey of their name and of each former name (0154). The
// current name wins when a former name of another place is the same.
export function placeIndex<P extends { name: string; former_names?: Val }>(places: P[]): Map<string, P> {
  const index = new Map<string, P>();
  for (const p of places) for (const old of list(p.former_names)) { const k = placeKey(old); if (k && !index.has(k)) index.set(k, p); }
  for (const p of places) { const k = placeKey(p.name); if (k) index.set(k, p); }
  return index;
}

// ---------- Field definitions ----------
type FieldType = 'text' | 'number' | 'textarea' | 'chips' | 'chipsText' | 'hours' | 'select' | 'address';
export type Field = { key: string; label: string; type: FieldType; placeholder?: string; hint?: string; suggest?: string[]; options?: [string, string][]; decimal?: boolean };

const FACILITIES = ['Showers', 'Café & bar', 'Packing area', 'Gear rental', 'WiFi', 'Free parking', 'Restaurant', 'Shop', 'Briefing room', 'Video service', 'Kids area', 'Lockers'];
const STAY = ['Camper-friendly', 'Tent-friendly', 'On-site rooms', 'Bunkhouse', 'Hotels nearby'];
const TUNNEL_FACILITIES = ['Showers', 'Café & bar', 'Gear rental', 'Lockers', 'Free parking', 'Video service', 'Shop', 'Kids area', 'WiFi'];
const AIRCRAFT = ['1× Cessna 208', '1× Pilatus Porter', '1× Twin Otter', '2× Twin Otter', '1× Cessna 182', '1× Skyvan', '1× Casa 212'];

// Picked, not typed. Same list as the app's suggest form.
const CURRENCIES = ['CHF', 'EUR', 'USD', 'GBP', 'SEK', 'NOK', 'DKK', 'CZK', 'PLN', 'HUF', 'AUD', 'NZD', 'CAD', 'ZAR', 'AED', 'THB'];
const CURRENCY_OPTIONS: [string, string][] = [['', 'Choose…'], ...CURRENCIES.map((c): [string, string] => [c, c])];
// Pre-fills the currency from the picked address's country (only when empty).
const EURO = ['AT', 'BE', 'CY', 'DE', 'EE', 'ES', 'FI', 'FR', 'GR', 'HR', 'IE', 'IT', 'LT', 'LU', 'LV', 'MT', 'NL', 'PT', 'SI', 'SK', 'ME', 'XK', 'AD', 'MC', 'SM', 'VA'];
export const CURRENCY_BY_COUNTRY: Record<string, string> = {
  CH: 'CHF', LI: 'CHF', US: 'USD', GB: 'GBP', SE: 'SEK', NO: 'NOK', DK: 'DKK', CZ: 'CZK', PL: 'PLN', HU: 'HUF',
  AU: 'AUD', NZ: 'NZD', CA: 'CAD', ZA: 'ZAR', AE: 'AED', TH: 'THB', ...Object.fromEntries(EURO.map((c) => [c, 'EUR'])),
};

const HOURS_URL: Field = { key: 'hours_url', label: 'Opening hours link', type: 'text', placeholder: 'https://… their calendar or opening hours page', hint: 'The place’s own hours or calendar page.' };
const HOURS: Field = { key: 'hours', label: 'Opening hours', type: 'hours' };

// Every saved field per kind. The editor places them in cards by key; the
// save payload is built from this list (altitude_m and season_text are
// converted, a tunnel's address only sets the pin).
export const FIELDS: Record<Kind, Field[]> = {
  dz: [
    { key: 'name', label: 'Name', type: 'text', placeholder: 'Skydive Example' },
    { key: 'address', label: 'Address', type: 'address', placeholder: 'Start typing the airfield or address…' },
    { key: 'country', label: 'Country', type: 'text', placeholder: 'Filled in from the address' },
    { key: 'icao', label: 'Airfield code (ICAO)', type: 'text', placeholder: 'e.g. LOIH', hint: 'Logbooks often name the DZ by it. The import matches it.' },
    { key: 'former_names', label: 'Former names', type: 'chips', placeholder: 'e.g. Skydive Grenchen, then Enter', hint: 'Search finds the place under these too. Old jumps keep the name they were logged under.' },
    { key: 'altitude_m', label: 'Exit altitude (m)', type: 'number', placeholder: '4000', hint: 'In metres.' },
    { key: 'aircraft', label: 'Aircraft', type: 'chipsText', placeholder: 'e.g. 2× Twin Otter, then Enter', suggest: AIRCRAFT },
    HOURS_URL,
    HOURS,
    { key: 'season_text', label: 'Season', type: 'text', placeholder: 'e.g. 1 Apr – 31 Oct', hint: 'Only if it is open part of the year. Empty means all year.' },
    { key: 'guest_ticket_price', label: 'Guest jump ticket', type: 'number', decimal: true, placeholder: '32.50', hint: 'One jump for a visiting fun jumper.' },
    { key: 'currency', label: 'Currency', type: 'select', options: CURRENCY_OPTIONS },
    { key: 'phone', label: 'Phone', type: 'text', placeholder: 'Add phone number' },
    { key: 'website', label: 'Website', type: 'text', placeholder: 'skydive-example.ch' },
    { key: 'foehn_region', label: 'Föhn region', type: 'select', options: [['', 'None (not Alpine)'], ['north', 'Alpine north side'], ['south', 'Alpine south side']] },
    { key: 'foehn_region_label', label: 'Föhn region label', type: 'text', placeholder: 'Alpennordseite · Rheintal' },
    { key: 'description', label: 'Description', type: 'textarea', placeholder: 'What makes this place special? Landing area, team, vibe, who it suits…' },
    { key: 'facilities', label: 'Facilities', type: 'chips', placeholder: 'Add a facility, then Enter', suggest: FACILITIES },
    { key: 'stay', label: 'Stay options', type: 'chips', placeholder: 'Add an option, then Enter', suggest: STAY },
  ],
  tunnel: [
    { key: 'name', label: 'Name', type: 'text', placeholder: 'Windwerk Example' },
    { key: 'address', label: 'Address', type: 'address', placeholder: 'Start typing the tunnel’s address…' },
    { key: 'location', label: 'Location', type: 'text', placeholder: 'Town, Country. Filled in from the address' },
    { key: 'diameter', label: 'Diameter', type: 'text', placeholder: '4.3 m' },
    { key: 'height', label: 'Height', type: 'text', placeholder: '17 m' },
    { key: 'max_speed', label: 'Max speed', type: 'text', placeholder: '280 km/h' },
    HOURS_URL,
    HOURS,
    { key: 'phone', label: 'Phone', type: 'text', placeholder: 'Add phone number' },
    { key: 'website', label: 'Website', type: 'text', placeholder: 'windwerk-example.ch' },
    { key: 'currency', label: 'Currency', type: 'select', options: CURRENCY_OPTIONS },
    { key: 'price_no_coach_regular', label: 'No coaching · regular', type: 'number', placeholder: '900', hint: 'Per hour.' },
    { key: 'price_no_coach_off', label: 'No coaching · off times', type: 'number', hint: 'Per hour.' },
    { key: 'price_coach_regular', label: 'With coaching · regular', type: 'number', hint: 'Per hour.' },
    { key: 'price_coach_off', label: 'With coaching · off times', type: 'number', hint: 'Per hour.' },
    { key: 'pricing_times_note', label: 'Regular and off times', type: 'text', placeholder: 'Off times: Mon–Fri before 4 pm' },
    { key: 'description', label: 'Description', type: 'textarea', placeholder: 'What makes this tunnel special?' },
    { key: 'facilities', label: 'Facilities', type: 'chips', placeholder: 'Add a facility, then Enter', suggest: TUNNEL_FACILITIES },
  ],
};

export const fieldOf = (kind: Kind, key: string) => FIELDS[kind].find((f) => f.key === key);

// Fields that carry over when a *new* place switches between DZ and tunnel.
export const SHARED_KEYS = ['name', 'address', 'lat', 'lng', 'hours', 'hours_url', '_showHours', 'phone', 'website', 'description', 'facilities', 'avatar_path', 'currency', '_country', '_city'];

export const FT_PER_M = 1 / 0.3048;
export const metres = (ft: number) => Math.round(ft * 0.3048);

// ---------- Seasons (0169) ----------
// Stored 'MM-DD/MM-DD', shown and typed as "1 Apr – 31 Oct" (also
// "April – October", "1.4. – 31.10."). Same as the app's utils/openingHours.ts.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const mdText = (v: string) => { const [m, d] = v.split('-').map(Number); return `${d} ${MONTHS[m - 1]}`; };
export function seasonText(season: Val): string {
  const m = str(season).match(/^(\d{2}-\d{2})\/(\d{2}-\d{2})$/);
  return m ? `${mdText(m[1])} – ${mdText(m[2])}` : '';
}
// '' = empty (all year), null = not readable.
export function parseSeason(text: string): string | null {
  const t = text.trim();
  if (!t) return '';
  const parts = t.split(/\s+(?:to|bis)\s+|\s*[–—-]\s*/i).filter(Boolean);
  if (parts.length !== 2) return null;
  const one = (p: string, end: boolean): string | null => {
    const numeric = p.match(/^(\d{1,2})\.\s*(\d{1,2})\.?$/);
    if (numeric) return `${numeric[2].padStart(2, '0')}-${numeric[1].padStart(2, '0')}`;
    const named = p.match(/^(?:(\d{1,2})\.?\s*)?([a-zA-Zä]{3,})/);
    if (!named) return null;
    const word = named[2].toLowerCase();
    const mi = MONTHS.findIndex((x) => word.startsWith(x.toLowerCase().slice(0, 3)) || (x === 'Mar' && /^mär/.test(word)) || (x === 'May' && /^mai/.test(word)) || (x === 'Oct' && /^okt/.test(word)) || (x === 'Dec' && /^dez/.test(word)));
    if (mi < 0) return null;
    const last = new Date(2001, mi + 1, 0).getDate();
    const d = named[1] ? Number(named[1]) : end ? last : 1;
    if (d < 1 || d > last) return null;
    return `${String(mi + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  };
  const a = one(parts[0], false), b = one(parts[1], true);
  return a && b ? `${a}/${b}` : null;
}

// ---------- Opening hours (port of ARC/utils/openingHours.ts) ----------
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const WEEKDAYS_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const SHORT = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const DAY = '(mon|tue|wed|thu|fri|sat|sun)[a-z]*\\.?';
const RANGE_OR_DAY = `${DAY}(?:\\s*[–—-]\\s*${DAY})?`;
const SPEC = new RegExp(`^((?:${RANGE_OR_DAY})(?:\\s*[,&/]\\s*(?:${RANGE_OR_DAY}))*)\\s*:?\\s*(.*)$`, 'i');
function daysIn(spec: string): number[] {
  const out: number[] = [];
  for (const part of spec.split(/\s*[,&/]\s*/)) {
    const m = part.match(new RegExp(`^${DAY}(?:\\s*[–—-]\\s*${DAY})?$`, 'i'));
    if (!m) continue;
    const a = SHORT.indexOf(m[1].toLowerCase());
    const b = m[2] ? SHORT.indexOf(m[2].toLowerCase()) : a;
    for (let i = a; ; i = (i + 1) % 7) { out.push(i); if (i === b) break; }
  }
  return out;
}
const tidy = (v: string) => (/^closed$/i.test(v.trim()) ? 'Closed' : v.trim());
export function parseHours(text: string): string[] {
  if (!text.trim()) return Array(7).fill('');
  const perDay: (string | null)[] = Array(7).fill(null);
  let general: string | null = null;
  for (const seg of text.split(/\s*[·;\n]\s*/).filter(Boolean)) {
    const m = seg.trim().match(SPEC);
    const days = m ? daysIn(m[1]) : [];
    const value = m ? m[m.length - 1] : '';
    if (m && days.length && value.trim()) days.forEach((d) => { perDay[d] = tidy(value); });
    else general = tidy(seg);
  }
  // Unnamed days stay empty (shown as nothing in the app). An explicit "Closed" is kept.
  return perDay.map((v) => v ?? general ?? '');
}
export function serializeHours(values: string[]): string {
  const v = values.map((x) => x.trim());
  if (v.every((x) => !x)) return '';
  if (v.every((x) => x === v[0])) return v[0];
  const parts: string[] = [];
  for (let i = 0; i < 7; ) {
    if (!v[i]) { i++; continue; }
    let j = i;
    while (j + 1 < 7 && v[j + 1] === v[i]) j++;
    parts.push(`${i === j ? WEEKDAYS_SHORT[i] : `${WEEKDAYS_SHORT[i]}–${WEEKDAYS_SHORT[j]}`} ${v[i]}`);
    i = j + 1;
  }
  return parts.join(' · ');
}

// ---------- Completeness ----------
// One checklist for the list ("Info complete 6/8", "Missing altitude, hours")
// and the editor's Checklist card. Worked out in the browser from the
// columns. A calendar link counts as "has hours".
type CheckItem = { label: string; short: string; done: boolean; field: string };
export function checklist(kind: Kind, v: Values): CheckItem[] {
  const has = (k: string) => !isEmpty(v[k]);
  const items: CheckItem[] = [
    { label: 'Name', short: 'name', done: !!str(v.name).trim(), field: 'name' },
    { label: 'Address and pin', short: 'pin', done: v.lat != null && v.lng != null, field: 'address' },
    { label: 'Profile photo', short: 'photo', done: has('avatar_path'), field: 'photo' },
  ];
  if (kind === 'dz') {
    items.push(
      { label: 'Exit altitude', short: 'altitude', done: has('altitude_ft') || has('altitude_m'), field: 'altitude_m' },
      { label: 'Aircraft', short: 'aircraft', done: has('aircraft'), field: 'aircraft' },
    );
  } else {
    items.push({ label: 'Tunnel size', short: 'size', done: has('diameter'), field: 'diameter' });
  }
  items.push(
    { label: 'Opening hours', short: 'hours', done: has('hours') || has('hours_url'), field: 'hours' },
    { label: 'Prices', short: 'price', done: kind === 'dz' ? has('guest_ticket_price') : has('price_no_coach_regular'), field: kind === 'dz' ? 'guest_ticket_price' : 'price_no_coach_regular' },
    { label: 'Website', short: 'website', done: has('website'), field: 'website' },
  );
  return items;
}

// ---------- Country and search ----------
// Dropzones have the country as a column, tunnels at the end of "Town, Country".
export const countryOf = (p: PlaceRow) => (p.kind === 'dz' ? str(p.country) : str(p.location).split(',').pop() ?? '').trim();
// "…, 41110 Bollullos de la Mitación, Spain" → "Bollullos de la Mitación"
export function townOf(address: string): string {
  const parts = address.split(',').map((x) => x.trim()).filter(Boolean);
  return parts.length >= 2 ? parts[parts.length - 2].replace(/^[\d\s-]+/, '').trim() : '';
}
// "Town, Country" for a row: tunnels have it, dropzones get it from the address.
export const whereOf = (p: PlaceRow) => (p.kind === 'tunnel' ? str(p.location) : [townOf(str(p.address)), str(p.country)].filter(Boolean).join(', '));

export const fold = (x: string) => x.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
// The search also knows the German name and the ISO code ("Schweiz", "CH"
// find Switzerland), and ignores accents.
const COUNTRY_ALIASES = (() => {
  const map = new Map<string, string>();
  try {
    const en = new Intl.DisplayNames(['en'], { type: 'region' });
    const de = new Intl.DisplayNames(['de'], { type: 'region' });
    const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    for (const a of A) for (const b of A) {
      const code = a + b;
      const name = en.of(code);
      if (name && name !== code) map.set(fold(name), `${code} ${de.of(code) ?? ''}`);
    }
  } catch (e) {
    console.warn('Country aliases not available, search knows English names only', e);
  }
  map.set(fold('United States'), 'US USA Vereinigte Staaten');
  map.set(fold('United Kingdom'), 'GB UK Vereinigtes Königreich England');
  return map;
})();
// Former names too: the editor's hint says search finds the place under them.
export const haystack = (p: PlaceRow) =>
  fold([p.name, ...list(p.former_names), str(p.country), str(p.location), str(p.address), COUNTRY_ALIASES.get(fold(countryOf(p)))].filter(Boolean).join(' '));

// ---------- Links between the pages ----------
// Dev preview (?demo) carries over so the fake data stays on.
export function withDemo(url: string): string {
  if (!import.meta.env.DEV || !new URLSearchParams(location.search).has('demo')) return url;
  return `${url}${url.includes('?') ? '&' : '?'}demo`;
}
export const editUrl = (p: { kind: Kind; name: string }) => withDemo(`/admin/places/edit?kind=${p.kind}&name=${encodeURIComponent(p.name)}`);
export const newUrl = () => withDemo('/admin/places/edit?new');

// ---------- Website tools ----------
// An edge function error in words: the JSON { error } body if there is one.
export async function fnErrorText(error: unknown, fallback: string): Promise<string> {
  const ctx = (error as { context?: unknown } | null)?.context;
  if (ctx instanceof Response) {
    try {
      const body: unknown = await ctx.clone().json();
      const msg = (body as { error?: unknown } | null)?.error;
      if (typeof msg === 'string' && msg) return msg;
    } catch (e) {
      console.warn('Edge function error without a JSON body', e);
    }
  }
  return error instanceof Error && error.message ? error.message : fallback;
}

// What admin-fill-from-website drafts from a website. Untrusted: every value
// is checked for its type and length before it goes anywhere.
export type Draft = {
  name?: string; website?: string; phone?: string; description?: string; facilities?: string[]; hours_url?: string;
  hours_per_day?: string[]; altitude_m?: number; aircraft?: string[]; guest_ticket_price?: number; currency?: string;
  stay?: string[]; country?: string; location?: string; address?: string; diameter?: string; height?: string; max_speed?: string;
  price_no_coach_regular?: number; price_coach_regular?: number; pricing_times_note?: string; category?: string; notes?: string;
};
const TEXT_KEYS = ['name', 'website', 'phone', 'description', 'hours_url', 'currency', 'country', 'location', 'address', 'diameter', 'height', 'max_speed', 'pricing_times_note', 'category', 'notes'] as const;
const LIST_KEYS = ['facilities', 'hours_per_day', 'aircraft', 'stay'] as const;
const NUM_KEYS = ['altitude_m', 'guest_ticket_price', 'price_no_coach_regular', 'price_coach_regular'] as const;
export function readDraft(raw: unknown): Draft | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const d: Draft = {};
  for (const k of TEXT_KEYS) {
    const v = r[k];
    if (typeof v === 'string' && v.trim()) d[k] = v.trim().slice(0, k === 'description' ? 5000 : 300);
  }
  for (const k of LIST_KEYS) {
    const v = r[k];
    if (Array.isArray(v)) d[k] = v.filter((x): x is string => typeof x === 'string').map((x) => x.trim().slice(0, 120)).slice(0, 30);
  }
  for (const k of NUM_KEYS) {
    const v = r[k];
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) d[k] = v;
  }
  return d;
}

// Logos from mode 'logo': base64 images. Bad entries are dropped.
export function readLogos(raw: unknown): { data: string; type: string }[] {
  const logos = (raw as { logos?: unknown } | null)?.logos;
  if (!Array.isArray(logos)) return [];
  return logos.flatMap((l) => {
    const o = l as { data?: unknown; type?: unknown } | null;
    return o && typeof o.data === 'string' && typeof o.type === 'string' && o.type.startsWith('image/') ? [{ data: o.data, type: o.type }] : [];
  });
}
export const base64Blob = (l: { data: string; type: string }) => new Blob([Uint8Array.from(atob(l.data), (c) => c.charCodeAt(0))], { type: l.type });

export const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'place';

// Downscale big desk photos before upload (the app uploads ~0.7 quality JPEGs).
export async function toJpeg(file: Blob, max = 1800): Promise<Blob> {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not read image');
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Could not read image'))), 'image/jpeg', 0.82));
}

// Same rule as the app (ARC/components/Webcams.tsx): direct image links,
// and swisswebcams / Windy pages via their public current-picture JPEG.
export function webcamImageUrl(url: string): string | null {
  if (!/^https?:\/\//i.test(url)) return null;
  if (/\.(jpe?g|png|webp|gif)(\?|#|$)/i.test(url)) return url;
  if (!/(swisswebcams\.ch|windy\.com)/i.test(url)) return null;
  const id = url.match(/(?:webcam[:/]|zoom\/|webcams\/)(\d{9,11})/i)?.[1] ?? url.match(/\b(\d{10})\b/)?.[1];
  return id ? `https://images-webcams.windy.com/${id.slice(-2)}/${id}/current/normal/${id}.jpg` : null;
}
