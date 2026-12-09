// Profile photos for places from their own logos (/admin/import): find the
// logo on each website, pick one of up to three options, save. Also the
// one-off "Shrink profile photos". The import page gives the box to paint
// into and its current client and database.
import type { SupabaseClient } from '@supabase/supabase-js';
import { el, toast, errorText, toAvatar, shrinkAvatar, photoUrl, AVATAR_PX, BUCKET, type Env } from './admin';
import { card, button, externalLink, dataTable, alertLine } from './adminUi';
import { readLogos, base64Blob, loadPlaces, textOf, type Kind } from './places';
import { slug, hostOf } from './text';

const msg = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function logoTool(o: { box: HTMLElement; client: () => SupabaseClient; env: () => Env }) {
  type LogoRow = { kind: Kind; name: string; website: string; opts: { blob: Blob; url: string }[]; pick: number; state?: string; err?: boolean };
  let logoRows: LogoRow[] = [];
  let logoSummary = 'Looks for the logo on the website of every place without a profile photo and shows up to three options, already squared the way they will be saved. Click the one that fits, or “None”.';
  let logoBusy = false;
  const logoErr = alertLine('');

  function renderLogos() {
    const n = logoRows.filter((r) => !r.state && r.pick >= 0 && r.opts[r.pick]).length;
    const rows = logoRows.map((r) => {
      const opts = el('div', { class: 'im-logos' });
      if (r.state) opts.append(el('span', { class: `a-subtext${r.err ? ' err' : ' ok'}`, textContent: r.state }));
      else if (!r.opts.length) opts.append(el('span', { class: 'a-subtext', textContent: 'Searching…' }));
      else {
        r.opts.forEach((o, i) => opts.append(el('button', { type: 'button', class: 'im-logo-opt', 'aria-pressed': String(r.pick === i), 'aria-label': `Option ${i + 1} for ${r.name}`, onclick: () => { r.pick = i; renderLogos(); } }, el('img', { src: o.url, alt: '' }))));
        opts.append(button({ label: r.pick === -1 ? 'None picked' : 'None', kind: r.pick === -1 ? 'primary' : 'secondary', small: true, onClick: () => { r.pick = -1; renderLogos(); } }));
      }
      return {
        cells: [
          el('div', { class: 'im-two' },
            el('span', { class: 'im-name', textContent: r.name }),
            el('span', { class: 'a-subtext' }, externalLink(hostOf(r.website) || r.website, r.website), r.kind === 'tunnel' ? ' · Tunnel' : '')),
          opts,
        ],
      };
    });
    o.box.replaceChildren(card({
      title: 'Profile photos',
      sub: 'Logos from the places’ own websites, for places without a profile photo.',
      aside: el('div', { class: 'im-tools' },
        button({ label: 'Find logos', kind: 'secondary', small: true, disabled: logoBusy, onClick: () => void findLogos() }),
        button({ label: 'Shrink profile photos', kind: 'secondary', small: true, disabled: logoBusy, title: `Re-saves profile photos bigger than ${AVATAR_PX} px`, onClick: () => void shrinkAll() }),
        button({ label: `Save selected (${n})`, kind: 'secondary', small: true, disabled: logoBusy || !n, onClick: () => void saveLogos() })),
    },
    el('p', { class: 'im-status', role: 'status', textContent: logoSummary }),
    logoErr),
    logoRows.length > 0 ? dataTable({ columns: [{ label: 'Place', width: 'minmax(0,1fr)' }, { label: 'Options', width: 'minmax(0,1.6fr)' }], rows }) : '');
  }

  async function findLogos() {
    logoBusy = true; logoErr.textContent = ''; renderLogos();
    // Places without a profile photo that have a website.
    const res = await loadPlaces(o.client(), 'name, website, avatar_path');
    if ('error' in res) { logoBusy = false; logoErr.textContent = errorText(res.error); renderLogos(); return; }
    logoRows = res.places.filter((p) => !textOf(p.avatar_path) && textOf(p.website))
      .map((p): LogoRow => ({ kind: p.kind, name: p.name, website: textOf(p.website), opts: [], pick: 0 }));
    logoSummary = `Searching the websites of ${logoRows.length} places without a profile photo…`;
    renderLogos();
    const queue = [...logoRows];
    const worker = async () => {
      for (let r = queue.shift(); r; r = queue.shift()) {
        try {
          const { data, error } = await o.client().functions.invoke('admin-fill-from-website', { body: { url: r.website, mode: 'logo' } });
          if (error) throw error;
          for (const l of readLogos(data)) {
            try {
              const blob = await toAvatar(base64Blob(l));
              r.opts.push({ blob, url: URL.createObjectURL(blob) });
            } catch (e) {
              console.warn(`Logo option for ${r.name} could not be read`, e);
            }
          }
          if (!r.opts.length) { r.state = 'No logo found'; r.err = true; }
        } catch (e) {
          r.state = `Website did not answer (${msg(e)})`; r.err = true;
        }
        renderLogos();
      }
    };
    await Promise.all(Array.from({ length: 4 }, worker));
    // Places with options first, so the ones to look at are together.
    logoRows.sort((a, b) => Number(!!a.state) - Number(!!b.state) || a.name.localeCompare(b.name));
    const found = logoRows.filter((r) => r.opts.length).length;
    logoSummary = `Logos found for ${found} of ${logoRows.length} places. The first option is picked. Click another one or “None”, then save.`;
    logoBusy = false;
    renderLogos();
  }

  // One-off: profile photos saved before the 400 px limit (800 px, ~75 KB
  // each) made the Places list and the app's lists slow. Re-save them small.
  // Old files stay in storage, like any replaced photo.
  async function shrinkAll() {
    const res = await loadPlaces(o.client(), 'name, avatar_path');
    if ('error' in res) { logoErr.textContent = errorText(res.error); return; }
    const all = res.places.filter((p) => textOf(p.avatar_path)).map((p) => ({ kind: p.kind, name: p.name, avatar_path: textOf(p.avatar_path) }));
    if (!all.length || !confirm(`Check ${all.length} profile photos and re-save the ones bigger than ${AVATAR_PX} px?`)) return;
    logoBusy = true; renderLogos();
    const { data: u } = await o.client().auth.getUser();
    let done = 0, shrunk = 0, failed = 0, savedKb = 0;
    const queue = [...all];
    const worker = async () => {
      for (let p = queue.shift(); p; p = queue.shift()) {
        try {
          const res = await fetch(photoUrl(o.env(), p.avatar_path));
          if (!res.ok) throw new Error(String(res.status));
          const orig = await res.blob();
          const small = await shrinkAvatar(orig);
          if (small) {
            const path = `${u.user?.id}/admin/${slug(p.name)}-avatar-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
            const up = await o.client().storage.from(BUCKET).upload(path, small, { contentType: 'image/jpeg' });
            if (up.error) throw up.error;
            const save = await o.client().rpc('admin_save_location', { p_kind: p.kind, p_original_name: p.name, p_data: { avatar_path: path } });
            if (save.error) throw save.error;
            shrunk++; savedKb += (orig.size - small.size) / 1024;
          }
        } catch (e) {
          failed++;
          console.warn(`Profile photo of ${p.name} not shrunk`, e);
        }
        logoSummary = `Shrinking profile photos… ${++done} of ${all.length}`;
        renderLogos();
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    logoSummary = `Done: ${shrunk} profile photos re-saved at ${AVATAR_PX} px (${(savedKb / 1024).toFixed(1)} MB lighter), ${all.length - shrunk - failed} were small already${failed ? `, ${failed} failed. Run it again` : ''}.`;
    logoBusy = false;
    renderLogos();
    toast(`${shrunk} profile photos shrunk`);
  }

  async function saveLogos() {
    const todo = logoRows.filter((r) => !r.state && r.pick >= 0 && r.opts[r.pick]);
    if (!todo.length || !confirm(`Save ${todo.length} profile ${todo.length === 1 ? 'photo' : 'photos'}?`)) return;
    logoBusy = true; renderLogos();
    const { data: u } = await o.client().auth.getUser();
    for (const r of todo) {
      const path = `${u.user?.id}/admin/${slug(r.name)}-avatar-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
      const up = await o.client().storage.from(BUCKET).upload(path, r.opts[r.pick].blob, { contentType: 'image/jpeg' });
      const save = up.error ? null : await o.client().rpc('admin_save_location', { p_kind: r.kind, p_original_name: r.name, p_data: { avatar_path: path } });
      const err = up.error ?? save?.error;
      r.state = err ? `Not saved: ${err.message}` : 'Saved';
      r.err = !!err;
      renderLogos();
    }
    logoBusy = false;
    renderLogos();
    toast(`${todo.filter((r) => !r.err).length} profile photos saved`);
  }

  return { render: renderLogos };
}
