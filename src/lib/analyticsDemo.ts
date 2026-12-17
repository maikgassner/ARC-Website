// Made-up numbers for the local preview of Analytics: `npm run dev`, then
// /admin/analytics?demo. The page only uses this when import.meta.env.DEV is
// true, and everything is built inside analyticsDemoClient(), so none of it
// ships (check: grep the built dist for "Demo DZ").
import type { SupabaseClient } from '@supabase/supabase-js';
import { demoClient } from './demoClient';

type Json = Record<string, unknown>;

export function analyticsDemoClient(): SupabaseClient {
  // Same numbers on every reload: a tiny seeded random.
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const int = (a: number, b: number) => Math.round(a + rnd() * (b - a));
  const dayIso = (back: number) => new Date(Date.now() - back * 86400000).toISOString().slice(0, 10);

  const overview = (from: string, to: string): Json => {
    const n = Math.max(1, Math.round((new Date(to).getTime() - new Date(from).getTime()) / 86400000)) + 1;
    const daily = Array.from({ length: n }, (_, i) => {
      const back = n - 1 - i;
      const wd = new Date(Date.now() - back * 86400000).getDay();
      const dau = Math.round(105 + i * 0.9 + (wd === 6 || wd === 0 ? 38 : 0) + rnd() * 12);
      const newPeople = int(2, 9);
      return { day: dayIso(back), dau, wau: Math.round(250 + i * 2.2 + rnd() * 10), sessions: dau * 2, new_users: int(1, 6), new_people: newPeople, returning_people: dau - newPeople };
    });
    const cohorts = Array.from({ length: 8 }, (_, i) => {
      const back = (7 - i) * 7 + 3;
      const people = int(14, 28);
      const ago = back;
      const share = (p: number, due: boolean) => (due ? Math.round(people * p) : 0);
      return {
        cohort: dayIso(back), n: people,
        e1: ago >= 1 ? people : 0, d1: share(0.6, ago >= 1),
        e7: ago >= 7 ? people : 0, d7: share(0.45, ago >= 7),
        e14: ago >= 14 ? people : 0, d14: share(0.38, ago >= 14),
        e30: ago >= 30 ? people : 0, d30: share(0.3, ago >= 30),
      };
    });
    return {
      totals: { users: 612, sessions: 2940, median_session_s: 250, p90_session_s: 1260, sessions_per_user: 4.8, screens_per_session: 6.2, new_users: 86 },
      previous: { users: 561, sessions: 2610, median_session_s: 231, sessions_per_user: 4.7, new_users: 74 },
      daily, mau: 612,
      session_hist: { '<30 s': 310, '30–60 s': 420, '1–3 min': 690, '3–10 min': 810, '10–30 min': 520, '30+ min': 190 },
      retention: cohorts,
      markers: [{ at: `${dayIso(12)}T09:00:00Z`, label: '1.0.0+28', kind: 'build', note: 'Friend suggestions' }],
      notes: [{ id: 'n1', at: dayIso(5), text: 'Onboarding step 3 rebuilt', kind: null }],
      versions: ['1.0.0+27', '1.0.0+28'],
    };
  };

  const onboarding: Json = {
    started: 86, completed: 61,
    steps: [['welcome', 86, 6], ['register', 82, 41], ['verify_email', 79, 52], ['terms', 79, 8], ['about_name', 77, 14], ['about_licence', 72, 22],
      ['about_jumps', 70, 19], ['skill_intro', 66, 7], ['skill_interests', 63, 25], ['skill_chart', 58, 90], ['docs', 51, 33], ['done', 47, 2]]
      .map(([step, people, median_s]) => ({ step, people, median_s, p90_s: Number(median_s) * 3 })),
    left: [{ step: 'about_licence', to: 'background', people: 4 }, { step: 'skill_chart', to: 'close', people: 3 }, { step: 'register', to: 'back', people: 2 }],
    skips: [{ el: 'onboard.skip_docs', people: 19 }, { el: 'onboard.skip_photo', people: 12 }, { el: 'onboard.later_skills', people: 6 }],
    ttv: { signups: 86, chart_n: 58, log_n: 47, friend_n: 22, chart_median_min: 9.5, log_median_h: 20.5, log_p90_h: 140 },
    ttv_hist: { '< 1 h': 12, '< 1 day': 15, '1–7 days': 13, '7–30 days': 7, '30+ days': 0, 'none yet': 39 },
    groups: [{ grp: 'both', n: 41, e7: 33, d7: 21, e30: 12, d30: 6 }, { grp: 'chart only', n: 17, e7: 14, d7: 5, e30: 6, d30: 2 },
      { grp: 'log only', n: 6, e7: 5, d7: 3, e30: 2, d30: 1 }, { grp: 'neither', n: 22, e7: 18, d7: 2, e30: 7, d30: 0 }],
  };

  const flows = (flow: string): Json => ({
    summary: [['log_jump', 980, 902], ['onboard', 86, 47], ['sign_request', 140, 121], ['import_scan', 38, 24], ['add_friend', 120, 96], ['post', 64, 51]]
      .map(([f, started, completed]) => ({ flow: f, started, completed, left_: Number(started) - Number(completed), median_s: int(20, 160), p90_s: int(200, 600), people: Math.round(Number(started) * 0.6) })),
    flow,
    steps: [['form', 980, 40, 12], ['place', 950, 12, 3], ['details', 931, 35, 18], ['save', 902, 4, 0]].map(([step, reached, median_s, left]) => ({ step, reached, median_s, p90_s: Number(median_s) * 3, left })),
    left_at_start: 3,
    exits: { back: 31, background: 22, close: 18, finish_later: 7 },
    resumed: { left_total: 78, resumed: 29, median_gap_h: 5.5 },
    links: [{ from_step: 'form', to_step: 'place', times: 950 }, { from_step: 'place', to_step: 'details', times: 931 }, { from_step: 'details', to_step: 'save', times: 902 },
      { from_step: 'details', to_step: 'place', times: 64 }, { from_step: 'save', to_step: '(end)', times: 902 }],
    instances: 980, completed_instances: 902,
  });

  const screenRows: [string, number, number, number][] = [
    ['/', 9420, 540, 48], ['/logbook', 6105, 455, 72], ['/log-jump', 5230, 488, 95], ['/map', 3980, 371, 56], ['/jump-detail', 3310, 402, 31],
    ['/location', 2140, 288, 44], ['/statistics', 1870, 298, 80], ['/profile', 1650, 214, 27], ['/messages', 1420, 131, 65], ['/chat', 1310, 120, 70],
    ['/gear', 980, 176, 40], ['/map#search', 870, 190, 12], ['/import-jumps', 210, 41, 240], ['/premium', 160, 96, 22], ['/events', 140, 60, 35],
  ];
  const screens: Json = {
    screens: screenRows.map(([screen, views, users, median_s]) => ({
      screen, views, users, median_s, p90_s: median_s * 4, exit_pct: int(4, 38), back_fast_pct: int(1, 14), load_p90_ms: int(300, 2600), errors: int(0, 12), crashes: int(0, 2), rage: int(0, 9),
    })),
    ui: [{ el: 'logbook.filter', times: 410, users: 120 }, { el: 'map.search', times: 870, users: 190 }, { el: 'home.weather', times: 260, users: 140 }, { el: 'log_jump.copy_last', times: 610, users: 210 }],
  };

  const friction: Json = {
    screens: screenRows.slice(0, 10).map(([screen, views], i) => ({
      screen, views, score: 70 - i * 6, reliable: views >= 20, errors: int(0, 12), rage: int(0, 9), hesitations: int(0, 20),
      parts: { drop: int(2, 20), errors: int(0, 15), rage: int(0, 10), back: int(0, 10), hesitate: int(0, 8), slow: int(0, 8), load: int(0, 4) },
    })),
    fields: [{ field: 'exit_altitude', flow: 'log_jump', errors: 41, people: 30 }, { field: 'email', flow: 'onboard', errors: 18, people: 15 }],
    forms: [{ flow: 'log_jump', last_field: 'notes', times: 22 }, { flow: 'event_create', last_field: 'date', times: 6 }],
    errors: [{ screen: '/log-jump', title: 'save_failed', times: 9 }],
    requests: [{ op: 'jumps.insert', code: '500', times: 4 }],
    crashes: [],
    hesitations: [{ flow: 'onboard', step: 'about_licence', times: 17 }],
    slow_load: { exit_pct_slow: 21.4, n_slow: 340, exit_pct_fast: 9.8, n_fast: 6120 },
  };

  const compare: Json = {
    releases: [
      { release: '1.0.0+27', version: '1.0.0+27', update_id: null, first_seen: `${dayIso(40)}T08:00:00Z`, sessions: 1200, median_session_s: 228, errors_per_session: 0.12, crash_sessions: 3, flow_completion_pct: 81.2 },
      { release: 'a1b2c3d4e5', version: '1.0.0+28', update_id: 'a1b2c3d4e5', first_seen: `${dayIso(12)}T09:00:00Z`, sessions: 1740, median_session_s: 250, errors_per_session: 0.08, crash_sessions: 1, flow_completion_pct: 84.6 },
    ],
  };

  const months = (n: number) => Array.from({ length: n }, (_, i) => {
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - (n - 1 - i));
    const m = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const grown = i >= n - 3;
    const jumps = grown ? int(900, 1600) : 0;
    return {
      month: m, new_users: grown ? int(60, 140) : 0, active_users: grown ? int(200, 620) : 0, jumps, jumps_log: Math.round(jumps * 0.6), jumps_backfill: Math.round(jumps * 0.1),
      jumps_import: jumps - Math.round(jumps * 0.6) - Math.round(jumps * 0.1), jumpers_logging: grown ? int(80, 300) : 0, tunnel_sessions: grown ? int(40, 120) : 0,
      messages: grown ? int(300, 900) : 0, chatters: grown ? int(40, 130) : 0, sign_requests: grown ? int(30, 90) : 0, jumps_signed: grown ? int(40, 180) : 0,
      friendships: grown ? int(60, 160) : 0, posts: grown ? int(20, 80) : 0, reviews: grown ? int(4, 20) : 0,
    };
  });
  const report = (n: number): Json => ({
    generated_at: new Date().toISOString(),
    totals: { users: 1284, active_7d: 402, active_30d: 612, jumps: 48120, tunnel_sessions: 2210, messages: 9640, signed_jumps: 3120 },
    monthly: months(Math.max(1, n)),
    countries: [['CH', null, 512], ['DE', null, 301], ['AT', null, 122], [null, 'Spain', 64], ['US', null, 41], [null, null, 9]]
      .map(([code, dz_country, users]) => ({ month: months(1)[0].month, code, dz_country, users })),
    setup: { accounts: 1284, with_name: 1240, with_home_dz: 1010, with_skills: 880, with_photo: 640, with_gear: 410, with_license: 520, with_entry: 930, with_10_jumps: 610, with_friend: 700, with_message: 450 },
    top_dzs: [['Skydive Zürich', 612, 88], ['Demo DZ Ticino', 410, 51], ['Skydive Empuriabrava', 388, 97], ['Paraclub Beromünster', 240, 33]].map(([dz, jumps, jumpers]) => ({ dz, jumps, jumpers })),
  });

  const ux: Json = {
    totals: { users: 612, sessions: 2940 },
    actions: [['jump_logged', 3960, 488], ['jumps_imported', 52, 41], ['tunnel_logged', 318, 96], ['post_created', 214, 120], ['signature_requested', 176, 90],
      ['weather_day_opened', 97, 60], ['stats_filter_used', 420, 140], ['paywall_viewed', 160, 96], ['plan_selected', 41, 38], ['purchase_completed', 12, 12]]
      .map(([name, times, users]) => ({ name, times, users })),
    paywall: { viewed: 96, selected: 38, tapped: 19, purchased: 12, sources: { profile: 51, statistics: 30, import: 15 }, plans: { yearly: 9, monthly: 3 } },
  };

  // admin_an_usage (0211): evenings and weekends busier, mornings quiet.
  const usage: Json = {
    time_per_day: { median_min: 11, mean_min: 14.2, user_days: 3120 },
    time_per_day_prev: { median_min: 12, mean_min: 14.9, user_days: 2840 },
    heatmap: Array.from({ length: 7 }, (_, d) => Array.from({ length: 24 }, (_, h) => {
      const weekend = d >= 5;
      const base = h < 6 ? 0 : h < 9 ? 2 : h < 17 ? (weekend ? 14 : 6) : h < 22 ? (weekend ? 26 : 12) : 4;
      return { dow: d + 1, hour: h, sessions: base ? base + int(0, 6) : 0 };
    })).flat().filter((c) => c.sessions > 0),
    actions: [['jump_logged', 3960, 488, 3480, 455], ['jumps_imported', 52, 41, 37, 30], ['tunnel_logged', 318, 96, 338, 101], ['post_created', 214, 120, 176, 98],
      ['signature_requested', 176, 90, 134, 77], ['weather_day_opened', 97, 60, 100, 58], ['stats_filter_used', 420, 140, 388, 131], ['paywall_viewed', 160, 96, 150, 90]]
      .map(([name, times, users, prev_times, prev_users]) => ({ name, times, users, prev_times, prev_users })),
    jumps: {
      current: { log: { jumps: 3960, people: 488 }, backfill: { jumps: 310, people: 64 }, import: { jumps: 852, people: 41 } },
      previous: { log: { jumps: 3480, people: 455 }, backfill: { jumps: 250, people: 51 }, import: { jumps: 610, people: 30 } },
      filtered: false,
    },
  };

  const flowReport: Json = {
    skill: {
      contexts: [{ context: 'onboarding', started: 70, users: 70, finished: 58, median_min: 4.2, finish_later: 6 }, { context: 'reassess', started: 41, users: 33, finished: 37, median_min: 2.1, finish_later: 2 }],
      left_at: [{ at: 'skill-interests', context: 'onboarding', times: 6 }, { at: 'skill-chart', context: 'reassess', times: 2 }],
      groups: [['belly', 61, 4, 55, 1.2], ['freefly', 38, 2, 33, 1.6], ['canopy', 52, 1, 50, 0.8], ['tunnel', 19, 0, 17, 1.1]].map(([grp, opened, resumed, done, median_min]) => ({ grp, opened, resumed, done, median_min })),
      reassess_per_person: [{ n: 1, people: 27 }, { n: 2, people: 5 }, { n: 3, people: 1 }],
    },
    import: {
      kinds: [
        { kind: 'scan', imports: 38, users: 29, median_min: 6.5, avg_reviewed: 14.2, saved: 812, auto: 120, quick: 9, decisions: 40, dropped: 12, done: 24, to_draft: 8, discarded: 2, left_open: 4 },
        { kind: 'file', imports: 11, users: 10, median_min: 2.2, avg_reviewed: 3.1, saved: 940, auto: 600, quick: 7, decisions: 12, dropped: 4, done: 9, to_draft: 1, discarded: 0, left_open: 1 },
      ],
      pages: { reads: 140, pages: 131, failed: 6, turned: 11, rows: 1290, reread: 5, median_s_per_page: 9 },
      misc: { photos_camera: 88, photos_album: 43, drafts_opened: 7, drafts_joined: 2, imports_per_session: 1.1 },
    },
  };

  // admin_an_profiles (0228): ~240 people, weeks over the period (Monday weeks).
  const profiles = (fromIso: string, toIso: string): Json => {
    const monday = (d: Date) => { const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); x.setUTCDate(x.getUTCDate() - ((x.getUTCDay() + 6) % 7)); return x; };
    const weeks: Json[] = [];
    for (let w = monday(new Date(fromIso)); w <= new Date(toIso); w = new Date(w.getTime() + 7 * 86400000)) weeks.push({ week: w.toISOString().slice(0, 10), reassessments: int(3, 14) });
    const current = weeks.reduce((a, w) => a + Number(w.reassessments), 0);
    return {
      people: 240, avg_pct: 61.4, complete: 38, radar: 171,
      buckets: { 0: 22, 25: 41, 50: 63, 75: 76, 100: 38 },
      fields: [['photo', 158, 240], ['licence', 171, 214], ['home_dz', 204, 240], ['disciplines', 219, 240], ['radar', 171, 240], ['jumps', 196, 240],
        ['rig', 61, 182], ['repack', 52, 182], ['insurance', 74, 240], ['documents', 88, 240]].map(([field, filled, applies]) => ({ field, filled, applies })),
      reassess: { current, previous: Math.round(current * 0.8), people: Math.round(current * 0.7), median_gap_days: 46, gaps: current },
      weeks,
      radars_per_person: { first_only: 98, once: 44, twice: 18, three_plus: 11 },
      out_of_date: 37,
      groups: [{ grp: 'under_50', people: 63, active_30d: 21, jumps_avg: 2.1, reassessed: 6 }, { grp: '50_99', people: 139, active_30d: 82, jumps_avg: 6.8, reassessed: 41 },
        { grp: '100', people: 38, active_30d: 31, jumps_avg: 11.4, reassessed: 26 }],
    };
  };

  const sessions = Array.from({ length: 6 }, (_, i) => ({
    session_id: `s${i}`, who: `a${i}f3c9`, started: `${dayIso(i + 1)}T18:${String(10 + i).padStart(2, '0')}:00Z`, ms: int(30000, 400000), events: int(8, 60), friction: int(0, 3), version: '1.0.0+28', platform: 'ios',
  }));
  const timeline = [
    { at: `${dayIso(1)}T18:10:00Z`, name: 'screen_view', screen: '/onboarding', ms: 12000, props: { exit: 'next' } },
    { at: `${dayIso(1)}T18:10:12Z`, name: 'flow_step', screen: '/onboarding', ms: null, props: { flow: 'onboard', step: 'about_licence', ms: 41000 } },
    { at: `${dayIso(1)}T18:10:53Z`, name: 'field_error', screen: '/onboarding', ms: null, props: { field: 'licence_number' } },
    { at: `${dayIso(1)}T18:11:20Z`, name: 'flow_left', screen: '/onboarding', ms: null, props: { flow: 'onboard', step: 'about_licence', to: 'background' } },
  ];

  const from = (args: Json) => String(args.p_from ?? new Date(Date.now() - 30 * 86400000).toISOString());
  const to = (args: Json) => String(args.p_to ?? new Date().toISOString());
  return demoClient({
    rows: { admin_notes: [{ id: 'n1', at: dayIso(5), text: 'Onboarding step 3 rebuilt' }] },
    unknownRpc: 'missing',
    rpc: {
      admin_an_overview: (args) => overview(from(args), to(args)),
      admin_an_onboarding: () => onboarding,
      admin_an_flows: (args) => flows(String(args.p_flow ?? 'log_jump')),
      admin_an_screens: () => screens,
      admin_an_friction: () => friction,
      admin_an_compare: () => compare,
      admin_an_sessions: () => sessions,
      admin_an_session: () => timeline,
      admin_report: (args) => report(Number(args.p_months ?? 12)),
      admin_ux_report: () => ux,
      admin_flow_report: () => flowReport,
      admin_an_usage: () => usage,
      admin_an_profiles: (args) => profiles(from(args), to(args)),
    },
  });
}
