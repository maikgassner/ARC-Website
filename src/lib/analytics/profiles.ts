// Analytics tab Profiles & skills (admin_an_profiles, ARC migration 0228).
// Profile fields have no history: completeness is today's state. The period
// applies to reassessments and jumps logged, the plan filter to everything.
import { el } from '../admin';
import { asyncTile, sampleBadge, countOf, dataTable, formatPercent, type TileData } from '../adminUi';
import { columns, hbars, nf } from '../charts';
import { type ProfileField, type Profiles } from './types';
import { DEF, anCard, cached, chartW, deltaPct, empty, info, legend, mini, pct, range, shortDate, sum } from './core';

// Below this many people a number is a hint, not a result (Maik 2026-12-17).
const FEW = 30;
const LOW_FIELD = 40;
const FIELD_LABEL: Record<ProfileField, string> = {
  photo: 'Profile photo', licence: 'Licence', home_dz: 'Home dropzone', disciplines: 'Disciplines', radar: 'Skill radar',
  jumps: 'Jump count', rig: 'Rig', repack: 'Repack date', insurance: 'Insurance', documents: 'Documents',
};
const BUCKETS: [keyof Profiles['buckets'], string][] = [['0', '0–24 %'], ['25', '25–49 %'], ['50', '50–74 %'], ['75', '75–99 %'], ['100', '100 %']];
const GROUPS: [Profiles['groups'][number]['grp'], string][] = [['under_50', 'Under 50 %'], ['50_99', '50–99 %'], ['100', '100 %']];
const RADARS: [keyof Profiles['radars_per_person'], string, string][] = [
  ['first_only', 'First radar only', 'var(--chartFocus4)'], ['once', 'Updated once', 'var(--chartSingle)'],
  ['twice', 'Updated twice', 'var(--chartFocus1)'], ['three_plus', '3 times or more', 'var(--chartFocus2)'],
];

