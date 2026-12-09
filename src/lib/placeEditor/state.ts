// The place editor's shared state (/admin/places/edit). The page
// (src/pages/admin/places/edit.astro) only composes; the parts live here:
//   state.ts    this state, the open place, change counting
//   form.ts     field tiles, values, errors, the amber "From website" flag
//   fields.ts   text, select, rich text and chip fields (address.ts, hours.ts)
//   logos.ts    profile photo (upload, find the logo on the website)
//   photos.ts   gallery and webcams
//   fill.ts     fill empty fields from the website
//   save.ts     check, save, rename, switch kind, delete, leave
//   open.ts     load the list, open a place
//   layout.ts   cards, header, checklist rail, save bar
// layout.ts fills in `view` (repaint after an edit), so the parts never
// import it and there are no import cycles.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Env } from '../admin';
import { formatNumber } from '../adminUi';
import { isEmpty, type Kind, type PlaceRow, type Values } from '../places';

export type Pending = { file: File; url: string };
export type Photo = { id: string | number; photo_path: string };
export type Editing = { kind: Kind; original: string | null; values: Values; initial: Values; gallery: Photo[]; pending: Pending[] };

export const S: {
  sb: SupabaseClient | null;
  env: Env;
  places: PlaceRow[];
  ed: Editing | null;
  errors: Record<string, string>;
  // Fields the website filled in this session: amber "· From website" until edited.
  fromWeb: Set<string>;
  fillStatus: string;
  saving: boolean;
  // How many profiles have this DZ as home DZ (admin_place_home_count, 0211).
  // A number only. null: not loaded, a tunnel, an error, or a database
  // without the function (PROD before 0211): then it is simply not shown.
  homeCount: { name: string; n: number } | null;
} = { sb: null, env: 'prod', places: [], ed: null, errors: {}, fromWeb: new Set(), fillStatus: '', saving: false, homeCount: null };

// Repaints owned by layout.ts.
export const view = {
  touch: () => {},
  paintHead: () => {},
  render: () => {},
};

export const root = () => document.querySelector('[data-editor]') as HTMLElement;
export const client = (): SupabaseClient => {
  if (!S.sb) throw new Error('Not signed in');
  return S.sb;
};
export const cur = (): Editing => {
  if (!S.ed) throw new Error('No place open');
  return S.ed;
};
export const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));
export const snapshot = (v: Values): Values => JSON.parse(JSON.stringify(v)) as Values;
const IGNORED = new Set(['_alt_m0', '_country', '_city']);

export function changedCount(): number {
  if (!S.ed) return 0;
  const { values, initial } = S.ed;
  const keys = new Set([...Object.keys(values), ...Object.keys(initial)].filter((k) => !IGNORED.has(k)));
  let n = 0;
  for (const k of keys) {
    const a = values[k], b = initial[k];
    if (isEmpty(a) && isEmpty(b)) continue;
    if (JSON.stringify(a) !== JSON.stringify(b)) n++;
  }
  return n + S.ed.pending.length;
}
export const dirty = () => changedCount() > 0;

export const byKey = (key: string) => root().querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`);

export function discard() {
  S.ed?.pending.forEach((p) => URL.revokeObjectURL(p.url));
  if (S.ed) S.ed.pending = [];
}

// "12 jumpers have it as home DZ", or '' (0, not loaded, another place).
export function homeLine(name: string | null): string {
  const h = S.homeCount;
  if (!h || !name || h.name !== name || S.ed?.kind !== 'dz' || h.n <= 0) return '';
  return `${formatNumber(h.n)} ${h.n === 1 ? 'jumper has' : 'jumpers have'} it as home DZ`;
}
