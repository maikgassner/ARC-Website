// Analytics tab Overview.
import { el } from '../admin';
import { asyncTile, sampleBadge, inlineEmpty, progressBar, formatNumber, formatPercent, NotAvailable, dayDate, type TileData } from '../adminUi';
import { lineChart, columns, hbars, funnel, heatmap, weekHeatmap, weekPeak, weekScale, nf, dur } from '../charts';
import { type Cohort, type JumpsBySource, type Num, type Onboarding, type Overview, type Report, type ScreenRow, type Screens, type Usage, type Ux } from './types';
import { DEF, MIN_N, MissingFunction, UPDATE_NOTE, anCard, cached, chartW, days, deltaPct, empty, filtered, info, legend, mini, mmss, orderedSteps, page, pct, range, screenName, shortDate, stepName, sum, unfilteredSub } from './core';

// ── Overview ───────────────────────────────────────────────────────
// Screens per feature (app routes in ARC/app). The busiest screen counts.
export const FEATURES: [string, string[]][] = [
  ['Log a jump', ['/log-jump', '/log-action']],
  ['Logbook', ['/logbook', '/jump-detail', '/edit-jumps']],
  ['Home feed', ['/']],
  ['Map & places', ['/map', '/location', '/places', '/place-locals']],
  ['Statistics', ['/statistics', '/tunnel-statistics']],
  ['Profile & documents', ['/profile', '/edit-profile', '/license', '/aad', '/insurance-medical', '/insurance-liability', '/emergency-medical']],
  ['Gear & rigs', ['/gear', '/gear-jumps', '/suits', '/suit', '/suit-jumps', '/reserve-repack', '/canopy-history']],
  ['Messages', ['/messages', '/chat', '/arc-chat']],
  ['Friends', ['/friends-list', '/skydiver-profile']],
  ['Events', ['/events', '/event-detail', '/create-event']],
  ['Signatures', ['/sign-requests', '/sign-review', '/sign-by-hand']],
  ['Import jumps', ['/import-jumps']],
  ['Premium', ['/premium']],
];
export const ACTION_LABEL: Record<string, string> = {
  jump_logged: 'Jumps logged', jumps_imported: 'Imports', tunnel_logged: 'Tunnel sessions', signature_requested: 'Signatures requested',
  post_created: 'Posts', stats_filter_used: 'Statistics filtered', weather_day_opened: 'Weather days opened', paywall_viewed: 'Premium page seen',
  plan_selected: 'Plans picked', purchase_tapped: 'Buy tapped', purchase_completed: 'Premium bought', restore_tapped: 'Restore tapped',
};
export const HIST_BUCKETS = ['<30 s', '30–60 s', '1–3 min', '3–10 min', '10–30 min', '30+ min'];

