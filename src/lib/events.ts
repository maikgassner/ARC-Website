// Events in the admin portal: the list (/admin/events), the editor
// (/admin/events/new, /admin/events/edit?id=…) and the import
// (/admin/events/import). Shared here: event types, import sources, the
// row reader, place matching, address lookup, picture upload and saving.
//
// Database (ARC/supabase/migrations): events (0018) with end_date (0116),
// source / source_id (0126), category (0131, 0185), price (0132),
// photo_fit (0134), min_jumps (0184). New events and imports go through
// admin_import_event (security definer, admins only). Saving an event that
// is already in Arc is a plain update: RLS lets only its organiser change
// it. admin_delete_event (0136) deletes any event. Skips: event_import_skips
// (0135, admins only). "Going": event_attendees, readable for every event
// the admin can see (public ones).
//
// Everything that comes from a source, a page Claude read or the database
// is untrusted: it reaches the DOM only as text (el()) and links only
// through safeHref / externalLink.
import type { SupabaseClient } from '@supabase/supabase-js';
import { ENVS, type Env } from './admin';
import { searchAddressNow } from './maps';
import { withDemo, loadPlaces, placeIndex, placeKey, list } from './places';

// ---------- Event types ----------
// events.category, same keys as the app. One list: a new type (for example
// a tunnel camp, once its migration is on both databases) is one line here.
// tint: the card's placeholder colour on the events list.
type Tint = 'coral' | 'slate' | 'amber' | 'green' | 'ink';
export const EVENT_TYPES: readonly { value: string; label: string; tint: Tint }[] = [
  { value: 'boogie', label: 'Boogie', tint: 'coral' },
  { value: 'skills_camp', label: 'Skills camp', tint: 'slate' },
  // 0211. Before it runs, saving this type fails on events_category_check (saveError).
  { value: 'tunnel_camp', label: 'Tunnel camp', tint: 'slate' },
  { value: 'competition', label: 'Competition', tint: 'amber' },
  { value: 'course', label: 'Course', tint: 'green' },
  { value: 'other', label: 'Other', tint: 'ink' },
];
export const typeOf = (value: string | null | undefined) => EVENT_TYPES.find((t) => t.value === value) ?? null;

export const DISCS = ['Freefly', 'Belly', 'Wingsuit', 'Angle', 'Speed', 'CRW', 'Canopy', 'Tunnel'];

// How the picture sits in the app's square frame (events.photo_fit, 0134).
export type Fit = 'top' | 'center' | 'bottom' | 'whole';
export const FITS: { value: Fit; label: string }[] = [
  { value: 'top', label: 'Top' }, { value: 'center', label: 'Middle' }, { value: 'bottom', label: 'Bottom' }, { value: 'whole', label: 'Whole' },
];
const readFit = (v: unknown): Fit | null => (v === 'top' || v === 'center' || v === 'bottom' || v === 'whole' ? v : null);

// Cover pictures: what the app accepts too, at most 8 MB.
const COVER_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const COVER_MAX = 8 * 1024 * 1024;
export const coverProblem = (f: File): string | null =>
  !COVER_TYPES.includes(f.type) ? 'Pick a JPEG, PNG or WebP picture.' : f.size > COVER_MAX ? 'That picture is over 8 MB.' : null;

// ---------- Import sources ----------
// elfsight: an Elfsight "Event Calendar" widget. Its settings (events,
//   types, locations) come from the public endpoint the widget itself uses.
// page: any events page. The edge function reads it (no CORS needed) and
//   Claude lists the dated upcoming events. A new source is one line here.
// manual: events made in the portal ("New event"): source 'admin'.
export type Source = { id: string; label: string; short: string; organizer: string; page: string; skipTypes?: string[] }
  & ({ kind: 'elfsight'; widget: string } | { kind: 'page' } | { kind: 'manual' });
