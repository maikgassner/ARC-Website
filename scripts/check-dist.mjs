// After `astro build`: (1) the dev-only demo data (?demo previews:
// src/lib/*Demo.ts, lib/demoClient.ts and the pages' inline demo()) must
// never ship: fails when one of its names is in dist/. (2) The admin CSP
// (see below).
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const DEMO_MARKERS = [
  'Fallschirmclub Hohenems', 'ABALONE Parachutisme', // placesDemo.ts
  'HeadUp Camp', 'Angle Week Empuria', // eventsDemo.ts
  'Onboarding step 3 rebuilt', // analyticsDemo.ts
  'Sandro Rietmann', 'Tobias Wanger', // support.astro demo client
  'Opened this season, weekends only.', // admin.astro (moderation) demo client
];

const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(html|js|mjs|css|json)$/.test(name)) files.push(p);
  }
};
walk('dist');

const hits = [];
for (const f of files) {
  const text = readFileSync(f, 'utf8');
  for (const m of DEMO_MARKERS) if (text.includes(m)) hits.push(`${f}: "${m}"`);
}
if (hits.length) {
  console.error(`Demo data in the build:\n${hits.join('\n')}`);
  process.exit(1);
}
console.log(`No demo data in dist (${files.length} files checked).`);

// The admin CSP lives twice: as <meta> in the built pages (lib/adminCsp.ts)
// and as the /admin header in vercel.json (plus frame-ancestors). Both must
// say the same, and no admin page may carry an inline script (script-src
// 'self' would block it).
const vercel = JSON.parse(readFileSync('vercel.json', 'utf8'));
const adminRules = vercel.headers.filter((r) => r.source === '/admin' || r.source === '/admin/(.*)');
const headerCsp = adminRules.map((r) => r.headers.find((h) => h.key === 'Content-Security-Policy')?.value);
const adminPages = files.filter((f) => /^dist\/admin(\/|\.html)/.test(f) && f.endsWith('.html'));
const problems = [];
if (adminRules.length !== 2 || headerCsp.some((v) => !v)) problems.push('vercel.json: the /admin and /admin/(.*) CSP headers are missing');
for (const f of adminPages) {
  const html = readFileSync(f, 'utf8');
  const meta = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]*)"/)?.[1]?.replaceAll('&#39;', "'");
  if (!meta) { problems.push(`${f}: no CSP meta`); continue; }
  for (const v of headerCsp) if (v && v !== `${meta}; frame-ancestors 'none'`) problems.push(`${f}: CSP meta and vercel.json header differ`);
  const inline = (html.match(/<script(?![^>]*\ssrc=)[^>]*>/g) ?? []).length;
  if (inline) problems.push(`${f}: ${inline} inline script(s), blocked by script-src 'self'`);
}
if (problems.length) {
  console.error(`Admin CSP:\n${[...new Set(problems)].join('\n')}\nSee docs/admin-ui.md, Security.`);
  process.exit(1);
}
console.log(`Admin CSP: meta and vercel.json agree, no inline scripts (${adminPages.length} admin pages).`);
