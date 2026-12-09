// Loading the places and opening one in the editor. (/admin/places/edit, see state.ts)
import { errorText, isMissingFunction } from '../admin';
import { pageHeader, button, emptyState, errorState } from '../adminUi';
import { loadPlaces, seasonText, textOf, num, metres, editUrl, withDemo, type Kind, type Values, type PlaceRow } from '../places';
import { S, view, root, client, snapshot, discard } from './state';
import { loadGallery } from './photos';

// ---------- Open, switch, leave ----------
export async function openPlace(kind: Kind, place: PlaceRow | null) {
  const values: Values = place ? { ...place } : {};
  const ft = num(values.altitude_ft);
  if (kind === 'dz' && ft != null) {
    values.altitude_m = metres(ft);
    values._alt_m0 = values.altitude_m; // unchanged metres: keep the exact feet value
  }
  if (kind === 'dz') values.season_text = seasonText(values.season);
  values._showHours = !!textOf(values.hours).trim();
  discard();
  S.ed = { kind, original: place?.name ?? null, values, initial: snapshot(values), gallery: [], pending: [] };
  S.fromWeb.clear();
  S.errors = {};
  S.fillStatus = '';
  S.homeCount = null;
  if (place) await loadGallery();
  view.render();
  window.scrollTo({ top: 0 });
  if (place && kind === 'dz') void loadHomeCount(place.name);
}

export async function loadHomeCount(name: string) {
  const { data, error } = await client().rpc('admin_place_home_count', { p_kind: 'dz', p_name: name });
  if (error) {
    if (!isMissingFunction(error, 'admin_place_home_count')) console.warn('Home DZ count not loaded:', error.message);
    return;
  }
  const n = Number(data);
  if (!S.ed || S.ed.kind !== 'dz' || S.ed.original !== name || !Number.isFinite(n)) return;
  S.homeCount = { name, n };
  view.paintHead();
}

export async function reloadAndOpen(kind: Kind, name: string) {
  const res = await loadPlaces(client());
  if ('error' in res) { root().replaceChildren(errorState({ message: errorText(res.error), onRetry: () => void reloadAndOpen(kind, name) })); return; }
  S.places = res.places;
  const p = S.places.find((x) => x.kind === kind && x.name === name);
  if (!p) { showMissing(name); return; }
  history.replaceState(null, '', editUrl(p));
  await openPlace(kind, p);
}


// ---------- Load ----------
export function showMissing(name: string) {
  document.title = 'Place not found · Arc admin';
  root().replaceChildren(
    pageHeader({ title: 'Place not found', back: { href: withDemo('/admin/places'), label: 'Places' } }),
    emptyState({ title: `No place called “${name}”`, text: 'It may have been renamed or deleted. Find it in the list.', action: button({ label: 'All places', kind: 'secondary', href: withDemo('/admin/places') }) }));
}