const MANUAL: Source = { kind: 'manual', id: 'admin', label: 'Created here', short: 'Arc', organizer: '', page: '' };
export const SOURCES: Source[] = [
  { kind: 'elfsight', id: 'swissskydive', label: 'Swiss Skydive calendar', short: 'Swiss Skydive', organizer: 'Swiss Skydive',
    page: 'https://home.swissskydive.org/eventskalendar', widget: '395c7aa7-b567-4849-8b41-3911faa0b3a3', skipTypes: ['Association'] },
  { kind: 'page', id: 'toratora', label: 'Tora Tora', short: 'Tora Tora', organizer: 'Tora Tora', page: 'https://www.toratora.eu/events/' },
  { kind: 'page', id: 'fly4life', label: 'Fly4Life', short: 'Fly4Life', organizer: 'Team Fly4Life', page: 'https://www.teamfly4life.com/events' },
  { kind: 'page', id: 'theapes', label: 'The Apes Freefly', short: 'The Apes Freefly', organizer: 'The Apes Freefly', page: 'https://www.theapesfreefly.com/eventos-y-experiencias/' },
  { kind: 'page', id: 'movingdays', label: 'Moving Days', short: 'Moving Days', organizer: 'Moving Days', page: 'https://movingdayscamp.com' },
];
// 'admin': made in the portal. 'arc': made in the app by an admin as Arc (0193).
const isArcSource = (source: string | null) => source === 'admin' || source === 'arc';
export const sourceName = (source: string) => SOURCES.find((s) => s.id === source)?.short ?? source;

