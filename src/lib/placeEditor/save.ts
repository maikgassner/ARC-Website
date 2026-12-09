// Checking, saving, renaming, switching kind, deleting and leaving. (/admin/places/edit, see state.ts)
import { toast } from '../admin';
import { FIELDS, SHARED_KEYS, parseNumberText, FT_PER_M, parseSeason, textOf, num, list, townOf, withDemo, type Kind, type Values } from '../places';
import { S, view, root, client, cur, msg, snapshot, dirty, byKey, discard, homeLine, type Editing } from './state';
import { NOT_A_NUMBER, isNumberField } from './form';
import { reloadAndOpen } from './open';
import { addGalleryPhotos } from './photos';

export function leave() {
  if (dirty() && !confirm('Discard your changes?')) return;
  discard();
  S.ed = null;
  location.href = withDemo('/admin/places');
}

// New place: switching keeps whatever both forms share. Saved place: it is
// converted (admin_convert_location, 0115 moves the shared fields, photos
// and reviews; it refuses while logbooks, favourites, home DZs, events or
// posts use the name). Kind-specific fields are filled in afterwards.
export async function switchKind(kind: Kind) {
  const e = cur();
  if (kind === e.kind) return;
  if (!e.original) {
    const v = e.values;
    const kept: Values = {};
    for (const k of SHARED_KEYS) if (v[k] !== undefined) kept[k] = v[k];
    if (kind === 'dz' && textOf(v._country)) kept.country = v._country;
    if (kind === 'tunnel' && (textOf(v._city) || textOf(v._country))) kept.location = [textOf(v._city), textOf(v._country)].filter(Boolean).join(', ');
    if (kind === 'dz') kept.season_text = '';
    S.ed = { ...e, kind, values: kept, initial: snapshot({ _showHours: kept._showHours ?? false }) };
    S.errors = {};
    view.render();
    return;
  }
  const converted = await convert(e, kind);
  if (!converted) view.paintHead(); // put the switch back
}

export async function convert(e: Editing, target: Kind): Promise<boolean> {
  const original = e.original;
  if (!original) return false;
  if (dirty() && !confirm('Your unsaved changes will be lost. Continue?')) return false;
  let where: string | null = null;
  if (target === 'tunnel') {
    const guess = [townOf(textOf(e.values.address)), textOf(e.values.country)].filter(Boolean).join(', ');
    where = prompt(`“${original}” becomes a wind tunnel. Its location (town, country):`, guess);
    if (where === null) return false;
  } else if (!confirm(`“${original}” becomes a dropzone. Tunnel details (size, prices) don't carry over. Continue?`)) return false;
  const { data, error } = await client().rpc('admin_convert_location', { p_kind: e.kind, p_name: original, p_location: where });
  if (error) { toast(`Not converted: ${error.message}`); return false; }
  toast(`${original} is now a ${target === 'dz' ? 'dropzone' : 'wind tunnel'} · ${String(data ?? '')}`);
  discard();
  S.ed = null;
  await reloadAndOpen(target, original);
  return true;
}

// Mostly for cleaning up bulk imports (/admin/import). Photos, suggestions
// and reviews of the place go with it (admin_delete_location, 0094).
export async function deletePlace() {
  const e = cur();
  const original = e.original;
  if (!original) return;
  const home = homeLine(original);
  if (!confirm(`Delete “${original}” with its photos, reviews and suggestions? This can’t be undone.${home ? ` ${home}.` : ''}`)) return;
  const { error } = await client().rpc('admin_delete_location', { p_kind: e.kind, p_name: original });
  if (error) { toast(`Not deleted: ${error.message}`); return; }
  discard();
  S.ed = null;
  toast(`Deleted · ${original}`);
  location.href = withDemo('/admin/places');
}

// ---------- Validation ----------
export function validate(): Record<string, string> {
  const { kind, original, values: v } = cur();
  const out: Record<string, string> = {};
  for (const [k, x] of Object.entries(v)) if (typeof x === 'string' && parseNumberText(x) === undefined && isNumberField(kind, k)) out[k] = NOT_A_NUMBER;
  const name = textOf(v.name).trim();
  if (!name) out.name = 'Give the place a name.';
  else if (name !== original && S.places.some((p) => p.kind === kind && p.name !== original && p.name.toLowerCase() === name.toLowerCase()))
    out.name = `“${name}” already exists. Open it from the list instead.`;
  else if (S.places.some((p) => p.kind !== kind && p.name.toLowerCase() === name.toLowerCase()))
    out.name = `A ${kind === 'dz' ? 'tunnel' : 'dropzone'} is already called “${name}”. Give this one its own name (e.g. the tunnel’s brand).`;
  if (v.lat == null || v.lng == null) out.address = 'Pick an address from the suggestions so the pin can be placed.';
  if (kind === 'dz' && !textOf(v.country).trim()) out.country = 'Country is required. Pick an address or type it.';
  if (kind === 'tunnel' && !textOf(v.location).trim()) out.location = 'Location is required, e.g. “Winterthur, Switzerland”.';
  const alt = num(v.altitude_m);
  if (kind === 'dz' && alt != null && (alt < 300 || alt > 8000)) out.altitude_m = 'Exit altitude in metres, e.g. 4000.';
  if (kind === 'dz' && parseSeason(textOf(v.season_text)) === null) out.season_text = 'Write it like “1 Apr – 31 Oct”, or leave it empty if it’s open all year.';
  const price = num(v.guest_ticket_price);
  if (kind === 'dz' && price != null && price < 0) out.guest_ticket_price = 'Can’t be negative.';
  if (kind === 'dz' && price != null && !textOf(v.currency).trim()) out.currency = 'Which currency is the ticket price in?';
  const ic = textOf(v.icao).trim();
  if (kind === 'dz' && ic && !/^[a-z0-9]{3,4}$/i.test(ic)) out.icao = '3 to 4 letters or digits, e.g. LOIH.';
  const hu = textOf(v.hours_url).trim();
  if (hu && (/\s/.test(hu) || !/^(https?:\/\/)?[^/]+\.[a-z]{2,}/i.test(hu))) out.hours_url = 'That doesn’t look like a web address.';
  for (const k of ['price_no_coach_regular', 'price_no_coach_off', 'price_coach_regular', 'price_coach_off']) {
    const p = num(v[k]);
    if (kind === 'tunnel' && p != null && p < 0) out[k] = 'Can’t be negative.';
  }
  return out;
}

