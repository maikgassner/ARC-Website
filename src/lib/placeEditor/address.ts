// Address → pin, country, currency. Suggestions while typing, Google Maps links and "lat, lng". (/admin/places/edit, see state.ts)
import { el, toast } from '../admin';
import { externalLink, fieldTile } from '../adminUi';
import { parseCoords, placeFromMapsUrl, isShortMapsLink, urlIn, cityOf, formatAddress, searchAddress, searchAddressNow, reverseGeocode, type Geo } from '../maps';
import { CURRENCY_BY_COUNTRY, textOf, num, fnErrorText, type Field } from '../places';
import { S, view, client, cur } from './state';
import { clearError, setField, unflag } from './form';

// ---------- Address → pin, country, currency ----------
export function addressField(f: Field) {
  const vals = cur().values;
  const input = el('input', { type: 'text', value: textOf(vals.address), placeholder: f.placeholder ?? '', autocomplete: 'off', role: 'combobox', 'aria-autocomplete': 'list', 'aria-expanded': 'false' });
  const listBox = el('ul', { class: 'pe-ac-list', role: 'listbox', hidden: true });
  const pin = el('p', { class: 'a-hint pe-pin' });
  let results: Geo[] = [];
  let active = -1;
  let timer: number | undefined;
  let seq = 0;

  const paintPin = () => {
    const lat = num(vals.lat), lng = num(vals.lng);
    if (lat == null || lng == null) {
      pin.replaceChildren('No pin yet. Pick an address from the suggestions, or paste a Google Maps link or “lat, lng”.');
      return;
    }
    pin.replaceChildren(
      'Pin set ·',
      externalLink('Check on map', `https://www.google.com/maps?q=${lat},${lng}`),
      '·',
      el('button', {
        type: 'button', class: 'pe-linkbtn', textContent: 'Remove pin',
        // Clears the position only. Pick an address or paste a Google Maps
        // link or "lat, lng" to set the new one (saving needs a pin).
        onclick: () => { vals.lat = null; vals.lng = null; vals.address = ''; input.value = ''; view.touch(); paintPin(); input.focus(); },
      }));
  };
  const showList = (show: boolean) => { listBox.hidden = !show; input.setAttribute('aria-expanded', String(show)); };
  const choose = (g: Geo) => {
    vals.lat = +g.lat.toFixed(6);
    vals.lng = +g.lng.toFixed(6);
    vals._country = g.p.country ?? '';
    vals._city = cityOf(g.p);
    const text = formatAddress(g.p);
    input.value = text;
    vals.address = text;
    if (cur().kind === 'dz') { if (g.p.country) setField('country', String(g.p.country)); }
    else setField('location', [textOf(vals._city), textOf(vals._country)].filter(Boolean).join(', '));
    const currency = CURRENCY_BY_COUNTRY[String(g.p.countrycode ?? '').toUpperCase()];
    if (currency && !textOf(vals.currency)) setField('currency', currency);
    unflag('address');
    clearError('address');
    showList(false);
    paintPin();
    view.touch();
  };
  const paintList = () => {
    showList(results.length > 0);
    listBox.replaceChildren(...results.map((g, i) => {
      const p = g.p;
      const title = p.name || [p.street, p.housenumber].filter(Boolean).join(' ') || cityOf(p) || p.country;
      const sub = [p.name ? [p.street, p.housenumber].filter(Boolean).join(' ') : '', [p.postcode, cityOf(p)].filter(Boolean).join(' '), p.country].filter(Boolean).join(', ');
      return el('li', { role: 'option', 'aria-selected': String(i === active), onmousedown: (e: Event) => { e.preventDefault(); choose(g); } },
        el('strong', { textContent: String(title ?? '') }), sub && el('small', { textContent: sub }));
    }));
  };

  input.addEventListener('input', () => {
    vals.address = input.value;
    unflag('address');
    view.touch();
    clearTimeout(timer);
    const q = input.value.trim();
    const link = urlIn(q);
    if (link && isShortMapsLink(link)) { input.value = link; void useMapsLink(link); return; }
    if (link) { input.value = link; void useMapsUrl(link); return; }
    if (parseCoords(q)) { void useMapsUrl(q); return; }
    if (q.length < 3) { results = []; paintList(); return; }
    timer = window.setTimeout(async () => {
      const mine = ++seq;
      pin.textContent = 'Searching… (Enter searches right away)';
      try {
        const r = await searchAddress(q);
        if (mine === seq) { results = r; active = -1; paintList(); }
      } catch (e) {
        console.warn('Address search failed', e);
      }
      if (mine === seq) paintPin();
    }, 300);
  });
  // Pin from coordinates or a long Google Maps URL. The address text comes
  // from the reverse lookup. For a field in the middle of nowhere that may
  // be empty, so the place name from the link (or what Photon knows) is kept.
  async function useMapsUrl(url: string) {
    const coords = parseCoords(url);
    const place = placeFromMapsUrl(url);
    if (!coords) {
      if (place) { input.value = place; input.dispatchEvent(new Event('input')); return; } // search by name
      toast('No coordinates in that link. Try “Share → Copy link”, or paste “lat, lng”.');
      return;
    }
    // Pin right away (with the place name as address text). The street
    // address and country follow from the reverse lookup.
    choose({ lat: coords[0], lng: coords[1], p: {} });
    input.value = place || `${coords[0].toFixed(5)}, ${coords[1].toFixed(5)}`;
    vals.address = input.value;
    toast('Pin set from the link. Looking up the address…');
    const g = await reverseGeocode(coords[0], coords[1]).catch(() => null);
    if (vals.lat !== +coords[0].toFixed(6) || vals.lng !== +coords[1].toFixed(6)) return; // pin changed meanwhile
    if (!g) { toast('Pin set. No address found there, check the country.'); return; }
    choose({ ...g, lat: coords[0], lng: coords[1] });
    if (place && !textOf(vals.address).toLowerCase().includes(place.toLowerCase())) { input.value = `${place}, ${textOf(vals.address)}`; vals.address = input.value; }
    toast('Pin set from the link. Check the address text.');
  }
  // maps.app.goo.gl/… share links carry no coordinates. The edge function
  // follows the redirect (PROD only).
  async function useMapsLink(short: string) {
    toast('Opening the Google Maps link…');
    const { data, error } = await client().functions.invoke('admin-fill-from-website', { body: { url: short, mode: 'resolve' } });
    const resolved = (data as { url?: unknown } | null)?.url;
    if (error || typeof resolved !== 'string' || isShortMapsLink(resolved)) {
      const why = error ? await fnErrorText(error, 'no address came back') : 'no address came back';
      toast(`Could not open that link (${why}). Paste the address or “lat, lng” instead.`);
      return;
    }
    await useMapsUrl(resolved);
  }

  input.addEventListener('keydown', async (e) => {
    if (e.key === 'Enter' && (listBox.hidden || !results.length)) {
      e.preventDefault();
      const q = input.value.trim();
      if (q.length < 3 || urlIn(q)) return;
      const mine = ++seq;
      pin.textContent = 'Searching…';
      const r = await searchAddressNow(q).catch((err: unknown) => { console.warn('Address search failed', err); return [] as Geo[]; });
      if (mine !== seq) return;
      paintPin();
      results = r; active = -1; paintList();
      if (!r.length) toast('No address found. Try street, town and country.');
      return;
    }
    if (listBox.hidden || !results.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); active = (active + 1) % results.length; paintList(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); active = (active - 1 + results.length) % results.length; paintList(); }
    else if (e.key === 'Enter') { e.preventDefault(); choose(results[Math.max(0, active)]); }
    else if (e.key === 'Escape') { showList(false); }
  });
  input.addEventListener('blur', () => setTimeout(() => showList(false), 150));
  paintPin();
  const flagged = S.fromWeb.has('address');
  const t = fieldTile({ label: flagged ? `${f.label} · From website` : f.label, control: input, flagged });
  t.querySelector('.a-field-label')?.setAttribute('data-label', f.label);
  if (S.errors.address) t.classList.add('invalid');
  return el('div', { class: 'a-field-wrap', 'data-key': 'address' },
    el('div', { class: 'pe-ac' }, t, listBox),
    el('p', { class: 'a-field-error', role: 'alert', hidden: !S.errors.address, textContent: S.errors.address ?? '' }),
    pin);
}