// ---------- Small readers for untrusted JSON ----------
type Obj = Record<string, unknown>;
export const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? v as Obj : {});
export const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
export const txt = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
const optTxt = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);
// event_date is a text column: the form stores "2026-10-20", older app
// builds stored "12 Oct 2026" (the app still reads both, utils/events.ts
// parseEventDate). Both become the ISO day, anything else ''.
const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
export const isoDay = (v: unknown): string => {
  if (typeof v !== 'string') return '';
  const t = v.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  const m = t.match(/^(\d{1,2})\s+([A-Za-z]{3,})\s+(\d{4})$/);
  const mi = m ? MON.indexOf(m[2].slice(0, 3).toLowerCase()) : -1;
  if (!m || mi < 0 || +m[1] < 1 || +m[1] > 31) return '';
  return `${m[3]}-${String(mi + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
};

// ---------- Events in Arc ----------
export type EventRow = {
  id: string; title: string; event_date: string; end_date: string | null; place: string; dz_name: string | null;
  organizer_id: string; organizer_name: string; photo_path: string | null; photo_fit: Fit | null;
  description: string; discs: string[]; website: string | null; visibility: string; category: string | null;
  price: string | null; min_jumps: number | null; source: string | null; source_id: string | null;
  // event_attendees(count): null when it could not be read.
  going: number | null;
};

function readEvent(raw: unknown): EventRow | null {
  const r = obj(raw);
  const id = txt(r.id);
  if (!id) return null;
  const count = obj(arr(r.event_attendees)[0]).count;
  return {
    id, title: txt(r.title), event_date: isoDay(r.event_date), end_date: isoDay(r.end_date) || null,
    place: txt(r.place), dz_name: optTxt(r.dz_name), organizer_id: txt(r.organizer_id), organizer_name: txt(r.organizer_name),
    photo_path: optTxt(r.photo_path), photo_fit: readFit(r.photo_fit), description: txt(r.description),
    discs: arr(r.discs).filter((d): d is string => typeof d === 'string'), website: optTxt(r.website),
    visibility: txt(r.visibility) || 'public', category: optTxt(r.category), price: optTxt(r.price),
    min_jumps: typeof r.min_jumps === 'number' ? r.min_jumps : null,
    source: optTxt(r.source), source_id: optTxt(r.source_id),
    going: typeof count === 'number' ? count : null,
  };
}

const EVENT_COLUMNS = '*, event_attendees(count)';

// Every event the admin can see, oldest first, with the "going" count. If
// the count cannot be read (embedding refused), the list loads without it.
export async function loadEvents(sb: SupabaseClient): Promise<EventRow[] | { error: string }> {
  // Sorted here, not by the database: event_date is text, and older
  // "12 Oct 2026" values would sort by their day number there.
  const read = (data: unknown) => arr(data).map(readEvent).filter((e): e is EventRow => !!e)
    .sort((a, b) => (a.event_date || '9999').localeCompare(b.event_date || '9999'));
  const res = await sb.from('events').select(EVENT_COLUMNS).order('event_date', { ascending: true });
  if (!res.error) return read(res.data);
  console.warn('Going counts not loaded, the list shows none:', res.error.message);
  const plain = await sb.from('events').select('*').order('event_date', { ascending: true });
  return plain.error ? { error: plain.error.message } : read(plain.data);
}

// One event by id, with the "going" count when it can be read. Null: not there (or not visible).
export async function loadEvent(sb: SupabaseClient, id: string): Promise<EventRow | null | { error: string }> {
  const res = await sb.from('events').select(EVENT_COLUMNS).eq('id', id).maybeSingle();
  if (!res.error) return readEvent(res.data);
  // Not a uuid (a cut-off or hand-typed link): no such event, nothing to retry.
  if (res.error.code === '22P02') return null;
  console.warn('Going count not loaded:', res.error.message);
  const plain = await sb.from('events').select('*').eq('id', id).maybeSingle();
  return plain.error ? { error: plain.error.message } : readEvent(plain.data);
}

// Who made it, as the list and the editor say it.
export function originOf(e: EventRow, myId: string): { label: string; arc: boolean; app: boolean } {
  if (isArcSource(e.source) || (!e.source && e.organizer_id === myId)) return { label: 'By Arc', arc: true, app: false };
  if (e.source) return { label: `Imported · ${sourceName(e.source)}`, arc: false, app: false };
  return { label: `By ${e.organizer_name || 'a jumper'}`, arc: false, app: true };
}

// ---------- Dates ----------
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const day = (iso: string) => new Date(`${iso}T12:00:00`);
export const isPast = (e: { event_date: string; end_date: string | null }, from = today()) => (e.end_date ?? e.event_date) < from;
// "25 Dec 2026"
export const fullDate = (iso: string) => (iso ? day(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
// "25 to 31 Dec", "27 Dec to 6 Jan", "5 Mar". The year only when it is not this year.
export function dateRange(start: string, end: string | null): string {
  if (!start) return 'No date';
  const s = day(start);
  const thisYear = new Date().getFullYear();
  const opts = (d: Date): Intl.DateTimeFormatOptions => ({ day: 'numeric', month: 'short', ...(d.getFullYear() !== thisYear ? { year: 'numeric' } : {}) });
  if (!end || end === start) return s.toLocaleDateString('en-GB', opts(s));
  const e = day(end);
  if (s.getFullYear() === e.getFullYear() && s.getMonth() === e.getMonth()) return `${s.getDate()} to ${e.toLocaleDateString('en-GB', opts(e))}`;
  return `${s.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(s.getFullYear() !== e.getFullYear() ? { year: 'numeric' } : {}) })} to ${e.toLocaleDateString('en-GB', opts(e))}`;
}
// "DEC" and "25" for the date chip.
export function dateChip(iso: string): { month: string; day: string } {
  if (!iso) return { month: '', day: '?' };
  const d = day(iso);
  return { month: d.toLocaleDateString('en-GB', { month: 'short' }).toUpperCase(), day: String(d.getDate()) };
}
// Number of days, both ends counted ("7 days").
export function dayCount(start: string, end: string | null): number {
  if (!start) return 0;
  if (!end) return 1;
  return Math.round((day(end).getTime() - day(start).getTime()) / 86400000) + 1;
}

// ---------- Pictures ----------
// event-photos is a public bucket: the picture's URL. Demo paths start with "/".
export const eventPhotoUrl = (env: Env, path: string) =>
  path.startsWith('/') || path.startsWith('blob:') ? path : `${ENVS[env].url}/storage/v1/object/public/event-photos/${path.split('/').map(encodeURIComponent).join('/')}`;

// ---------- Places on Arc ----------
export type Place = { name: string; kind: 'dz' | 'tunnel'; lat: number | null; lng: number | null; website: string | null; former_names: string[] };

export async function loadEventPlaces(sb: SupabaseClient): Promise<Place[] | { error: string }> {
  const res = await loadPlaces(sb, 'name, lat, lng, website, former_names');
  if ('error' in res) return res;
  const n = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : null);
  return res.places.filter((p) => p.name).map((p) => ({
    name: p.name, kind: p.kind, lat: n(p.lat), lng: n(p.lng), website: optTxt(p.website), former_names: list(p.former_names),
  }));
}

// The Arc place an event is at: its dz_name, else the start of `place`
// ("Windwerk Winterthur, Industriestrasse 1"). Matched by placeKey, so case,
// accents and former names find it too. Null: free text only.
const indexes = new WeakMap<Place[], Map<string, Place>>();
export function placeOfEvent(e: EventRow, places: Place[]): Place | null {
  let index = indexes.get(places);
  if (!index) { index = placeIndex(places); indexes.set(places, index); }
  const at = (name: string | null) => (name ? index.get(placeKey(name)) ?? null : null);
  return at(e.dz_name) ?? at(e.place) ?? at(e.place.split(',')[0]);
}
// What the list shows as the place: the Arc place, else the first part of the text.
export const placeLabel = (e: EventRow) => e.dz_name ?? e.place.split(',')[0].trim();

// Accents, case and filler words don't count when comparing names.
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/\b(skydive|skydiving|paraclub|para|centro|dropzone|indoor|flugplatz|fallschirm\w*)\b/g, ' ')
  .replace(/[^a-z0-9]+/g, ' ').trim();
export const hostOf = (u: string | null | undefined) => {
  if (!u) return '';
  try { return new URL(u.startsWith('http') ? u : `https://${u}`).hostname.replace(/^www\./, ''); } catch { return ''; }
};
export const fold = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

