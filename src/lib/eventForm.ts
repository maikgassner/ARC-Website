// The event form: cards (Basics, When and where, Details, Cover, Link), a
// helper rail (fill from a link, preview in the app, checklist) and the
// save bar. Used by /admin/events/new, /admin/events/edit and by the
// import's "Check details" view. Saving: saveDraft() in lib/events.ts.
import type { SupabaseClient } from '@supabase/supabase-js';
import { el, openLightbox, toast, PROD_ONLY, type Env } from './admin';
import {
  pageHeader, card, button, fieldTile, fieldGrid, saveBar, togglePill, segmented, checkList, fileButton, externalLink, alertLine,
} from './adminUi';
import { richTextEditor } from './richText';
import { fnErrorText } from './places';
import {
  EVENT_TYPES, DISCS, FITS, coverProblem, typeOf, geocode, nearestPlace, matchPlace, checkDraft, saveDraft, dayCount, fullDate,
  arr, obj, txt, type Draft, type DraftErrors, type Fit, type Place,
} from './events';

export type FormCtx = { sb: SupabaseClient; env: Env; places: Place[] };
export type FormMode = 'new' | 'edit' | 'import';

// The picture in the app's square frame, cut or whole like in the app.
export function framed(src: string, fit: Fit | null, cls: string) {
  const box = el('div', { class: `ef-fit ${fit ?? 'center'} ${cls}` }, el('img', { src, alt: '', loading: 'lazy' }));
  if (fit === 'whole') box.style.backgroundImage = `url("${src.replace(/["\\\n]/g, encodeURIComponent)}")`;
  return box;
}

// A picture that is not square (a flyer) starts out whole.
export function probeFit(it: Draft, onChange: () => void) {
  if (it.fit || !it.image) return;
  const probe = new Image();
  probe.onload = () => {
    if (it.fit || !probe.naturalWidth) return;
    if (Math.abs(probe.naturalWidth / probe.naturalHeight - 1) > 0.05) { it.fit = 'whole'; onChange(); }
  };
  probe.src = it.image;
}

// One event that admin-fill-from-website found on a page. Untrusted: every
// value is checked for its type and shape.
type PageEvent = { title: string; start: string; end: string | null; place: string; description: string; link: string | null; price: string | null };
export function readPageEvents(raw: unknown): PageEvent[] {
  return arr(obj(raw).events).flatMap((v) => {
    const e = obj(v);
    const start = txt(e.start), end = txt(e.end);
    const title = txt(e.title).trim().slice(0, 200);
    if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(start)) return [];
    return [{
      title, start, end: /^\d{4}-\d{2}-\d{2}$/.test(end) && end !== start ? end : null,
      place: txt(e.place).slice(0, 200), description: txt(e.description).slice(0, 4000),
      link: /^https?:\/\//i.test(txt(e.link)) ? txt(e.link) : null, price: txt(e.price).slice(0, 60) || null,
    }];
  });
}

type Snapshot = string;
const snap = (it: Draft): Snapshot => JSON.stringify([it.title, it.start, it.end, it.organizer, it.arcPlace, it.address, it.link, it.price,
  it.description, it.category, [...it.discs].sort(), it.fit, it.minJumps, it.file?.name ?? null, it.image]);