export function overview(): Node[] {
  const ov = cached<Overview>('admin_an_overview', range);
  const onb = cached<Onboarding>('admin_an_onboarding', range);
  const scr = cached<Screens>('admin_an_screens', range);
  const rep = cached<Report>('admin_report', () => ({ p_months: 1 }), '1');
  const ux = cached<Ux>('admin_ux_report', () => ({ p_days: days() }));
  const usageRpc = cached<Usage>('admin_an_usage', range);
  // null while this database doesn't have admin_an_usage (PROD before 0211):
  // its tile and heatmap hide, jumps and actions fall back to admin_ux_report.
  const usage = (): Promise<Usage | null> => usageRpc().catch((e: unknown) => { if (e instanceof MissingFunction) return null; throw e; });
  void ov().then((d) => page.fillVersions(d.versions), () => undefined);

  const kpis = el('section', { class: 'an-kpis', 'aria-label': 'Key numbers' },
    asyncTile({ label: 'Total users', info: DEF.total }, async (): Promise<TileData> => {
      const [r, o] = await Promise.all([rep(), ov()]);
      return { value: r.totals.users ?? 0, delta: { text: `+${formatNumber(o.totals.new_users)}`, dir: o.totals.new_users ? 'up' : 'flat' }, note: 'new in this period' };
    }),
    asyncTile({ label: 'Active, last 30 days', info: DEF.mau }, async () => {
      const [r, o] = await Promise.all([rep(), ov()]);
      const all = r.totals.users ?? 0;
      return { value: o.mau, note: all ? `${formatPercent(pct(o.mau, all))} of all users` : undefined };
    }),
    asyncTile({ label: 'Active today', info: DEF.today }, async () => {
      const o = await ov();
      const today = o.daily[o.daily.length - 1];
      const week = o.daily[o.daily.length - 8];
      if (!today) return { value: '–', note: 'No days yet' };
      const wd = dayDate(String(today.day)).toLocaleDateString('en-GB', { weekday: 'short' });
      const diff = week ? today.dau - week.dau : null;
      return {
        value: today.dau,
        delta: diff == null ? undefined : { text: `${diff > 0 ? '+' : diff < 0 ? '−' : '±'}${formatNumber(Math.abs(diff))}`, dir: diff > 0 ? 'up' : diff < 0 ? 'down' : 'flat' },
        note: diff == null ? 'so far today' : `vs. last ${wd}`,
      };
    }),
    asyncTile({ label: 'Stickiness', info: DEF.stickiness }, async () => {
      const o = await ov();
      const avg = o.daily.length ? sum(o.daily, (x) => x.dau) / o.daily.length : 0;
      return o.mau ? { value: formatNumber(pct(avg, o.mau)), unit: '%', note: 'daily / monthly' } : { value: '–', note: 'Nobody active yet' };
    }),
    asyncTile({ label: 'Typical session', info: DEF.median_session }, async () => {
      const o = await ov();
      return { value: dur(o.totals.median_session_s), delta: deltaPct(o.totals.median_session_s, o.previous.median_session_s), note: `p90 ${dur(o.totals.p90_session_s)}` };
    }),
    asyncTile({ label: 'Time per day', info: DEF.time_day }, async (): Promise<TileData> => {
      const u = await usage();
      if (!u) throw new NotAvailable();
      const now = u.time_per_day.median_min, before = u.time_per_day_prev.median_min;
      if (now == null) return { value: '–', note: 'No screen time yet' };
      const diff = before == null ? null : Number(now) - Number(before);
      const flat = diff != null && Math.abs(diff) < 0.05;
      return {
        value: nf(now, now < 10 ? 1 : 0), unit: 'min', note: 'per active user',
        delta: diff == null ? undefined : { text: flat ? '±0 min' : `${diff > 0 ? '+' : '−'}${nf(Math.abs(diff), 1)} min`, dir: flat ? 'flat' : diff > 0 ? 'up' : 'down' },
      };
    }),
    asyncTile({ label: 'Jumps saved', info: DEF.jumps }, async (): Promise<TileData> => {
      const u = await usage();
      const noFilter = filtered() ? '. Filters do not apply' : '';
      if (!u) {
        const x = await ux();
        const a = x.actions.find((y) => y.name === 'jump_logged');
        return { value: a?.times ?? 0, note: `${a ? `by ${formatNumber(a.users)} ${a.users === 1 ? 'person' : 'people'} in the app` : 'in the app'}${noFilter}` };
      }
      const total = (m: JumpsBySource) => sum(Object.values(m ?? {}), (v) => Number(v.jumps));
      const now = total(u.jumps.current), before = total(u.jumps.previous);
      const imported = Number(u.jumps.current?.import?.jumps ?? 0);
      return { value: now, delta: deltaPct(now, before), note: `${nf(now - imported)} logged · ${nf(imported)} imported${noFilter}` };
    }),
  );

  const active = anCard({ title: 'Active users', sub: 'People who opened Arc, per day and over the past 7 days. Flags: releases and your notes.', wide: true, aside: info('users') }, async () => {
    const d = await ov();
    if (!d.daily.length) return empty('No days yet.', UPDATE_NOTE);
    const iso = d.daily.map((x) => String(x.day).slice(0, 10));
    const markers = [
      ...d.markers.map((m) => ({ at: m.at, label: `${m.label ?? ''}${m.note ? ` · ${m.note}` : ''}`, kind: m.kind ?? undefined })),
      ...d.notes.map((n) => ({ at: String(n.at), label: n.text, kind: 'note' })),
    ];
    return {
      aside: legend(['Weekly active', 'var(--chartFocus1)'], ['Daily active', 'var(--chartFocus2)']),
      body: [lineChart({ labels: iso.map(shortDate), iso, markers, width: chartW(), height: 240, series: [
        { name: 'Weekly active', color: 'var(--chartFocus1)', values: d.daily.map((x) => x.wau) },
        { name: 'Daily active', color: 'var(--chartFocus2)', values: d.daily.map((x) => x.dau) },
      ], tipLabel: (i) => dayDate(iso[i]).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) })],
    };
  });

  const funnelCard = anCard({ title: 'Onboarding funnel', aside: info('funnel') }, async () => {
    const d = await onb();
    const steps = orderedSteps(d);
    if (!steps.length) return { sub: 'No onboarding runs in this period.', body: [inlineEmpty('No onboarding runs yet.', UPDATE_NOTE)] };
    let worst: { from: string; to: string; drop: number } | null = null;
    for (let i = 1; i < steps.length; i++) {
      const a = steps[i - 1].people, b = steps[i].people;
      const drop = a ? ((a - b) / a) * 100 : 0;
      if (drop > 0 && (!worst || drop > worst.drop)) worst = { from: stepName(steps[i - 1].step), to: stepName(steps[i].step), drop };
    }
    const started = d.started ?? steps[0].people;
    return {
      sub: `${formatNumber(started)} ${started === 1 ? 'person' : 'people'} started onboarding in this period`,
      aside: sampleBadge(started, 'people', MIN_N),
      body: [funnel(steps.map((s) => ({ label: stepName(s.step), value: s.people })), true),
        worst && el('p', { class: 'a-card-sub', textContent: `Biggest drop: ${worst.from} to ${worst.to} (${formatPercent(worst.drop)})` })],
    };
  });

  const mix = anCard({ title: 'New or returning?', sub: 'People per day: accounts younger than 7 days against older ones.' }, async () => {
    const d = await ov();
    if (!d.daily.length) return empty('No days yet.', UPDATE_NOTE);
    const iso = d.daily.map((x) => String(x.day).slice(0, 10));
    return {
      aside: legend(['Returning', 'var(--chartFocus2)'], ['New', 'var(--chartFocus1)']),
      body: [lineChart({ labels: iso.map(shortDate), iso, width: chartW(true), height: 240, series: [
        { name: 'Returning', color: 'var(--chartFocus2)', values: d.daily.map((x) => x.returning_people) },
        { name: 'New', color: 'var(--chartFocus1)', values: d.daily.map((x) => x.new_people) },
      ] })],
    };
  });

  const features = anCard({ title: 'Most used features', sub: 'People who used it at least once in this period', aside: info('features') }, async () => {
    const [s, o] = await Promise.all([scr(), ov()]);
    const byScreen = new Map<string, ScreenRow>();
    for (const r of s.screens) {
      const base = r.screen.split('#')[0];
      const cur = byScreen.get(base);
      byScreen.set(base, { ...(cur && cur.users >= r.users ? cur : r), views: r.views + (cur?.views ?? 0) });
    }
    const rows = FEATURES.map(([label, paths]) => {
      const hits = paths.map((p) => byScreen.get(p)).filter((r): r is ScreenRow => !!r);
      return { label, people: Math.max(0, ...hits.map((h) => h.users)), views: sum(hits, (h) => h.views) };
    }).filter((r) => r.views > 0).sort((a, b) => b.people - a.people);
    if (!rows.length) return empty('No screen views yet.', UPDATE_NOTE);
    const active = o.totals.users;
    return {
      aside: sampleBadge(active, 'people', MIN_N),
      body: [hbars(rows.map((r) => ({
        label: r.label, value: r.people, of: undefined,
        tip: [r.label, ['People, at least', nf(r.people)], ['Views', nf(r.views)], ...(active ? [['Of active people', formatPercent(pct(r.people, active))] as [string, string]] : [])],
      })), { fmt: (v) => `${nf(v)}${active ? `  ${formatPercent(pct(v, active))}` : ''}` })],
    };
  });

  const pages = anCard({ title: 'Most used pages', sub: 'Views and the median time people stay', aside: info('pages') }, async () => {
    const s = await scr();
    if (!s.screens.length) return empty('No screen views yet.', UPDATE_NOTE);
    const all = sum(s.screens, (r) => r.views);
    const top = [...s.screens].sort((a, b) => b.views - a.views).slice(0, 10);
    const max = top[0].views;
    return {
      aside: sampleBadge(all, 'views', MIN_N),
      body: [el('div', { class: 'an-scroll' }, el('table', { class: 'an-table' },
        el('thead', {}, el('tr', {}, el('th', { scope: 'col', textContent: 'Page' }), el('th', { scope: 'col', textContent: 'Views' }), el('th', { scope: 'col', textContent: 'Time' }), el('th', { scope: 'col', class: 'an-share', textContent: 'Share' }))),
        el('tbody', {}, ...top.map((r) => el('tr', { title: `${formatPercent(pct(r.views, all), 1)} of all views` },
          el('td', { textContent: screenName(r.screen) }), el('td', { textContent: nf(r.views) }), el('td', { textContent: mmss(r.median_s) }),
          el('td', { class: 'an-share' }, progressBar({ value: r.views, max, label: `${screenName(r.screen)}: ${formatPercent(pct(r.views, all), 1)} of all views`, showCount: false })))))))],
    };
  });

  const actionName = (name: string) => ACTION_LABEL[name] ?? name.replace(/_/g, ' ');
  const people = (n: number) => `${formatNumber(n)} ${n === 1 ? 'person' : 'people'}`;
  const actions = anCard({ title: 'Actions made', sub: 'Key actions in this period.', wide: true, aside: info('actions') }, async () => {
    const u = await usage();
    if (u) {
      // admin_an_usage: period and filters apply, with the period before.
      const list = u.actions.filter((a) => a.times > 0).slice(0, 12);
      const sub = `Key actions in this period, compared with the ${days()} days before.`;
      if (!list.length) return { sub, body: [inlineEmpty('Nothing done in this period yet.', UPDATE_NOTE)] };
      return { sub, body: [el('div', { class: 'an-minis' }, ...list.map((a) => mini(actionName(a.name), formatNumber(a.times), people(a.users), deltaPct(a.times, a.prev_times))))] };
    }
    // Before 0211: admin_ux_report, without filters and without the period before.
    const x = await ux();
    const list = x.actions.filter((a) => a.name !== 'notification_opened').slice(0, 12);
    const sub = unfilteredSub('Key actions in this period.');
    if (!list.length) return { sub, body: [inlineEmpty('Nothing done in this period yet.', UPDATE_NOTE)] };
    return { sub, body: [el('div', { class: 'an-minis' }, ...list.map((a) => mini(actionName(a.name), formatNumber(a.times), people(a.users))))] };
  });

  const hist = anCard({ title: 'Time spent per session', aside: info('hist') }, async () => {
    const d = await ov();
    const total = d.totals.sessions;
    if (!total) return { sub: 'No sessions in this period.', body: [inlineEmpty('No sessions yet.', UPDATE_NOTE)] };
    const counted = sum(HIST_BUCKETS, (b) => d.session_hist[b] ?? 0);
    return {
      sub: `${formatNumber(total)} sessions · median ${dur(d.totals.median_session_s)}`,
      aside: sampleBadge(total, 'sessions', MIN_N),
      body: [columns({ width: chartW(true), height: 240, fmt: (v) => formatPercent(v), items: HIST_BUCKETS.map((b) => {
        const n = d.session_hist[b] ?? 0;
        return { label: b, value: pct(n, counted), tip: [b, ['Sessions', nf(n)], ['Share', formatPercent(pct(n, counted))]] };
      }) })],
    };
  });

  const when = anCard({ title: 'When people use Arc', sub: 'Sessions by weekday and hour, Zurich time', aside: info('when') }, async () => {
    const u = await usage();
    if (!u) throw new NotAvailable();
    const total = sum(u.heatmap, (c) => c.sessions);
    if (!total) return { body: [inlineEmpty('No sessions yet.', UPDATE_NOTE)] };
    const peak = weekPeak(u.heatmap);
    return {
      aside: sampleBadge(total, 'sessions', MIN_N),
      body: [weekHeatmap(u.heatmap), el('div', { class: 'an-week-foot' }, weekScale(), peak && el('span', { textContent: `Peak: ${peak.day} ${peak.from} to ${peak.to}` }))],
    };
  });

  const changes = anCard({ title: 'What changed most?', sub: `This period against the ${days()} days before. Only measures with at least 5 before.` }, async () => {
    const d = await ov();
    const t = d.totals, p = d.previous;
    const list = ([
      ['Active people', t.users, p.users], ['Sessions', t.sessions, p.sessions], ['New accounts', t.new_users, p.new_users],
      ['Sessions per person', t.sessions_per_user, p.sessions_per_user], ['Typical session (s)', t.median_session_s, p.median_session_s],
    ] as [string, Num, Num][])
      .filter(([, a, b]) => a != null && b != null && b >= 5)
      .map(([l, a, b]) => ({ l, a: a as number, b: b as number, d: (((a as number) - (b as number)) / (b as number)) * 100 }))
      .sort((x, y) => Math.abs(y.d) - Math.abs(x.d));
    if (!list.length) return empty('Nothing to compare yet.', 'Needs at least 5 in the period before.');
    return {
      body: [hbars(list.map((c) => ({
        label: c.l, value: Math.abs(c.d), sub: `${nf(c.b, 1)} to ${nf(c.a, 1)}`, color: c.d > 0 ? 'var(--chartFocus1)' : 'var(--chartFocus3)',
        tip: [c.l, ['Before', nf(c.b, 1)], ['Now', nf(c.a, 1)], ['Change', `${c.d > 0 ? '+' : '−'}${formatPercent(Math.abs(c.d))}`]],
      })), { fmt: (v) => formatPercent(v) }),
        legend(['Went up', 'var(--chartFocus1)'], ['Went down', 'var(--chartFocus3)'])],
    };
  });

  const retention = anCard({ title: 'Retention by sign-up week', sub: 'Share of each week\'s new people who came back later. "1 of 2" = one of the two came back. Colour from 5 people on.', wide: true, aside: info('retention') }, async () => {
    const d = await ov();
    const ret = d.retention.filter((r) => r.n > 0);
    if (!ret.length) return empty('No sign-ups in the last 12 weeks.');
    const cols = ['Next day', 'In week 2', 'In weeks 3 and 4', 'In month 2'];
    const pairs = (r: Cohort): [number, number][] => [[r.d1, r.e1], [r.d7, r.e7], [r.d14, r.e14], [r.d30, r.e30]];
    return {
      aside: sampleBadge(sum(ret, (r) => r.n), 'people', MIN_N),
      body: [el('div', { class: 'an-scroll' }, heatmap(ret.slice().reverse().map((r) => ({
        label: shortDate(r.cohort), n: r.n,
        counts: pairs(r).map(([v, e]) => (e ? `${v} of ${e}` : null)),
        cells: pairs(r).map(([v, e]) => (e ? Math.round((v / e) * 100) : null)),
        ns: [r.e1, r.e7, r.e14, r.e30],
      })), cols))],
    };
  });

  return [kpis, el('div', { class: 'an-cards' }, active, funnelCard, mix, features, pages, actions, hist, when, changes, retention)];
}
