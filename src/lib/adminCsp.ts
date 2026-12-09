// Content-Security-Policy of the admin pages (/admin/*). Used as a <meta> in
// AdminShell and the two forwarding pages, and as a header in vercel.json
// (the header adds frame-ancestors, which a <meta> cannot carry).
// scripts/check-dist.mjs fails the build when the two drift apart.
// How to change it: docs/admin-ui.md, "Security".
import { ENVS } from './admin';

const SUPABASE = Object.values(ENVS).map((e) => e.url);

export const ADMIN_CSP = [
  "default-src 'self'",
  // No inline scripts at all: the shell's early scripts are files in
  // public/ (admin-env.js, admin-badges.js, admin-redirect.js).
  "script-src 'self'",
  // Astro inlines small page stylesheets as <style>, and the dev server
  // injects styles. Styles cannot run code.
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  // Place, event and webcam pictures come from any site (the admin shows
  // previews of what people and organisers link to).
  `img-src 'self' data: blob: ${SUPABASE.join(' ')} https:`,
  // Supabase (both databases), address lookups (Nominatim, Photon),
  // OpenStreetMap (Overpass) and the events calendar (Elfsight). https: as
  // well: the event import copies an organiser's cover picture straight from
  // their site (lib/events.ts uploadCover), from any host.
  `connect-src 'self' ${SUPABASE.join(' ')} https://nominatim.openstreetmap.org https://photon.komoot.io https://overpass-api.de https://overpass.private.coffee https://overpass.kumi.systems https://core.service.elfsight.com https:`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');
