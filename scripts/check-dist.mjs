// After `astro build`: the dev-only demo data (?demo previews, src/lib/*Demo.ts
// and the demo clients in admin.astro / support.astro) must never ship.
// Fails when one of its names is in dist/.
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