export function profiles(): Node[] {
  const pr = cached<Profiles>('admin_an_profiles', range);
  const ofAll = (n: number, all: number) => (all ? `${formatPercent(pct(n, all))} of all people` : 'Nobody yet');

  const kpis = el('section', { class: 'an-kpis', 'aria-label': 'Key numbers' },
    asyncTile({ label: 'Profile complete, avg', info: DEF.p_avg }, async (): Promise<TileData> => {
      const d = await pr();
      if (!d.people || d.avg_pct == null) return { value: '–', note: 'Nobody yet' };
      return { value: nf(d.avg_pct), unit: '%', note: `across ${countOf(d.people, 'people')}${d.people < FEW ? ' · small sample' : ''}` };
    }),
    asyncTile({ label: 'Fully complete', info: DEF.p_complete }, async () => {
      const d = await pr();
      return { value: d.complete, note: ofAll(d.complete, d.people) };
    }),
    asyncTile({ label: 'Skill radar done', info: DEF.p_radar }, async () => {
      const d = await pr();
      return { value: d.radar, note: ofAll(d.radar, d.people) };
    }),
    asyncTile({ label: 'Reassessments', info: DEF.p_reassess }, async (): Promise<TileData> => {
      const r = (await pr()).reassess;
      return { value: r.current, delta: deltaPct(r.current, r.previous), note: r.current ? `by ${countOf(r.people, 'people')}` : 'none in this period' };
    }),
    asyncTile({ label: 'Time between, median', info: DEF.p_gap }, async (): Promise<TileData> => {
      const r = (await pr()).reassess;
      if (r.median_gap_days == null) return { value: '–', note: 'No reassessments yet' };
      return { value: nf(r.median_gap_days), unit: r.median_gap_days === 1 ? 'day' : 'days', note: 'from one radar to the next' };
    }),
  );

  const buckets = anCard({ title: 'How complete are profiles?', sub: 'People by the share of fields they have filled in.', aside: info('p_buckets') }, async () => {
    const d = await pr();
    if (!d.people) return empty('Nobody yet.');
    return {
      aside: sampleBadge(d.people, 'people', FEW),
      body: [columns({ width: chartW(true), height: 220, items: BUCKETS.map(([k, label]) => {
        const n = d.buckets[k] ?? 0;
        return { label, value: n, color: k === '100' ? 'var(--chartFocus1)' : undefined, tip: [label, ['People', nf(n)], ['Share', formatPercent(pct(n, d.people))]] };
      }) })],
    };
  });

  const fields = anCard({ title: 'What people fill in', sub: 'Share of people per field, most filled first.', aside: info('p_fields') }, async () => {
    const d = await pr();
    if (!d.people) return empty('Nobody yet.');
    const rows = d.fields.filter((f) => f.applies > 0)
      .map((f) => ({ ...f, share: pct(f.filled, f.applies) }))
      .sort((a, b) => b.share - a.share);
    return {
      aside: sampleBadge(d.people, 'people', FEW),
      body: [hbars(rows.map((f) => ({
        label: FIELD_LABEL[f.field] ?? f.field, value: f.filled, of: f.applies, flag: f.share < LOW_FIELD,
        tip: [FIELD_LABEL[f.field] ?? f.field, ['Filled in', nf(f.filled)], ['Of people it fits', nf(f.applies)], ['Share', formatPercent(f.share)]],
      })), { pct: true }),
      el('p', { class: 'a-card-sub', textContent: `Highlighted: filled in by fewer than ${LOW_FIELD} %.` })],
    };
  });

  const reassess = anCard({ title: 'Skill reassessments', sub: 'How often people update their skill radar. The first radar doesn\'t count.', wide: true, aside: info('p_weeks') }, async () => {
    const d = await pr();
    const radars = sum(RADARS, ([k]) => d.radars_per_person[k] ?? 0);
    if (!radars) return empty('Nobody has saved a skill radar yet.');
    const thisWeek = d.weeks.length - 1;
    const bar = el('div', { class: 'an-parts an-parts-wide', role: 'img', 'aria-label': RADARS.map(([k, label]) => `${label}: ${nf(d.radars_per_person[k] ?? 0)}`).join(', ') },
      ...RADARS.map(([k, , color]) => {
        const s = el('span');
        s.style.background = color;
        s.style.flexGrow = String(d.radars_per_person[k] ?? 0);
        s.style.flexBasis = '0';
        return s;
      }));
    return {
      aside: sampleBadge(radars, 'people', FEW),
      body: [
        d.weeks.length ? columns({ width: chartW(), height: 200, items: d.weeks.map((w, i) => ({
          label: shortDate(w.week), value: w.reassessments, color: i === thisWeek ? 'var(--chartFocus1)' : undefined,
          tip: [`Week of ${shortDate(w.week)}${i === thisWeek ? ' (this week)' : ''}`, ['Reassessments', nf(w.reassessments)]],
        })), labelEvery: d.weeks.length > 8 ? 2 : undefined }) : null,
        el('div', { class: 'an-radars' },
          el('div', {}, el('span', { class: 'a-tl', textContent: 'Radars per person' }), bar,
            legend(...RADARS.map(([k, label, color]): [string, string] => [`${label} ${nf(d.radars_per_person[k] ?? 0)}`, color]))),
          mini('Out of date', nf(d.out_of_date), `last radar older than 180 days · ${formatPercent(pct(d.out_of_date, radars))} of people with a radar`)),
      ],
    };
  });

  const active = anCard({ title: 'Do full profiles stay more active?', wide: true, aside: info('p_active') }, async () => {
    const d = await pr();
    if (!d.people) return empty('Nobody yet.');
    const by = new Map(d.groups.map((g) => [g.grp, g]));
    return {
      aside: sampleBadge(d.people, 'people', FEW),
      body: [dataTable({
        columns: [{ label: 'Profile complete', width: 'minmax(0,1.6fr)' }, { label: 'People', width: '90px', align: 'end' }, { label: 'Active last 30 days', width: '150px', align: 'end' },
          { label: 'Jumps logged, avg', width: '140px', align: 'end' }, { label: 'Reassessed', width: '110px', align: 'end' }],
        rows: GROUPS.map(([k, label]) => {
          const g = by.get(k);
          const n = g?.people ?? 0;
          return { cells: [label, nf(n), n ? formatPercent(pct(g?.active_30d ?? 0, n)) : '–', n ? nf(g?.jumps_avg ?? 0, 1) : '–', n ? formatPercent(pct(g?.reassessed ?? 0, n)) : '–'] };
        }),
      }),
      el('p', { class: 'a-card-sub', textContent: 'A link, not proof of cause: active jumpers are also more likely to fill in their profile.' })],
    };
  });

  return [kpis, el('div', { class: 'an-cards two' }, buckets, fields, reassess, active)];
}
