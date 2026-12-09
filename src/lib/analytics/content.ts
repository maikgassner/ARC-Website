// Analytics tab Users & content.
import { el, toast, errorText } from '../admin';
import { segmented, pillSelect, asyncTile, sampleBadge, countOf, inlineEmpty, dataTable, button, formatPercent, dayDate } from '../adminUi';
import { pairColumns, hbars, funnel, nf, dur } from '../charts';
import { type FlowReport, type Month, type Num, type Report, type Ux } from './types';
import { MIN_N, anCard, cached, chartW, days, empty, legend, mini, page, pct, sum, unfilteredSub } from './core';

// ── Users & content (was Reports: admin_report, admin_ux_report, admin_flow_report) ──
export const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });
let nameToCode: Map<string, string> | null = null;
let reportMonths = 12;
// Countries: the app stores ISO codes ("CH"), DZs a name ("Switzerland").
// Both become one English name with a flag.
export function countryLabel(code: string | null, dzCountry: string | null): { key: string; label: string } {
  if (!nameToCode) {
    nameToCode = new Map();
    for (let a = 65; a <= 90; a++) for (let b = 65; b <= 90; b++) {
      const c = String.fromCharCode(a, b);
      const n = regionNames.of(c);
      if (n && n !== c) nameToCode.set(n.toLowerCase(), c);
    }
    for (const [alias, c] of Object.entries({ usa: 'US', 'united states of america': 'US', uk: 'GB', 'great britain': 'GB', england: 'GB', 'czech republic': 'CZ', holland: 'NL', 'the netherlands': 'NL', 'south korea': 'KR', russia: 'RU', 'türkiye': 'TR', turkey: 'TR' }))
      nameToCode.set(alias, c);
  }
  const c = code ?? (dzCountry ? nameToCode.get(dzCountry.trim().toLowerCase()) : undefined);
  if (c && /^[A-Z]{2}$/.test(c)) return { key: c, label: `${String.fromCodePoint(...[...c].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65))}  ${regionNames.of(c) ?? c}` };
  if (dzCountry) return { key: dzCountry, label: dzCountry };
  return { key: '?', label: 'Unknown' };
}
export const monthShort = (m: string) => dayDate(`${m}-01`).toLocaleDateString('en-GB', { month: 'short' });
export const monthLong = (m: string) => dayDate(`${m}-01`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
export const FIRST_YEAR = 2026; // Arc's first users: no earlier year.
let tableYear = new Date().getFullYear();
let countryMonth = 'all';
export const minutes = (m: Num) => (m == null ? '–' : dur(m * 60));

export function content(): Node[] {
  const rep = cached<Report>('admin_report', () => ({ p_months: reportMonths }), String(reportMonths));
  const ux = cached<Ux>('admin_ux_report', () => ({ p_days: days() }));
  const fr = cached<FlowReport>('admin_flow_report', () => ({ p_days: days() }));

  const tiles = el('section', { class: 'an-kpis', 'aria-label': 'All time' },
    ...([['Active, last 7 days', 'active_7d'], ['Jumps', 'jumps'], ['Tunnel sessions', 'tunnel_sessions'], ['Messages', 'messages'], ['Signed jumps', 'signed_jumps']] as const)
      .map(([label, k]) => asyncTile({ label }, async () => ({ value: (await rep()).totals[k] ?? 0, note: k === 'active_7d' ? 'opened Arc, any version' : 'all time' }))));

  const perMonth = anCard({ title: 'Users per month', sub: 'New accounts and people who opened Arc (any app version), bots left out.', wide: true,
    aside: el('div', { class: 'a-card-aside' },
      segmented({ label: 'Months', value: String(reportMonths), options: [{ value: '6', label: '6 months' }, { value: '12', label: '12 months' }, { value: '24', label: '24 months' }], onChange: (v) => { reportMonths = Number(v); page.render(); } }),
      button({ label: 'Download CSV', kind: 'secondary', small: true, onClick: () => { void rep().then(downloadCsv, (e: unknown) => toast(errorText(e instanceof Error ? e.message : String(e)))); } })) }, async () => {
    const r = await rep();
    if (!r.monthly.length) return empty('No months yet.');
    return {
      body: [pairColumns({ width: chartW(), names: ['New users', 'Active users'], items: r.monthly.map((m, i) => ({ label: monthShort(m.month), sub: i === 0 || m.month.endsWith('-01') ? m.month.slice(0, 4) : undefined, a: m.new_users, b: m.active_users })) }),
        legend(['New users', 'var(--chartFocus1)'], ['Active users', 'var(--chartFocus2)'])],
    };
  });

  const MONTH_COLS: [keyof Month | 'jumps_split', string][] = [
    ['month', 'Month'], ['new_users', 'New users'], ['active_users', 'Active'], ['jumps_split', 'Jumps (log · old · import)'],
    ['jumpers_logging', 'Jumpers logging'], ['tunnel_sessions', 'Tunnel'], ['messages', 'Messages'], ['chatters', 'Chatting'],
    ['sign_requests', 'Sign requests'], ['jumps_signed', 'Signed'], ['friendships', 'Friendships'], ['posts', 'Posts'], ['reviews', 'Reviews'],
  ];
  const thisYear = new Date().getFullYear();
  const yearSwitch = el('div', { class: 'an-year' },
    el('button', { type: 'button', class: 'a-btn secondary small', 'aria-label': 'Previous year', textContent: '‹', disabled: tableYear <= FIRST_YEAR, onclick: () => { tableYear--; page.render(); } }),
    el('strong', { textContent: String(tableYear) }),
    el('button', { type: 'button', class: 'a-btn secondary small', 'aria-label': 'Next year', textContent: '›', disabled: tableYear >= thisYear, onclick: () => { tableYear++; page.render(); } }));
  const monthly = anCard({ title: 'Month by month', sub: 'Jumps by date added to Arc: logged, old jumps added by hand and imported. The split and active users count from migration 0101 on.', wide: true, aside: yearSwitch }, async () => {
    const back = (thisYear - tableYear) * 12 + new Date().getMonth() + 1;
    const r = await cached<Report>('admin_report', () => ({ p_months: back }), String(back))();
    const months = r.monthly.filter((m) => m.month.startsWith(`${tableYear}-`)).reverse();
    if (!months.length) return empty(`Nothing in ${tableYear}.`);
    const num = (v: number) => el('td', { class: v ? undefined : 'zero', textContent: nf(v) });
    return {
      body: [el('div', { class: 'an-scroll' }, el('table', { class: 'an-table' },
        el('thead', {}, el('tr', {}, ...MONTH_COLS.map(([, h]) => el('th', { scope: 'col', textContent: h })))),
        el('tbody', {}, ...months.map((m) => el('tr', {}, ...MONTH_COLS.map(([k]) => {
          if (k === 'month') return el('td', { textContent: monthShort(m.month) });
          if (k === 'jumps_split') return el('td', { class: m.jumps ? undefined : 'zero' }, nf(m.jumps), m.jumps ? el('small', { textContent: `${nf(m.jumps_log)} · ${nf(m.jumps_backfill)} · ${nf(m.jumps_import)}` }) : null);
          return num(m[k] as number);
        }))))))],
    };
  });

  const countries = anCard({ title: 'New users by country', sub: 'From the phone\'s region at sign-up. Older accounts use their home DZ\'s country until they next open Arc.' }, async () => {
    const r = await rep();
    const ms = [...r.monthly].reverse().map((m) => m.month);
    if (countryMonth !== 'all' && !ms.includes(countryMonth)) countryMonth = 'all';
    const by = new Map<string, { label: string; users: number }>();
    for (const c of r.countries.filter((x) => countryMonth === 'all' || x.month === countryMonth)) {
      const { key, label } = countryLabel(c.code, c.dz_country);
      const cur = by.get(key) ?? { label, users: 0 };
      cur.users += c.users;
      by.set(key, cur);
    }
    const list = [...by.values()].sort((a, b) => b.users - a.users);
    const total = sum(list, (c) => c.users);
    const pick = pillSelect({ label: 'Month', value: countryMonth, options: [{ value: 'all', label: 'All time' }, ...ms.map((m) => ({ value: m, label: monthLong(m) }))], onChange: (v) => { countryMonth = v; page.render(); } });
    return {
      aside: pick,
      body: [list.length ? hbars(list.slice(0, 15).map((c) => ({ label: c.label, value: c.users, of: total })), { pct: true }) : inlineEmpty('No new users in this month.')],
    };
  });

  const SETUP: [string, string][] = [
    ['accounts', 'Account created'], ['with_name', 'Name set'], ['with_home_dz', 'Home DZ set'], ['with_skills', 'Skills rated'],
    ['with_photo', 'Profile photo'], ['with_gear', 'Gear added'], ['with_license', 'License added'],
    ['with_entry', 'First jump or session'], ['with_10_jumps', '10+ jumps in Arc'], ['with_friend', 'Has a friend'], ['with_message', 'Sent a message'],
  ];
  const setup = anCard({ title: 'Profile setup', sub: 'How far accounts get, of all accounts. Shows where people stop setting up.' }, async () => {
    const s = (await rep()).setup;
    const total = s.accounts ?? 0;
    if (!total) return empty('No accounts yet.');
    return { aside: sampleBadge(total, 'accounts', MIN_N), body: [hbars(SETUP.map(([k, label]) => ({ label, value: s[k] ?? 0, of: total })), { pct: true })] };
  });

  const topDzs = anCard({ title: 'Top dropzones', sub: 'Jumps added in the last 30 days.' }, async () => {
    const r = await rep();
    if (!r.top_dzs.length) return empty('No jumps in the last 30 days.');
    return {
      body: [dataTable({
        columns: [{ label: 'Dropzone', width: 'minmax(0,2fr)' }, { label: 'Jumps', width: '70px', align: 'end' }, { label: 'Jumpers', width: '70px', align: 'end' }],
        rows: r.top_dzs.map((d) => ({ cells: [d.dz, nf(d.jumps), nf(d.jumpers)] })),
      })],
    };
  });

  const premium = anCard({ title: 'Premium funnel', sub: unfilteredSub('People in this period. Real purchases come with the store integration, dev previews count as bought.') }, async () => {
    const p = (await ux()).paywall;
    if (!p.viewed) return empty('Nobody opened the Premium page in this period.');
    const src = Object.entries(p.sources).map(([k, v]) => `${k} ${nf(v)}`).join(' · ');
    const plans = Object.entries(p.plans).map(([k, v]) => `${k} ${nf(v)}`).join(' · ');
    return {
      aside: sampleBadge(p.viewed, 'people', MIN_N),
      body: [funnel([{ label: 'Saw the Premium page', value: p.viewed }, { label: 'Picked a plan', value: p.selected }, { label: 'Tapped buy', value: p.tapped }, { label: 'Bought', value: p.purchased }]),
        (src || plans) && el('p', { class: 'a-card-sub', textContent: [src && `Opened from: ${src}`, plans && `Plans bought: ${plans}`].filter(Boolean).join('. ') })],
    };
  });

  const GROUP_LABEL: Record<string, string> = { belly: 'Belly', freefly: 'Freefly', angle: 'Angle', canopy: 'Canopy', tunnel: 'Bodyfly Indoor', wingsuit: 'Wingsuit Sky', ws_tunnel: 'Wingsuit Indoor', swoop: 'Swoop', crw: 'Canopy formation', accuracy: 'Accuracy' };
  const AT_LABEL: Record<string, string> = { 'skill-intro': 'Intro', 'skill-interests': 'What do you fly?', 'skill-overview': 'Overview', 'skill-total': 'Total tunnel time', 'skill-chart': 'Chart' };
  const skill = anCard({ title: 'Skill assessment', sub: unfilteredSub('Started, finished and typical time, in onboarding and as a re-assessment.'), wide: true }, async () => {
    const f = (await fr()).skill;
    const on = f.contexts.find((c) => c.context === 'onboarding');
    const re = f.contexts.find((c) => c.context === 'reassess');
    if (!on && !re) return empty('No skill assessments in this period.');
    return {
      body: [
        el('div', { class: 'an-minis' },
          mini('Started in onboarding', nf(on?.started ?? 0)),
          mini('Reached the chart', on?.started ? formatPercent(pct(on.finished, on.started)) : '–', 'in onboarding'),
          mini('Typical time', minutes(on?.median_min ?? null), 'in onboarding'),
          mini('Re-assessments', nf(re?.started ?? 0), countOf(re?.users ?? 0, 'people')),
          mini('Typical time', minutes(re?.median_min ?? null), 're-assessment'),
          mini('Saved for later', nf((on?.finish_later ?? 0) + (re?.finish_later ?? 0)))),
        f.groups.length ? dataTable({
          columns: [{ label: 'Discipline', width: 'minmax(0,2fr)' }, { label: 'Opened', width: '80px', align: 'end' }, { label: 'Picked up again', width: '120px', align: 'end' }, { label: 'Finished', width: '110px', align: 'end' }, { label: 'Typical time', width: '100px', align: 'end' }],
          rows: f.groups.map((g) => ({ cells: [GROUP_LABEL[g.grp] ?? g.grp, nf(g.opened), nf(g.resumed), `${nf(g.done)} · ${formatPercent(pct(g.done, g.opened))}`, minutes(g.median_min)] })),
        }) : null,
      ],
    };
  });
  const stops = anCard({ title: 'Where people stop the assessment', sub: 'The screen they were on when they tapped Finish later, closed it or skipped on.' }, async () => {
    const f = (await fr()).skill;
    if (!f.left_at.length) return empty('Nobody stopped halfway yet.');
    return { aside: sampleBadge(sum(f.left_at, (x) => x.times), 'times', MIN_N), body: [hbars(f.left_at.map((x) => ({ label: `${AT_LABEL[x.at] ?? x.at} · ${x.context === 'reassess' ? 're-assessment' : 'onboarding'}`, value: x.times })))] };
  });
  const reassess = anCard({ title: 'Re-assessments per person' }, async () => {
    const f = (await fr()).skill;
    const people = sum(f.reassess_per_person, (x) => x.people);
    if (!people) return empty('No re-assessments yet.');
    return { aside: sampleBadge(people, 'people', MIN_N), body: [hbars(f.reassess_per_person.map((x) => ({ label: x.n >= 3 ? '3 times or more' : x.n === 1 ? 'Once' : 'Twice', value: x.people, of: people })), { pct: true })] };
  });

  const KIND: Record<string, string> = { scan: 'Photo scan', file: 'Excel / CSV', draft: 'Draft continued' };
  const imports = anCard({ title: 'Logbook import', sub: unfilteredSub('One row per visit of the import. Saved = jumps into the logbook (checked one by one, by a decision, automatically or "Import all").'), wide: true }, async () => {
    const im = (await fr()).import;
    const kind = (k: string) => im.kinds.find((x) => x.kind === k);
    if (!im.kinds.length) return empty('No imports in this period.');
    return {
      body: [
        el('div', { class: 'an-minis' },
          mini('Photo scans', nf(kind('scan')?.imports ?? 0), countOf(kind('scan')?.users ?? 0, 'people')),
          mini('File imports', nf(kind('file')?.imports ?? 0), countOf(kind('file')?.users ?? 0, 'people')),
          mini('Drafts picked up', nf(im.misc.drafts_opened + im.misc.drafts_joined)),
          mini('Jumps saved', nf(sum(im.kinds, (x) => x.saved))),
          mini('Imports per session', nf(im.misc.imports_per_session, 1)),
          mini('Photos', `${nf(im.misc.photos_camera)} · ${nf(im.misc.photos_album)}`, 'camera · album')),
        dataTable({
          columns: [{ label: 'Kind', width: 'minmax(0,1.6fr)' }, { label: 'Visits', width: '60px', align: 'end' }, { label: 'Typical time', width: '90px', align: 'end' }, { label: 'Checked each', width: '90px', align: 'end' },
            { label: 'Saved', width: '60px', align: 'end' }, { label: 'Automatic', width: '80px', align: 'end' }, { label: 'Import all', width: '80px', align: 'end' }, { label: 'Decisions', width: '80px', align: 'end' }, { label: 'Skipped', width: '70px', align: 'end' }],
          rows: im.kinds.map((k) => ({ cells: [KIND[k.kind] ?? k.kind, nf(k.imports), minutes(k.median_min), `${nf(k.avg_reviewed, 1)} per visit`, nf(k.saved), nf(k.auto), nf(k.quick), nf(k.decisions), nf(k.dropped)] })),
        }),
      ],
    };
  });
  const visits = anCard({ title: 'How import visits end' }, async () => {
    const ks = (await fr()).import.kinds;
    const total = sum(ks, (x) => x.imports);
    if (!total) return empty('No imports yet.');
    return {
      aside: sampleBadge(total, 'visits', MIN_N),
      body: [hbars(([['All done', sum(ks, (x) => x.done)], ['Saved as a draft', sum(ks, (x) => x.to_draft)], ['Discarded', sum(ks, (x) => x.discarded)], ['Left without deciding', sum(ks, (x) => x.left_open)]] as [string, number][])
        .map(([label, value]) => ({ label, value, of: total })), { pct: true })],
    };
  });
  const pages = anCard({ title: 'Scanned pages' }, async () => {
    const pg = (await fr()).import.pages;
    if (!pg.pages) return empty('No pages scanned yet.');
    return {
      aside: sampleBadge(pg.pages, 'pages', MIN_N),
      body: [hbars([
        { label: 'Pages read', value: pg.pages, of: pg.pages }, { label: 'Could not be read', value: pg.failed, of: pg.pages }, { label: 'Had to be turned', value: pg.turned, of: pg.pages },
      ], { pct: true }),
      el('p', { class: 'a-card-sub', textContent: `${nf(pg.rows)} jumps found · ${nf(pg.reread)} pages read again · typical ${pg.median_s_per_page != null ? `${nf(pg.median_s_per_page)} s` : '–'} per page` })],
    };
  });

  return [tiles, el('div', { class: 'an-cards' }, perMonth, monthly, countries, setup, topDzs, premium, skill, stops, reassess, imports, visits, pages)];
}

export function downloadCsv(r: Report) {
  const keys = Object.keys(r.monthly[0] ?? {}) as (keyof Month)[];
  const lines = [keys.join(','), ...r.monthly.map((m) => keys.map((k) => m[k]).join(','))];
  const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
  const a = el('a', { href: url, download: `arc-report-${new Date().toISOString().slice(0, 10)}.csv` });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