// ---------- Address lookup ----------
// Address to pin (Nominatim: one lookup at a time, about 1 per second, each
// address once). The dev preview swaps in a fake (setGeocoder).
type Pin = { lat: number; lng: number };
let lookup = async (address: string): Promise<Pin | null> => {
  const [g] = await searchAddressNow(address);
  return g ? { lat: g.lat, lng: g.lng } : null;
};
let pause = 1100;
export function setGeocoder(fn: (address: string) => Promise<Pin | null>) { lookup = fn; pause = 0; }
const geoCache = new Map<string, Promise<Pin | null>>();
let geoQueue: Promise<unknown> = Promise.resolve();
export function geocode(address: string): Promise<Pin | null> {
  const k = address.trim().toLowerCase();
  if (!k) return Promise.resolve(null);
  let run = geoCache.get(k);
  if (!run) {
    run = geoQueue.then(async () => {
      try { return await lookup(address); } catch (e) {
        console.warn('Address lookup failed', e);
        geoCache.delete(k); // try again next time
        return null;
      } finally { await new Promise((r) => setTimeout(r, pause)); }
    });
    geoQueue = run;
    geoCache.set(k, run);
  }
  return run;
}
function kmBetween(a: Pin, b: Pin) {
  const r = Math.PI / 180, x = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
}
export function nearestPlace(places: Place[], at: Pin): { place: Place; km: number } | null {
  let best: { place: Place; km: number } | null = null;
  for (const p of places) {
    if (p.lat == null || p.lng == null) continue;
    const km = kmBetween(at, { lat: p.lat, lng: p.lng });
    if (!best || km < best.km) best = { place: p, km };
  }
  return best;
}

// ---------- Draft: one event being made, imported or edited ----------
export type Draft = {
  src: Source; id: string; // events.source + source_id
  title: string; start: string; end: string | null;
  type: string; // the source's own type label (the Swiss calendar has them)
  locName: string; locAddress: string; locWebsite: string; // where the source says it is
  description: string; image: string | null; link: string | null; price: string;
  organizer: string; arcPlace: string; address: string; discs: string[]; category: string; fit: Fit | null; minJumps: string;
  file?: File; // a picture picked here (uploaded on save)
  // An event already in Arc: its id, whether it's ours (RLS: only the
  // organiser can change it), its picture in storage.
  editId?: string; mine?: boolean; photoPath?: string | null;
};

// Website domain first (most reliable), then the name, then the town in the address.
export function matchPlace(places: Place[], it: Pick<Draft, 'locName' | 'locAddress' | 'locWebsite'>): Place | null {
  const h = hostOf(it.locWebsite);
  if (h) { const byHost = places.find((p) => hostOf(p.website) === h); if (byHost) return byHost; }
  const n = norm(it.locName);
  if (n) {
    const byName = places.find((p) => { const pn = norm(p.name); return !!pn && (pn === n || pn.includes(n) || n.includes(pn)); });
    if (byName) return byName;
  }
  const town = norm(it.locAddress.replace(/^.*\b\d{4}\s+/, ''));
  return town ? places.find((p) => norm(p.name).split(' ').includes(town)) ?? null : null;
}

