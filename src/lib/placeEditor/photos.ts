// Uploads, the gallery and the webcams of a place. (/admin/places/edit, see state.ts)
import { el, add, svgIcon, photoUrl, openLightbox, toast, toAvatar, BUCKET } from '../admin';
import { card, button, externalLink, fieldTile, thumb, fileButton, formatNumber } from '../adminUi';
import { list, toJpeg, webcamImageUrl } from '../places';
import { slug } from '../text';
import { S, view, client, cur, msg } from './state';
import { setVal } from './form';

export const X_ICON = 'M18 6 6 18M6 6l12 12';

// ---------- Profile photo ----------
export async function uploadImage(file: Blob, folder: string, mode: 'photo' | 'avatar' | 'ready' = 'photo'): Promise<string> {
  const { data: u } = await client().auth.getUser();
  const blob = mode === 'ready' ? file : mode === 'avatar' ? await toAvatar(file) : await toJpeg(file);
  const path = `${u.user?.id}/admin/${folder}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
  const { error } = await client().storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg' });
  if (error) throw error;
  return path;
}

// ---------- Gallery ----------
// On an existing place photos go live right away. On a new one they wait
// here and upload right after the first save.
export function galleryCard() {
  const grid = el('div', { class: 'pe-gallery' });
  const count = el('span', { class: 'pe-count' });
  const paint = () => {
    const e = cur();
    grid.replaceChildren(
      ...e.gallery.map((p) => {
        const src = photoUrl(S.env, p.photo_path);
        return el('div', { class: 'pe-media' },
          thumb({ src, alt: 'Gallery photo', onOpen: () => openLightbox(src) }),
          el('button', {
            type: 'button', class: 'pe-media-x', 'aria-label': 'Remove photo',
            onclick: async () => {
              if (!confirm('Remove this photo from the gallery?')) return;
              const { error } = await client().rpc('admin_delete_location_photo', { p_kind: e.kind, p_id: p.id });
              if (error) { toast(`Not removed: ${error.message}`); return; }
              e.gallery = e.gallery.filter((x) => x.id !== p.id);
              paint();
              toast('Photo removed');
            },
          }, svgIcon(X_ICON, 14, 2.4)));
      }),
      ...e.pending.map((p) => el('div', { class: 'pe-media pending' },
        thumb({ src: p.url, alt: 'Photo waiting to upload', onOpen: () => openLightbox(p.url) }),
        el('span', { class: 'pe-media-tag', textContent: 'Uploads on save' }),
        el('button', {
          type: 'button', class: 'pe-media-x', 'aria-label': 'Remove photo',
          onclick: () => { URL.revokeObjectURL(p.url); e.pending = e.pending.filter((x) => x !== p); paint(); view.touch(); },
        }, svgIcon(X_ICON, 14, 2.4)))),
    );
    const n = e.gallery.length + e.pending.length;
    count.textContent = `${formatNumber(n)} ${n === 1 ? 'photo' : 'photos'}`;
  };
  const drop = el('div', { class: 'pe-drop' });
  add(drop,
    fileButton({
      label: 'Add photos', small: true, multiple: true, dropTarget: drop,
      onFiles: async (files) => {
        const e = cur();
        if (!e.original) {
          e.pending.push(...files.map((file) => ({ file, url: URL.createObjectURL(file) })));
          paint();
          view.touch();
          return;
        }
        const n = files.length;
        toast(`Uploading ${n} ${n === 1 ? 'photo' : 'photos'}…`);
        try {
          await addGalleryPhotos(files);
          paint();
          toast(`${n} ${n === 1 ? 'photo' : 'photos'} added`);
        } catch (err) { toast(`Upload failed: ${msg(err)}`); }
      },
    }),
    el('span', { textContent: 'Pick several, or drop them here.' }));
  paint();
  return card({ title: 'Photos', sub: 'The gallery on the place page. On a saved place they go live right away.', aside: count }, grid, drop);
}

export async function addGalleryPhotos(files: File[]) {
  const e = cur();
  const name = e.original;
  if (!name) throw new Error('Save the place first');
  const paths = await Promise.all(files.map((f) => uploadImage(f, slug(name))));
  const { error } = await client().rpc('admin_add_location_photos', { p_kind: e.kind, p_name: name, p_paths: paths });
  if (error) throw error;
  await loadGallery();
}

export async function loadGallery() {
  const e = cur();
  if (!e.original) return;
  const { data, error } = await client().from(e.kind === 'dz' ? 'dz_photos' : 'tunnel_photos')
    .select('*').eq(e.kind === 'dz' ? 'dz_name' : 'tunnel_name', e.original).eq('status', 'approved').order('created_at');
  if (error) { toast(`Photos not loaded: ${error.message}`); return; }
  e.gallery = (Array.isArray(data) ? data : []).flatMap((r) => {
    const row = r as { id?: unknown; photo_path?: unknown };
    return (typeof row.id === 'string' || typeof row.id === 'number') && typeof row.photo_path === 'string' ? [{ id: row.id, photo_path: row.photo_path }] : [];
  });
}

// ---------- Webcams (dropzones) ----------
export function webcamsCard() {
  const vals = cur().values;
  const listBox = el('div', { class: 'pe-cams' });
  const input = el('input', { type: 'url', placeholder: 'https://… webcam image or page' });
  const read = () => list(vals.webcams);
  const paint = () => listBox.replaceChildren(...read().map((url, i) => {
    const img = webcamImageUrl(url);
    return el('div', { class: 'pe-cam' },
      img ? el('img', { src: img, alt: '', loading: 'lazy' }) : el('span', { class: 'pe-noimg', textContent: 'Web page' }),
      // Only http(s) links open. Webcams can come from user suggestions.
      externalLink(url.replace(/^https?:\/\/(www\.)?/i, ''), url),
      button({ label: 'Remove', kind: 'ghost', small: true, onClick: () => { setVal('webcams', read().filter((_, j) => j !== i)); paint(); } }));
  }));
  const commit = () => {
    const url = input.value.trim();
    if (!url) return;
    if (!/^https?:\/\//i.test(url)) { toast('Webcam links need to start with http:// or https://'); return; }
    setVal('webcams', [...read(), url]);
    input.value = '';
    paint();
  };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } });
  paint();
  return card({ title: 'Webcams nearby', sub: 'Image links, and swisswebcams or Windy pages, show a live preview in the app.' },
    listBox,
    el('div', { class: 'pe-add', 'data-key': 'webcams' }, fieldTile({ label: 'Webcam link', control: input }), button({ label: 'Add', kind: 'secondary', onClick: commit })));
}
