// Small text helpers shared by the admin pages: one copy each.

// For comparing and searching: accents off, lower case, runs of white space
// as one space, trimmed ("  Skydive  Zürich " → "skydive zurich").
export const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

// For file names and ids: "Skydive Zürich!" → "skydive-zurich". `fallback`
// when nothing is left (a name in another script): file names get "place",
// the event import keeps its old ids with "" (ids made before stay the same).
export const slug = (s: string, fallback = 'place') => fold(s).replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || fallback;

// "https://www.Skydive.ch/x" or "skydive.ch" → "skydive.ch". '' when it is no address.
export function hostOf(u: string | null | undefined): string {
  if (!u) return '';
  try { return new URL(/^https?:\/\//i.test(u) ? u : `https://${u}`).hostname.replace(/^www\./, ''); } catch { return ''; }
}

// First word of a person's name, `fallback` without one.
export function firstName(name: string | null | undefined, fallback: string): string {
  const t = name?.trim();
  return t ? t.split(/\s+/)[0] : fallback;
}