export function eventEditor(ctx: FormCtx, it: Draft, o: {
  mode: FormMode;
  back: { href: string; label: string };
  onSaved: (r: { id: string | null; note: string | null }) => void;
  onLeave: () => void;
  onDelete?: () => Promise<void>;
  onSkip?: () => Promise<void>;
}) {
  const { sb, env, places } = ctx;
  const readOnly = o.mode === 'edit' && !it.mine;
  const initial = snap(it);
  const fromWeb = new Set<string>();
  let errors: DraftErrors = {};
  let fillStatus = '';
  let fillErr = false;
  let found: PageEvent[] = [];
  let busy = false;
  const root = el('div', { class: 'ef' });
  const railBox = el('div', { class: 'ef-rail-live' });
  const statusText = el('span', { class: 'a-savebar-status', role: 'status' });
  const alertBox = el('div', { class: 'ef-alert' });
  const dirty = () => snap(it) !== initial;

  const saveLabel = o.mode === 'edit' ? 'Save changes' : o.mode === 'import' ? 'Add to Arc' : 'Create event';
  const title = () => it.title.trim() || (o.mode === 'new' ? 'New event' : 'Untitled event');

  // ---------- Fields ----------
  const label = (key: string, text: string) => (fromWeb.has(key) ? `${text} · From link` : text);
  const input = (key: keyof Draft, props: Record<string, unknown>, read: () => string, write: (v: string) => void) => {
    const node = el('input', { ...props, value: read() });
    node.addEventListener('input', () => { write(node.value); touch(); });
    node.dataset.key = String(key);
    return node;
  };

  function basics() {
    const titleIn = input('title', { placeholder: 'e.g. Freefly Boogie 2027', maxLength: 200 }, () => it.title, (v) => { it.title = v; });
    const orgIn = input('organizer', { placeholder: 'Who runs it, e.g. Skydive Empuriabrava', maxLength: 120 }, () => it.organizer, (v) => { it.organizer = v; });
    const typePills = EVENT_TYPES.map((t) => togglePill({
      label: t.label, pressed: it.category === t.value,
      onChange: (on) => {
        it.category = on ? t.value : '';
        typePills.forEach((p, i) => p.setAttribute('aria-pressed', String(it.category === EVENT_TYPES[i].value)));
        touch();
      },
    }));
    const discPills = DISCS.map((d) => togglePill({
      label: d, pressed: it.discs.includes(d),
      onChange: (on) => { it.discs = on ? [...it.discs.filter((x) => x !== d), d] : it.discs.filter((x) => x !== d); touch(); },
    }));
    return card({ title: 'Basics', sub: 'What it is and who runs it.' },
      fieldTile({ label: label('title', 'Title'), control: titleIn, flagged: fromWeb.has('title'), error: errors.title }),
      fieldTile({ label: 'Organiser', control: orgIn, error: errors.organizer, hint: 'Shown as the organiser in Arc.' }),
      el('div', { class: 'ef-group' }, el('span', { class: 'a-tl', textContent: 'Type' }), el('div', { class: 'a-chips', role: 'group', 'aria-label': 'Type' }, ...typePills),
        el('p', { class: 'a-hint', textContent: 'Optional. Tap again to clear.' })),
      el('div', { class: 'ef-group' }, el('span', { class: 'a-tl', textContent: 'Disciplines' }), el('div', { class: 'a-chips', role: 'group', 'aria-label': 'Disciplines' }, ...discPills)));
  }

  function whenWhere() {
    const startIn = input('start', { type: 'date' }, () => it.start, (v) => { it.start = v; });
    const endIn = input('end', { type: 'date' }, () => it.end ?? '', (v) => { it.end = v || null; });
    // Place: an Arc dropzone / tunnel from the list, or free text (marked,
    // then either keep it or add the place in Places first). Address:
    // optional; its pin suggests the nearest place on Arc and puts the
    // event on the map.
    const placeIn = input('arcPlace', { placeholder: 'Pick a dropzone or tunnel' }, () => it.arcPlace, (v) => { it.arcPlace = v; });
    placeIn.setAttribute('list', 'ef-places');
    const addressIn = input('address', { placeholder: 'Optional, e.g. Flugplatz 1, 6845 Hohenems' }, () => it.address, (v) => { it.address = v; });
    const placeHint = el('p', { class: 'a-hint' });
    const suggestion = el('p', { class: 'a-hint' });
    const paintPlace = () => {
      const onArc = places.find((p) => p.name === placeIn.value.trim());
      const empty = !placeIn.value.trim();
      placeTile.classList.toggle('flagged', !onArc && !empty);
      placeHint.replaceChildren(
        onArc ? `On Arc (${onArc.kind === 'tunnel' ? 'tunnel' : 'dropzone'}). The event links to it.`
          : empty ? (addressIn.value.trim() ? 'No place on Arc. The event shows the address only.' : 'No place yet.')
            : el('span', { class: 'ef-warn' }, 'Not on Arc. Saved as text, without a link. ',
              el('a', { href: '/admin/places', target: '_blank', rel: 'noopener', textContent: 'Add it in Places' }), ', then pick it here.'));
    };
    // Nearest place on Arc to the address, one click to take it.
    let geoFor = '';
    const suggest = async () => {
      const address = addressIn.value.trim();
      geoFor = address;
      if (!address) { suggestion.replaceChildren(); return; }
      suggestion.replaceChildren('Looking up the address…');
      const at = await geocode(address);
      if (geoFor !== address) return;
      const near = at && nearestPlace(places, at);
      suggestion.replaceChildren(
        !at ? el('span', { class: 'ef-warn', textContent: 'Address not found on the map. Saved as text, without a pin.' })
          : !near ? ''
            : near.place.name === placeIn.value.trim() ? `${near.km < 1 ? 'Under 1' : Math.round(near.km)} km from the address.`
              : el('span', {}, `Nearest on Arc: ${near.place.name} (${Math.round(near.km)} km). `,
                el('button', { type: 'button', class: 'ef-linkbtn', textContent: 'Use it', onclick: () => {
                  placeIn.value = near.place.name; it.arcPlace = near.place.name; paintPlace(); void suggest(); touch();
                } })));
    };
    const placeTile = fieldTile({ label: label('arcPlace', 'Dropzone or tunnel'), control: placeIn, flagged: fromWeb.has('arcPlace') });
    placeIn.addEventListener('input', paintPlace);
    let timer = 0;
    addressIn.addEventListener('input', () => { paintPlace(); clearTimeout(timer); timer = window.setTimeout(() => void suggest(), 800); });
    paintPlace();
    void suggest();
    return card({ title: 'When and where', sub: 'The days and the place people go to.' },
      fieldGrid(
        fieldTile({ label: label('start', 'From'), control: startIn, flagged: fromWeb.has('start'), error: errors.start }),
        fieldTile({ label: label('end', 'To'), control: endIn, flagged: fromWeb.has('end'), error: errors.end, hint: 'Empty for a one-day event.' })),
      el('div', { class: 'a-field-wrap' }, placeTile, placeHint, errors.place && el('p', { class: 'a-field-error', role: 'alert', textContent: errors.place })),
      el('div', { class: 'a-field-wrap' }, fieldTile({ label: label('address', 'Address'), control: addressIn, flagged: fromWeb.has('address') }), suggestion));
  }

  function details() {
    const rt = richTextEditor(it.description, 'What is planned, who it is for, what to bring', (v) => { it.description = v; touch(); });
    const priceIn = input('price', { placeholder: 'e.g. EUR 350 incl. 10 jumps, or Free', maxLength: 60 }, () => it.price, (v) => { it.price = v; });
    const minIn = input('minJumps', { inputMode: 'numeric', placeholder: 'e.g. 50' }, () => it.minJumps, (v) => { it.minJumps = v; });
    return card({ title: 'Details', sub: 'Optional. Shown on the event page.' },
      el('div', { class: 'ef-group' }, rt.toolbar,
        fieldTile({ label: label('description', 'Description'), control: rt.textarea, flagged: fromWeb.has('description') }),
        rt.label, rt.preview),
      fieldGrid(
        fieldTile({ label: label('price', 'Price'), control: priceIn, flagged: fromWeb.has('price'), hint: 'What signing up costs, as the organiser writes it.' }),
        fieldTile({ label: 'Minimum jumps', control: minIn, error: errors.minJumps, hint: 'Empty when there is no minimum.' })));
  }

  function cover() {
    const box = el('div', { class: 'ef-cover' });
    const pick = (files: File[]) => {
      const f = files[0];
      if (!f) return;
      const problem = coverProblem(f);
      if (problem) { toast(problem); return; }
      if (it.file && it.image?.startsWith('blob:')) URL.revokeObjectURL(it.image);
      it.file = f;
      it.image = URL.createObjectURL(f);
      it.fit = null;
      probeFit(it, render);
      render();
    };
    const picture = it.image ? framed(it.image, it.fit, 'ef-cover-img') : null;
    if (picture) {
      const open = el('button', { type: 'button', class: 'ef-cover-open', 'aria-label': 'Open the picture big', onclick: () => it.image && openLightbox(it.image) }, picture);
      box.append(open);
    } else box.append(el('div', { class: 'ef-cover-empty', textContent: 'No picture' }));
    const side = el('div', { class: 'ef-cover-side' },
      el('p', { class: 'ef-cover-text', textContent: it.image ? 'How it sits in the app\'s square frame:' : 'Drop a picture here or pick one. A poster works too, it is shown whole.' }),
      it.image && segmented<Fit>({ label: 'Picture fit', value: it.fit ?? 'center', options: FITS, onChange: (v) => { it.fit = v; render(); } }),
      el('div', { class: 'ef-row' },
        fileButton({ label: it.image ? 'Change picture' : 'Add a cover picture', kind: 'secondary', small: true, accept: 'image/jpeg,image/png,image/webp', onFiles: pick, dropTarget: box }),
        it.file && button({ label: 'Remove picture', kind: 'ghost', small: true, onClick: () => {
          if (it.image?.startsWith('blob:')) URL.revokeObjectURL(it.image);
          it.file = undefined;
          // Back to the picture it had (in Arc, or the source's).
          it.image = initialImage;
          it.fit = initialFit;
          probeFit(it, render);
          render();
        } })),
      el('p', { class: 'a-hint', textContent: 'JPEG, PNG or WebP, up to 8 MB.' }));
    box.append(side);
    return card({ title: 'Cover', sub: 'Shown on the event card and the event page.' }, box);
  }
  const initialImage = it.image;
  const initialFit = it.fit;

  function linkCard() {
    const linkIn = input('link', { type: 'url', placeholder: 'https://' }, () => it.link ?? '', (v) => { it.link = v || null; });
    return card({ title: 'Link', sub: 'Where people sign up or read more.' },
      fieldTile({ label: label('link', 'Sign-up link'), control: linkIn, flagged: fromWeb.has('link') }),
      o.mode === 'import' && it.src.page && el('p', { class: 'a-hint' }, 'Found on ', externalLink(it.src.label, it.link || it.src.page), '.'));
  }

  // ---------- Rail ----------
  function fillCard() {
    const urlIn = el('input', { type: 'url', placeholder: 'https://' });
    const status = el('p', { class: `ef-status${fillErr ? ' err' : ''}`, role: 'status', textContent: fillStatus });
    const say = (text: string, err = false) => { fillStatus = text; fillErr = err; status.textContent = text; status.classList.toggle('err', err); };
    const btn = button({
      label: 'Fill form', small: true,
      onClick: async () => {
        const url = urlIn.value.trim();
        if (!/^https?:\/\//i.test(url)) { say('Paste a link that starts with https://', true); urlIn.focus(); return; }
        if (env === 'test') { say(PROD_ONLY, true); return; }
        (btn as HTMLButtonElement).disabled = true;
        say('Reading the page… (10 to 30 seconds)');
        const { data, error } = await sb.functions.invoke('admin-fill-from-website', { body: { mode: 'events', url } });
        (btn as HTMLButtonElement).disabled = false;
        if (error) { say(`Could not read it: ${await fnErrorText(error, 'no answer')}`, true); return; }
        found = readPageEvents(data);
        if (!found.length) { say('No upcoming event with a date on that page.', true); paintRail(); return; }
        if (found.length === 1) { apply(found[0], url); return; }
        say(`Found ${found.length} events. Pick the one to fill in:`);
        paintRail();
      },
    });
    const picks = found.length > 1 && el('div', { class: 'ef-picks' }, ...found.map((f) => el('button', {
      type: 'button', class: 'ef-pick', onclick: () => apply(f, urlIn.value.trim()),
    }, el('strong', { textContent: f.title }), el('span', { textContent: [fullDate(f.start), f.place].filter(Boolean).join(' · ') }))));
    return card({ title: 'Start from a link', sub: 'The organiser\'s event page. Arc fills what it finds in empty fields, you check the rest.' },
      fieldTile({ label: 'Link', control: urlIn }), el('div', { class: 'ef-row' }, btn), fillStatus && status, picks);
  }

  // Only empty fields are filled, so nothing typed is lost.
  function apply(f: PageEvent, url: string) {
    let n = 0;
    const put = (key: 'title' | 'start' | 'description' | 'price', v: string | null) => {
      if (!v || it[key].trim()) return;
      it[key] = v; fromWeb.add(key); n++;
    };
    put('title', f.title);
    if (!it.start) { put('start', f.start); if (f.end && !it.end) { it.end = f.end; fromWeb.add('end'); } }
    put('description', f.description);
    put('price', f.price);
    if (!it.link) { it.link = f.link ?? url; fromWeb.add('link'); n++; }
    if (f.place && !it.arcPlace.trim() && !it.address.trim()) {
      const p = matchPlace(places, { locName: f.place, locAddress: '', locWebsite: '' });
      if (p) { it.arcPlace = p.name; fromWeb.add('arcPlace'); } else { it.address = f.place; fromWeb.add('address'); }
      n++;
    }
    found = [];
    fillStatus = n ? `Filled ${n} ${n === 1 ? 'field' : 'fields'}. Check the amber ones before saving.` : 'Nothing new: the fields it found are filled already.';
    fillErr = false;
    render();
    toast(n ? `Filled ${n} ${n === 1 ? 'field' : 'fields'}. Please check them.` : 'Nothing to fill.');
  }

  function previewCard() {
    const t = typeOf(it.category);
    const place = it.arcPlace.trim() || it.address.trim().split(',')[0];
    const days = dayCount(it.start, it.end);
    const when = it.start
      ? `${new Date(`${it.start}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).toUpperCase()}${days > 1 ? ` · ${days} DAYS` : ''}`
      : 'NO DATE YET';
    return card({ title: 'Preview in the app' },
      el('div', { class: 'ef-preview' },
        it.image ? framed(it.image, it.fit, 'ef-preview-img') : el('div', { class: 'ef-preview-img ef-preview-none', textContent: 'Cover picture' }),
        el('span', { class: 'ef-preview-when', textContent: when }),
        el('strong', { class: 'ef-preview-title', textContent: it.title.trim() || 'Title' }),
        el('span', { class: 'ef-preview-sub', textContent: [t?.label, place].filter(Boolean).join(' · ') || 'Type and place' })),
      it.arcPlace.trim() && places.some((p) => p.name === it.arcPlace.trim()) && el('p', { class: 'a-hint', textContent: `Shows on the ${it.arcPlace.trim()} page under Upcoming events and in Events.` }));
  }

  function checkCard() {
    const e = checkDraft(it);
    return card({ title: 'Checklist' }, checkList([
      { label: 'Title', done: !e.title },
      { label: 'Dates', done: !e.start && !e.end },
      { label: 'Place', done: !e.place },
      { label: 'Organiser', done: !e.organizer },
      { label: 'Type', done: !!it.category },
      { label: 'Cover picture', done: !!it.image },
    ]));
  }

  function paintRail() {
    railBox.replaceChildren(...(o.mode === 'import' || readOnly ? [] : [fillCard()]), previewCard(), checkCard());
  }
  function paintStatus() {
    statusText.textContent = readOnly
      ? `Made in the app by ${it.organizer || 'a jumper'}. Only they can change it. You can delete it.`
      : dirty() ? 'Unsaved changes' : o.mode === 'edit' ? 'No changes' : '';
  }
  function touch() { paintStatus(); paintRail(); }

  // ---------- Save, delete, leave ----------
  async function save(btn: HTMLButtonElement) {
    if (busy) return;
    errors = checkDraft(it);
    if (Object.keys(errors).length) {
      render();
      root.querySelector<HTMLElement>('.a-field.invalid input, .a-field-error')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      toast('Some fields need a look.');
      return;
    }
    busy = true; btn.disabled = true; btn.textContent = o.mode === 'edit' ? 'Saving…' : 'Adding…';
    alertBox.replaceChildren();
    try {
      const r = await saveDraft(sb, it, places);
      busy = false;
      o.onSaved(r);
    } catch (e) {
      busy = false; btn.disabled = false; btn.textContent = saveLabel;
      const msg = e instanceof Error ? e.message : String(e);
      alertBox.replaceChildren(alertLine(msg.includes('Already imported') ? 'This event is in Arc already.' : `Not saved: ${msg}`));
      alertBox.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }

  function leave() {
    if (dirty() && !confirm('Discard your changes?')) return;
    o.onLeave();
  }

  // ---------- Layout ----------
  function render() {
    const head = pageHeader({
      title: title(),
      sub: o.mode === 'new' ? 'New event. Title, dates, organiser and place are needed.'
        : o.mode === 'import' ? `From ${it.src.label}. Check it, then add it to Arc.`
          : [readOnly ? 'Made in the app' : 'In Arc', it.start && fullDate(it.start)].filter(Boolean).join(' · '),
      back: o.back,
    });
    head.querySelector('.a-back')?.addEventListener('click', (ev) => { ev.preventDefault(); leave(); });
    const main = el('fieldset', { class: 'ef-main', disabled: readOnly }, basics(), whenWhere(), details(), cover(), linkCard());
    const saveBtn = button({ label: saveLabel, disabled: readOnly }) as HTMLButtonElement;
    saveBtn.addEventListener('click', () => void save(saveBtn));
    const start = o.mode === 'edit' && o.onDelete
      ? button({ label: 'Delete event', kind: 'danger', onClick: async (ev) => {
        const b = ev.currentTarget as HTMLButtonElement;
        b.disabled = true;
        try { await o.onDelete?.(); } finally { b.disabled = false; }
      } })
      : o.mode === 'import' && o.onSkip
        ? button({ label: 'Skip this one', kind: 'ghost', onClick: () => void o.onSkip?.() })
        : undefined;
    root.replaceChildren(
      head,
      el('datalist', { id: 'ef-places' }, ...places.map((p) => el('option', { value: p.name, label: p.kind === 'tunnel' ? 'Tunnel' : 'Dropzone' }))),
      alertBox,
      el('div', { class: 'ef-layout' }, main, el('aside', { class: 'ef-rail', 'aria-label': 'Helpers' }, railBox)),
      saveBar({ start, status: statusText, actions: [button({ label: 'Cancel', kind: 'secondary', onClick: leave }), saveBtn] }));
    document.title = `${title()} · Arc admin`;
    touch();
  }

  probeFit(it, render);
  render();
  return { node: root, dirty, discard: () => { if (it.file && it.image?.startsWith('blob:')) URL.revokeObjectURL(it.image); } };
}
