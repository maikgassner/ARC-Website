// The editor's cards, header, checklist rail and save bar (/admin/places/edit, see state.ts).
import { el, photoUrl } from '../admin';
import { pageHeader, card, segmented, button, progressBar, avatar, fieldGrid, saveBar, checkList, formatNumber } from '../adminUi';
import { parseNumberText, checklist, textOf, num, townOf, kindLabel, withDemo, type Kind, type Values } from '../places';
import { S, view, root, cur, changedCount, dirty, byKey, discard, homeLine } from './state';
import { isNumberField } from './form';
import { fields } from './fields';
import { fillCard } from './fill';
import { photoRow } from './logos';
import { galleryCard, webcamsCard } from './photos';
import { deletePlace, leave, saveNow, switchKind } from './save';

export const headBox = el('div');
export const checkBox = el('div');
export const previewBox = el('div');
export const statusText = el('span', { class: 'a-savebar-status', role: 'status' });

// ---------- Rail: checklist and preview ----------
// The checklist counts what would be saved: hours only while they are
// switched on (off clears them on save), a number field only while its text
// is a number ("4000 ft" shows an error and counts as not done), and the
// exit altitude from the metres field (the feet are worked out from it on save).
export const checkValues = (): Values => {
  const { kind, values } = cur();
  const v: Values = { ...values };
  if (!v._showHours) v.hours = null;
  for (const [k, x] of Object.entries(v)) if (typeof x === 'string' && isNumberField(kind, k) && parseNumberText(x) === undefined) v[k] = null;
  if (kind === 'dz') v.altitude_ft = null;
  return v;
};

export function focusField(key: string) {
  const target = byKey(key);
  if (!target) return;
  target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  target.querySelector<HTMLElement>('input:not([type="file"]):not(:disabled), textarea, select, button')?.focus({ preventScroll: true });
}

export function paintRail() {
  const e = cur();
  const items = checklist(e.kind, checkValues());
  const done = items.filter((i) => i.done).length;
  checkBox.replaceChildren(card({ title: 'Checklist', aside: el('span', { class: 'pe-count', textContent: `${done}/${items.length}` }) },
    progressBar({ value: done, max: items.length, label: 'Info complete', showCount: false }),
    checkList(items.map((i) => ({ label: i.label, done: i.done, action: { label: 'Add', onClick: () => focusField(i.field) } })))));

  const v = e.values;
  const name = textOf(v.name).trim() || (e.kind === 'dz' ? 'New dropzone' : 'New wind tunnel');
  const alt = num(v.altitude_m);
  const sub = e.kind === 'dz'
    ? [textOf(v.country), alt != null && `${formatNumber(alt)} m`, textOf(v.aircraft).split(',')[0]?.trim()].filter(Boolean).join(' · ')
    : [textOf(v.location), textOf(v.diameter)].filter(Boolean).join(' · ');
  const path = textOf(v.avatar_path);
  const where = e.kind === 'dz' ? [townOf(textOf(v.address)), textOf(v.country)].filter(Boolean).join(', ') : textOf(v.location);
  const pageLink = e.original && el('a', {
    class: 'a-link', target: '_blank', rel: 'noopener noreferrer', textContent: 'Open place page',
    href: `/open?place=${encodeURIComponent(e.original)}${where ? `&where=${encodeURIComponent(where)}` : ''}`,
  });
  previewBox.replaceChildren(card({ title: 'In the app' },
    el('div', { class: 'pe-preview' },
      path ? el('img', { src: photoUrl(S.env, path), alt: '' }) : avatar({ id: `${e.kind}:${name}`, name, size: 36 }),
      el('div', { class: 'pe-preview-text' }, el('strong', { textContent: name }), sub && el('span', { class: 'a-subtext', textContent: sub }))),
    pageLink || el('p', { class: 'pe-status', textContent: 'The place page link works once it is saved.' })));
}

export function paintStatus() {
  const e = cur();
  const n = changedCount();
  statusText.textContent = n ? `${formatNumber(n)} unsaved ${n === 1 ? 'change' : 'changes'}` : e.original ? 'No changes' : 'Name and address are required.';
}

// After every edit: status, checklist, preview.
export function touch() {
  if (!S.ed) return;
  paintStatus();
  paintRail();
}

