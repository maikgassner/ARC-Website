// The profile photo: upload one, or pick the logo found on the website. (/admin/places/edit, see state.ts)
import { el, photoUrl, openLightbox, toast, toAvatar } from '../admin';
import { button, avatar, fileButton } from '../adminUi';
import { textOf, fnErrorText, readLogos, base64Blob } from '../places';
import { slug } from '../text';
import { S, view, client, cur, msg } from './state';
import { setVal } from './form';
import { uploadImage } from './photos';

// avatar_path: the round icon on the map and at the top of the place page.
// Made square automatically (photos cropped to the centre, logos fitted on
// white). "Find on website" uses the same logo search as /admin/import.
export function photoRow() {
  const vals = cur().values;
  const box = el('div', { class: 'pe-photo', 'data-key': 'photo' });
  let logos: { blob: Blob; url: string }[] = [];
  let status = '';
  let statusErr = false;
  const setPhoto = async (blob: Blob, mode: 'avatar' | 'ready') => {
    toast('Uploading…');
    try {
      setVal('avatar_path', await uploadImage(blob, `${slug(textOf(vals.name) || 'place')}-avatar`, mode));
      paint();
      view.paintHead();
      toast('Profile photo ready. Save to apply.');
    } catch (e) { toast(`Upload failed: ${msg(e)}`); }
  };
  const findLogo = async () => {
    const url = textOf(vals.website).trim();
    if (!url) { status = 'Add the website first (Contact, or Fill from website).'; statusErr = true; paint(); return; }
    logos.forEach((l) => URL.revokeObjectURL(l.url));
    logos = []; status = 'Looking for the logo on the website…'; statusErr = false; paint();
    const { data, error } = await client().functions.invoke('admin-fill-from-website', { body: { url, mode: 'logo' } });
    if (error) { status = `Could not search: ${await fnErrorText(error, 'no answer')}`; statusErr = true; paint(); return; }
    let bad = 0;
    for (const l of readLogos(data)) {
      try {
        const blob = await toAvatar(base64Blob(l));
        logos.push({ blob, url: URL.createObjectURL(blob) });
      } catch (e) {
        bad++;
        console.warn('Logo option could not be read', e);
      }
    }
    status = logos.length ? 'Click one to use it.' : bad ? 'Found images, but none could be read.' : 'No logo found on the home page.';
    statusErr = !logos.length;
    paint();
  };
  const paint = () => {
    const path = textOf(vals.avatar_path);
    box.replaceChildren(
      path
        ? el('button', { type: 'button', class: 'pe-photo-btn', 'aria-label': 'Open profile photo', onclick: () => openLightbox(photoUrl(S.env, path)) },
            el('img', { class: 'pe-photo-img', src: photoUrl(S.env, path), alt: '' }))
        : avatar({ id: `${cur().kind}:${textOf(vals.name)}`, name: textOf(vals.name) || '?', size: 48 }),
      el('div', { class: 'pe-photo-text' },
        el('strong', { textContent: 'Profile photo' }),
        el('span', { textContent: 'Logo or photo, made square for you. Other pictures go under Photos.' })),
      el('div', { class: 'pe-row' },
        fileButton({ label: path ? 'Replace' : 'Upload', small: true, onFiles: ([file]) => setPhoto(file, 'avatar') }),
        button({ label: 'Find on website', kind: 'secondary', small: true, onClick: findLogo }),
        path && button({ label: 'Remove', kind: 'ghost', small: true, onClick: () => { setVal('avatar_path', null); paint(); view.paintHead(); } })),
      el('div', { class: 'pe-photo-more' },
        status && el('p', { class: `pe-status${statusErr ? ' err' : ''}`, textContent: status }),
        logos.length > 0 && el('div', { class: 'pe-logos' }, ...logos.map((l, i) =>
          el('button', { type: 'button', class: 'pe-logo-opt', title: 'Use this one', onclick: () => setPhoto(l.blob, 'ready') }, el('img', { src: l.url, alt: `Logo option ${i + 1}` }))))));
  };
  paint();
  return box;
}