function guessCategory(it: { type: string; title: string }): string {
  const t = `${it.type} ${it.title}`.toLowerCase();
  if (/competition|championship|meisterschaft|world cup|\bcup\b|nationals|\bwm\b|\bsm\b/.test(t)) return 'competition';
  if (/boogie|festival|fest\b/.test(t)) return 'boogie';
  // A class (0185): masterclass, course, Kurs. Camps stay skills camps.
  if (/masterclass|course|kurs\b|ausbildung|lehrgang/.test(t)) return 'course';
  // Tunnel / indoor with camp, clinic, coaching or training (0211), before skills camps.
  if (/tunnel|indoor/.test(t) && /camp|clinic|coach|training/.test(t)) return 'tunnel_camp';
  if (/camp|skill|clinic|coach|training|week|invitational|experience/.test(t)) return 'skills_camp';
  return '';
}

function guessDiscs(it: { title: string; description: string }, place: Place | null): string[] {
  const t = `${it.title} ${it.description}`.toLowerCase();
  const out = new Set<string>();
  if (place?.kind === 'tunnel' || /\bindoor\b|tunnel/.test(t)) out.add('Tunnel');
  if (/freefly/.test(t)) out.add('Freefly');
  if (/\bbelly\b|\bfs\b|formation/.test(t)) out.add('Belly');
  if (/wingsuit|\bws\b/.test(t)) out.add('Wingsuit');
  if (/\bangle\b|tracking/.test(t)) out.add('Angle');
  if (/\bspeed\b/.test(t)) out.add('Speed');
  if (/\bcrw\b|canopy formation/.test(t)) out.add('CRW');
  if (/accuracy|swoop|canopy piloting/.test(t)) out.add('Canopy');
  return DISCS.filter((d) => out.has(d));
}

// What a source found, with the guesses filled in (place, address, type,
// disciplines, organiser). The admin checks them before importing.
export type Found = Pick<Draft, 'src' | 'id' | 'title' | 'start' | 'end' | 'type' | 'locName' | 'locAddress' | 'locWebsite' | 'description' | 'image' | 'link' | 'price'>;
export function draftFrom(f: Found, places: Place[]): Draft {
  const place = matchPlace(places, f);
  return {
    ...f,
    organizer: f.src.organizer,
    arcPlace: place?.name ?? (f.locAddress ? f.locName : ''),
    address: place ? f.locAddress : f.locAddress || f.locName,
    discs: guessDiscs(f, place),
    category: guessCategory(f),
    fit: null, minJumps: '',
  };
}

export function emptyDraft(): Draft {
  return {
    src: MANUAL, id: crypto.randomUUID(), title: '', start: '', end: null, type: '',
    locName: '', locAddress: '', locWebsite: '', description: '', image: null, link: null, price: '',
    organizer: '', arcPlace: '', address: '', discs: [], category: '', fit: null, minJumps: '',
  };
}

// An event in Arc, opened for editing: the place and the address come
// apart again from `place` ("Dropzone, address").
export function draftOfEvent(e: EventRow, places: Place[], env: Env, myId: string): Draft {
  const p = placeOfEvent(e, places);
  const address = p ? e.place.slice(p.name.length).replace(/^[\s,·]+/, '') : '';
  return {
    src: { ...MANUAL, id: e.source ?? 'admin' }, id: e.source_id ?? e.id,
    title: e.title, start: e.event_date, end: e.end_date, type: '',
    locName: '', locAddress: '', locWebsite: '',
    description: e.description, image: e.photo_path ? eventPhotoUrl(env, e.photo_path) : null, link: e.website,
    price: e.price ?? '', organizer: e.organizer_name, arcPlace: p?.name ?? e.place, address,
    discs: e.discs, category: e.category ?? '', fit: e.photo_fit ?? (e.photo_path ? 'center' : null),
    minJumps: e.min_jumps != null ? String(e.min_jumps) : '',
    editId: e.id, mine: e.organizer_id === myId, photoPath: e.photo_path,
  };
}

// ---------- Checks and saving ----------
export type DraftErrors = Partial<Record<'title' | 'start' | 'end' | 'organizer' | 'place' | 'minJumps', string>>;
export function checkDraft(it: Draft): DraftErrors {
  const e: DraftErrors = {};
  if (!it.title.trim()) e.title = 'Add a title.';
  if (!it.start) e.start = 'Add the first day.';
  if (it.end && it.start && it.end < it.start) e.end = 'The last day is before the first.';
  if (!it.organizer.trim()) e.organizer = 'Who organises it?';
  if (!it.arcPlace.trim() && !it.address.trim()) e.place = 'Where is it? A dropzone, a tunnel or an address.';
  if (it.minJumps.trim() && !/^\d{1,6}$/.test(it.minJumps.trim())) e.minJumps = 'A whole number, e.g. 50.';
  return e;
}