export function showErrors(found: Record<string, string>) {
  S.errors = found;
  let first: HTMLElement | null = null;
  for (const [key, text] of Object.entries(found)) {
    const wrap = byKey(key);
    if (!wrap) continue;
    wrap.querySelector('.a-field')?.classList.add('invalid');
    const p = wrap.querySelector<HTMLElement>('.a-field-error');
    if (p) { p.hidden = false; p.textContent = text; }
    first ??= wrap;
  }
  if (first) {
    first.scrollIntoView({ behavior: 'smooth', block: 'center' });
    first.querySelector<HTMLElement>('input, textarea, select')?.focus({ preventScroll: true });
  }
  const n = Object.keys(found).length;
  toast(`Please fix ${n} ${n === 1 ? 'field' : 'fields'}`);
}

// ---------- Save ----------
export function payloadOf(e: Editing): Values {
  const { kind, values } = e;
  const payload: Values = {};
  for (const f of FIELDS[kind]) {
    if (f.key === 'altitude_m' || f.key === 'season_text' || (f.key === 'address' && kind === 'tunnel')) continue;
    let v = values[f.key];
    if (typeof v === 'string') v = v.trim() || null;
    payload[f.key] = v ?? (f.type === 'chips' ? [] : null);
  }
  if (kind === 'dz') {
    const m = num(values.altitude_m);
    payload.altitude_ft = m == null ? null : m === values._alt_m0 ? values.altitude_ft : Math.round(m * FT_PER_M);
    payload.webcams = list(values.webcams);
    payload.season = parseSeason(textOf(values.season_text)) || null;
  }
  const hu = textOf(payload.hours_url);
  if (hu && !/^https?:\/\//i.test(hu)) payload.hours_url = `https://${hu}`;
  if (payload.icao) payload.icao = textOf(payload.icao).toUpperCase();
  if (!values._showHours) payload.hours = null;
  payload.lat = values.lat;
  payload.lng = values.lng;
  payload.avatar_path = values.avatar_path ?? null;
  return payload;
}

export async function saveNow() {
  if (!S.ed || S.saving) return;
  const found = validate();
  if (Object.keys(found).length) { showErrors(found); return; }
  const e = S.ed;
  const { kind, original } = e;
  const payload = payloadOf(e);
  const newName = textOf(payload.name);
  const btn = root().querySelector<HTMLButtonElement>('[data-save]');
  const busy = (on: boolean) => { S.saving = on; if (btn) btn.disabled = on; };
  busy(true);
  // Rename first (admin_rename_location, 0095: moves photos, reviews,
  // favourites… to the new name), then save the fields under the new name.
  let target = original;
  if (original && newName && newName !== original) {
    const home = homeLine(original);
    if (!confirm(`Rename “${original}” to “${newName}”? Photos, reviews, favourites and home DZs move along. Logbook entries keep the old name.${home ? ` ${home}.` : ''}`)) { busy(false); return; }
    const ren = await client().rpc('admin_rename_location', { p_kind: kind, p_old: original, p_new: newName });
    if (ren.error) {
      busy(false);
      if (ren.error.message.includes('duplicate key')) { showErrors({ name: `“${newName}” already exists.` }); return; }
      if (ren.error.message.includes('Could not find the function')) { toast('Renaming needs migration 0095 in this database first.'); return; }
      toast(`Not renamed: ${ren.error.message}`);
      return;
    }
    target = String(ren.data ?? newName);
    e.original = target;
  }
  const { data, error } = await client().rpc('admin_save_location', { p_kind: kind, p_original_name: target, p_data: payload });
  if (error) {
    busy(false);
    if (error.message.includes('duplicate key')) { showErrors({ name: `“${newName}” already exists.` }); return; }
    if (error.message.includes('Name is required')) { showErrors({ name: 'Give the place a name.' }); return; }
    toast(`Not saved: ${error.message}`);
    return;
  }
  const saved = String(data ?? newName);

  // New place: now that it exists, upload the photos that were waiting.
  const waiting = e.pending;
  if (!original && waiting.length) {
    e.original = saved;
    toast(`Saved. Uploading ${waiting.length} ${waiting.length === 1 ? 'photo' : 'photos'}…`);
    try { await addGalleryPhotos(waiting.map((p) => p.file)); }
    catch (err) { toast(`Saved, but the photo upload failed: ${msg(err)}`); }
  }
  discard();
  busy(false);
  S.ed = null;
  toast(`Saved · ${saved}`);
  await reloadAndOpen(kind, saved);
}
