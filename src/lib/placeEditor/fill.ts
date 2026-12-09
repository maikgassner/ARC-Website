// Fill empty fields from the place's website (admin-fill-from-website). (/admin/places/edit, see state.ts)
import { el, toast } from '../admin';
import { card, button, fieldTile } from '../adminUi';
import { cityOf, searchAddress, searchAddressNow } from '../maps';
import { serializeHours, textOf, isEmpty, fnErrorText, readDraft, type Val, type Draft } from '../places';
import { S, view, client, cur } from './state';

// ---------- Fill from website ----------
// admin-fill-from-website reads the place's site and returns a draft
// (Claude). Only EMPTY fields are filled, so nothing typed is overwritten.
// The address goes through the same lookup as typing it (pin, country).
export function fillCard() {
  const vals = cur().values;
  const input = el('input', { type: 'url', value: textOf(vals.website), placeholder: 'https://…' });
  const status = el('p', { class: `pe-status${/^Could not|^Website tools/.test(S.fillStatus) ? ' err' : ''}`, textContent: S.fillStatus, role: 'status' });
  const btn = button({
    label: 'Fill empty fields',
    onClick: async () => {
      const url = input.value.trim();
      const say = (text: string, err = false) => { S.fillStatus = text; status.textContent = text; status.classList.toggle('err', err); };
      if (!url) { say('Paste the website address first.', true); input.focus(); return; }
      (btn as HTMLButtonElement).disabled = true;
      say('Reading the website… (10 to 30 seconds)');
      const { data, error } = await client().functions.invoke('admin-fill-from-website', { body: { url, kind: cur().kind } });
      (btn as HTMLButtonElement).disabled = false;
      const draft = readDraft((data as { draft?: unknown } | null)?.draft);
      if (error || !draft) { say(`Could not fill: ${error ? await fnErrorText(error, 'no draft came back') : 'No draft came back.'}`, true); return; }
      const pages = (data as { pages?: unknown }).pages;
      const pageCount = Array.isArray(pages) ? pages.length : 1;
      const n = await applyDraft(draft, url);
      const kind = cur().kind;
      const warn: Record<string, string> = {
        tandem_only: 'The site looks tandem only (nothing for fun jumpers). ',
        not_skydiving: 'This does not look like a dropzone or tunnel. ',
        wind_tunnel: kind === 'dz' ? 'The site looks like a wind tunnel. Switch the type? ' : '',
        dropzone: kind === 'tunnel' ? 'The site looks like a dropzone. Switch the type? ' : '',
      };
      S.fillStatus = `${warn[draft.category ?? ''] ?? ''}Filled ${n} ${n === 1 ? 'field' : 'fields'} from ${pageCount} ${pageCount === 1 ? 'page' : 'pages'}.${draft.notes ? ` Note: ${draft.notes}` : ''} Check the amber fields before saving.`;
      view.render();
      toast(`Filled ${n} ${n === 1 ? 'field' : 'fields'}. Please check them.`);
    },
  });
  return card({ title: 'Fill from website', sub: 'Reads home, contact, prices and info pages. Only fills empty fields.' },
    fieldTile({ label: 'Website', control: input }), btn, S.fillStatus && status);
}

export async function applyDraft(d: Draft, url: string): Promise<number> {
  const e = cur();
  const v = e.values;
  let n = 0;
  const put = (key: string, val: Val) => {
    if (isEmpty(val) || !isEmpty(v[key])) return;
    v[key] = val; S.fromWeb.add(key); n++;
  };
  if (!e.original) put('name', d.name);
  put('website', d.website || url);
  put('phone', d.phone);
  put('description', d.description);
  put('facilities', d.facilities);
  put('hours_url', d.hours_url);
  if (d.hours_per_day?.some((x) => x.trim()) && isEmpty(v.hours)) {
    v.hours = serializeHours(Array.from({ length: 7 }, (_, i) => d.hours_per_day?.[i] ?? ''));
    v._showHours = true; S.fromWeb.add('hours'); n++;
  }
  if (e.kind === 'dz') {
    put('altitude_m', d.altitude_m != null ? Math.round(d.altitude_m) : null);
    put('aircraft', d.aircraft?.length ? d.aircraft.join(', ') : null);
    put('guest_ticket_price', d.guest_ticket_price);
    put('currency', d.currency);
    put('stay', d.stay);
    put('country', d.country);
  } else {
    put('location', d.location);
    put('diameter', d.diameter); put('height', d.height); put('max_speed', d.max_speed);
    put('price_no_coach_regular', d.price_no_coach_regular); put('price_coach_regular', d.price_coach_regular);
    put('pricing_times_note', d.pricing_times_note);
    put('currency', d.currency);
  }
  // Address → pin via the same lookup the address field uses.
  if (d.address && (v.lat == null || v.lng == null)) {
    try {
      const hit = (await searchAddressNow(d.address))[0] ?? (await searchAddress(d.address))[0];
      if (hit) {
        v.lat = +hit.lat.toFixed(6); v.lng = +hit.lng.toFixed(6);
        v._country = hit.p.country ?? ''; v._city = cityOf(hit.p);
        if (e.kind === 'dz') { if (isEmpty(v.country) && hit.p.country) { v.country = String(hit.p.country); S.fromWeb.add('country'); } }
        else if (isEmpty(v.location)) { v.location = [textOf(v._city), textOf(v._country)].filter(Boolean).join(', '); S.fromWeb.add('location'); }
      }
    } catch (err) {
      // The pin stays empty. The admin picks the address by hand.
      console.warn('Address from the website not found', err);
    }
    if (isEmpty(v.address)) { v.address = d.address; S.fromWeb.add('address'); n++; }
  }
  return n;
}