// The cover picture goes into event-photos under the admin's own folder,
// like a photo picked in the app. A picture from a source is fetched first.
async function uploadCover(sb: SupabaseClient, it: Draft): Promise<string> {
  let blob: Blob;
  if (it.file) blob = it.file;
  else {
    if (!it.image) throw new Error('No picture to copy.');
    const res = await fetch(it.image);
    if (!res.ok) throw new Error(`The picture did not load (${res.status}).`);
    blob = await res.blob();
  }
  // A picked file was checked when picked (coverProblem). A source's picture
  // keeps its own type: the bucket allows jpeg, png, webp, heic and gif (0206).
  const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
  const { data: { user } } = await sb.auth.getUser();
  if (!user) throw new Error('Signed out. Sign in again.');
  const safe = (s: string) => s.replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 80);
  const path = `${user.id}/import-${safe(it.src.id)}-${safe(it.id)}.${ext}`;
  const { error } = await sb.storage.from('event-photos').upload(path, blob, { contentType: blob.type || 'image/jpeg', upsert: true });
  if (error) throw new Error(`Picture not uploaded: ${error.message}`);
  return path;
}

// A database without 0211 (PROD until it runs) rejects the new type on its
// check constraint: say that instead of the raw Postgres message.
function saveError(message: string): Error {
  return new Error(message.includes('events_category_check') ? 'Tunnel camp needs database update 0211.' : message);
}

// Creates (admin_import_event) or updates (own event) one event. Returns a
// note when it saved without the picture.
export async function saveDraft(sb: SupabaseClient, it: Draft, places: Place[]): Promise<{ id: string | null; note: string | null }> {
  const isEdit = !!it.editId;
  const p = places.find((x) => x.name === it.arcPlace.trim()) ?? null;
  const dzText = p?.name ?? it.arcPlace.trim();
  const address = it.address.trim();
  const pin = address ? await geocode(address) : null;
  // An event in Arc keeps its picture unless a new one was picked. A picture
  // that fails to copy does not stop the save: it is said in the note.
  let photo_path: string | null = isEdit ? it.photoPath ?? null : null;
  let note: string | null = null;
  if (it.file || (!isEdit && it.image)) {
    try { photo_path = await uploadCover(sb, it); } catch (e) {
      note = e instanceof Error ? e.message : 'The picture was not saved.';
    }
  }
  const minJumps = it.minJumps.trim() ? Number(it.minJumps.trim()) : null;
  const data = {
    organizer_name: it.organizer.trim(),
    title: it.title.trim(), event_date: it.start, end_date: it.end && it.end !== it.start ? it.end : null,
    // Arc shows `place`: the dropzone, then the address (if any).
    place: address.toLowerCase().startsWith(dzText.toLowerCase()) ? address : [dzText, address].filter(Boolean).join(', '),
    // The app finds a place's events by dz_name, for tunnels too
    // (ARC/utils/events.ts loadEventsAt), so every Arc place sets it.
    dz_name: p?.name ?? null,
    lat: pin?.lat ?? p?.lat ?? null, lng: pin?.lng ?? p?.lng ?? null, photo_path,
    description: it.description.trim(), discs: it.discs, website: it.link?.trim() || null,
    category: it.category || null,
    price: it.price.trim() || null,
    photo_fit: photo_path ? it.fit ?? null : null,
    min_jumps: minJumps,
  };
  if (it.editId) {
    const { error } = await sb.from('events').update({ ...data, updated_at: new Date().toISOString() }).eq('id', it.editId);
    if (error) throw saveError(error.message);
    return { id: it.editId, note };
  }
  const { data: id, error } = await sb.rpc('admin_import_event', { p_data: { ...data, source: it.src.id, source_id: it.id } });
  if (error) throw saveError(error.message);
  return { id: typeof id === 'string' ? id : null, note };
}

// ---------- Links ----------
export const eventsUrl = () => withDemo('/admin/events');
export const newEventUrl = () => withDemo('/admin/events/new');
export const editEventUrl = (id: string) => withDemo(`/admin/events/edit?id=${encodeURIComponent(id)}`);
export const importUrl = () => withDemo('/admin/events/import');