// ---------- Header ----------
export function paintHead() {
  const e = cur();
  const v = e.values;
  const title = e.original ?? (textOf(v.name).trim() || (e.kind === 'dz' ? 'New dropzone' : 'New wind tunnel'));
  document.title = `${title} · Arc admin`;
  const path = textOf(v.avatar_path);
  const where = e.kind === 'dz' ? [townOf(textOf(v.address)), textOf(v.country)].filter(Boolean).join(', ') : textOf(v.location);
  const sub = e.original ? [kindLabel(e.kind), where, homeLine(e.original)].filter(Boolean).join(' · ') : 'New place. Name and address are required.';
  const head = pageHeader({
    title, sub,
    back: { href: withDemo('/admin/places'), label: 'Places' },
    lead: path ? el('img', { class: 'pe-lead', src: photoUrl(S.env, path), alt: '' }) : avatar({ id: `${e.kind}:${title}`, name: title, size: 56 }),
    actions: [segmented<Kind>({ label: 'Type of place', value: e.kind, options: [{ value: 'dz', label: 'Dropzone' }, { value: 'tunnel', label: 'Tunnel' }], onChange: switchKind })],
  });
  head.querySelector('.a-back')?.addEventListener('click', (ev) => {
    if (dirty() && !confirm('Discard your changes?')) { ev.preventDefault(); return; }
    discard();
    S.ed = null; // no second "leave page?" question from beforeunload
  });
  headBox.replaceChildren(head);
}

// ---------- Layout ----------
export function render() {
  const e = cur();
  const dz = e.kind === 'dz';
  const basics = card({ title: 'Basics', sub: 'What people see at the top of the place page and on the map.' },
    ...fields('name', 'address'),
    fieldGrid(...fields(dz ? 'country' : 'location')),
    photoRow());
  const main = dz
    ? [
        basics,
        card({ title: 'Jumping', sub: S.fromWeb.size ? 'Fields marked in amber came from the website. Check them before saving.' : 'Exit altitude, season and the aircraft they fly.' },
          fieldGrid(...fields('altitude_m', 'season_text')), ...fields('aircraft')),
        card({ title: 'Opening hours and prices', sub: 'Shown on the place page under Today.' },
          ...fields('hours', 'hours_url'), fieldGrid(...fields('guest_ticket_price', 'currency'))),
        card({ title: 'Contact' }, fieldGrid(...fields('website', 'phone'))),
        card({ title: 'About', sub: 'Description, facilities and where to stay.' }, ...fields('description', 'facilities', 'stay')),
        galleryCard(),
        webcamsCard(),
        card({ title: 'Advanced', sub: 'Airfield code, old names and the föhn warning.' },
          fieldGrid(...fields('icao', 'foehn_region')), ...fields('foehn_region_label', 'former_names')),
      ]
    : [
        basics,
        card({ title: 'Tunnel', sub: 'Chamber size and speed.' }, fieldGrid(...fields('diameter', 'height', 'max_speed'))),
        card({ title: 'Opening hours', sub: 'Shown on the place page under Today.' }, ...fields('hours', 'hours_url')),
        card({ title: 'Prices', sub: 'Per hour of flying.' },
          fieldGrid(...fields('currency', 'pricing_times_note', 'price_no_coach_regular', 'price_no_coach_off', 'price_coach_regular', 'price_coach_off'))),
        card({ title: 'Contact' }, fieldGrid(...fields('website', 'phone'))),
        card({ title: 'About', sub: 'Description and facilities.' }, ...fields('description', 'facilities')),
        galleryCard(),
      ];

  const cancel = button({ label: 'Cancel', kind: 'secondary', onClick: leave });
  cancel.classList.add('pe-cancel'); // hidden on phones: the back link leaves too
  const save = button({ label: 'Save changes', onClick: () => void saveNow() });
  save.setAttribute('data-save', '');
  root().replaceChildren(
    headBox,
    el('div', { class: 'pe-layout' },
      el('div', { class: 'pe-main' }, ...main),
      el('aside', { class: 'pe-rail', 'aria-label': 'Helpers' }, fillCard(), checkBox, previewBox)),
    saveBar({
      start: e.original ? button({ label: 'Delete place', kind: 'danger', onClick: () => void deletePlace() }) : undefined,
      status: statusText,
      actions: [cancel, save],
    }));
  paintHead();
  touch();
}

// The parts repaint through `view` (state.ts), so they never import this file.
view.touch = touch;
view.paintHead = paintHead;
view.render = render;
