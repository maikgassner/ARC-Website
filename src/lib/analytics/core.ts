// Shared by the Analytics tabs: period, filters, one cached request per RPC, card and number helpers.
import type { SupabaseClient } from '@supabase/supabase-js';
import { el, isMissingFunction } from '../admin';
import { asyncCard, infoDot, inlineEmpty, formatPercent, dayDate, type CardContent, type Delta } from '../adminUi';
import { type Num, type Onboarding } from './types';

// ── state ──────────────────────────────────────────────────────────
export const TABS = [
  { value: 'overview', label: 'Overview' }, { value: 'onboarding', label: 'Onboarding' }, { value: 'flows', label: 'Flows' },
  { value: 'screens', label: 'Screens' }, { value: 'friction', label: 'Friction' }, { value: 'compare', label: 'Releases & notes' },
  { value: 'content', label: 'Users & content' }, { value: 'profiles', label: 'Profiles & skills' },
] as const;
export type Tab = typeof TABS[number]['value'];
export const isTab = (v: string): v is Tab => TABS.some((t) => t.value === v);
// 12 months is left out on purpose: admin_an_overview counts every day
// with its own subqueries, too slow for a year until the nightly
// aggregates exist (concept step 2).
export type Period = '7' | '30' | '90';
export type Filters = { platform: string; version: string; audience: string; premium: string };

// What the page shows. The tab modules read it, the page (analytics.astro) sets it.
export const A: { sb: SupabaseClient | null; period: Period; tab: Tab } = {
  sb: null,
  period: '30',
  tab: isTab(location.hash.slice(1)) ? (location.hash.slice(1) as Tab) : 'overview',
};
// Owned by the page: redraw the tab, offer the app versions seen in the period.
export const page = {
  render: () => {},
  fillVersions: (_versions: string[]) => {},
};
export const filter: Filters = { platform: '', version: '', audience: '', premium: '' };
export const MIN_N = 20;
export const days = () => Number(A.period);
export const client = (): SupabaseClient => {
  if (!A.sb) throw new Error('Not signed in');
  return A.sb;
};
export const root = document.querySelector('[data-an]') as HTMLElement;
export const head = document.querySelector('[data-an-head]') as HTMLElement;

// ── definitions (concept §3), shown behind (i) ──
export const DEF = {
  users: 'People with at least one session in the period. Signed in only, bots left out.',
  mau: 'People with a session in the 30 days before the period ends, of all accounts (bots left out).',
  today: 'People with a session today so far, compared with the same weekday a week ago.',
  stickiness: 'Average daily active people divided by monthly active people. 100 % would mean everyone opens Arc every day.',
  total: 'All accounts, bots left out. The note counts the accounts created in this period.',
  jumps: 'Jumps saved to logbooks in this period: logged in the app (old jumps added by hand too) and imported, against the same number of days before. Bots left out. Platform, version, people and plan filters do not apply.',
  time_day: 'The typical (median) time on screen per person on a day they opened Arc, against the same number of days before. Days in Zurich time. Bots left out.',
  when: 'Sessions by the weekday and hour they started, Zurich time. Darker = more sessions. The peak is the busiest two hours in a row.',
  median_session: 'The typical session: half are shorter, half longer (median). A session ends after 30 minutes away. Time on screen only, the background does not count.',
  retention: 'Of the people who signed up in a week: who opened Arc again the next day, in their second week (days 7 to 13), in weeks 3 and 4 (days 14 to 29) and in their second month (days 30 to 59). Counted from the daily activity ping, so older app versions count too. "·" = that time has not come yet for this week.',
  funnel: 'People (devices before sign-up) who reached each onboarding step in the period, in the order of the flow. Steps can be skipped, so a later step can have more people.',
  aha: 'Aha 1 "arrived": the skill chart was reached. Aha 2 "activated": the first jump or tunnel session in the logbook (logged or imported). Time from sign-up.',
  groups: 'People who signed up in the period, grouped by the aha moments reached, and how many were active again in days 7 to 13 and 30 to 59.',
  flow: 'A flow run starts with its first screen and ends completed (the goal was reached) or left (back, closed, app to the background, other). Conversion = completed / started.',
  steps: 'Runs that reached each step, how many left there, and the time spent in it (median).',
  resumed: 'Runs that were left and then completed by the same person in another session within 7 days.',
  paths: 'How people actually move between steps. Forward links in coral, loops back in violet. Width = how often.',
  screens: 'Views (screen opened and left), median and p90 time, exit rate (last screen of the session), quick back (left with Back in under 3 s), load p90 (until the skeleton is gone).',
  friction: 'Score 0 to 100 per screen from seven signals, each scaled to the worst screen: drop-off 25, errors 20, rage taps 15, quick back 15, hesitation 10, slow (p90 against median time) 10, load time 5. Grey = fewer than 20 views, not reliable.',
  ui: 'How often a named control was used. Compared with the views of its screen, rarely used controls are candidates to move, rename or drop.',
  compare: 'Sessions per release (OTA update or build): typical length, errors per session, sessions with a crash, flow completion.',
  features: 'People who opened the screens of a feature at least once. A feature with several screens counts its busiest screen, so the number is a lower bound.',
  pages: 'Screen views in the period, the typical (median) time on the screen, and its share of all views.',
  hist: 'Sessions by time on screen. The typical one is in the middle, not the average.',
  actions: 'What people did in the app in this period, from the usage events, against the same number of days before. Bots left out.',
  // Profiles & skills (admin_an_profiles, 0228). "People" there: every account, bots and the Arc team left out, testers in.
  p_avg: 'The average share of fields each person has filled in, of the fields that fit them. Ten fields, all weighted the same: photo, licence, home dropzone, disciplines, skill radar, jump count, rig, repack date, insurance and documents. Licence only for people who jump in the sky, rig and repack only for sky jumpers who are not students. Bots and the Arc team left out. Today\'s state: there is no history of profile fields, so no comparison with the period before.',
  p_complete: 'People with every field that fits them filled in (100 %).',
  p_radar: 'People with a saved skill radar (at least one rating). Simpler than the app\'s check, which also wants every picked discipline rated.',
  p_reassess: 'Saves of the skill radar in this period that were not someone\'s first radar, against the same number of days before. Several saves on one day count once.',
  p_gap: 'The typical (median) number of days between a radar and the next one by the same person, for the reassessments in this period.',
  p_buckets: 'People by the share of fields they have filled in, of the fields that fit them (see the average tile). Today\'s state, the period does not apply.',
  p_fields: 'Share of people who have filled in each field. Only people the field fits count: licence for people who jump in the sky, rig and repack for sky jumpers who are not students. Photo: a profile picture. Licence: a licence with a member number, issue date or class, or student. Home dropzone and disciplines: set in the profile. Skill radar: at least one rating. Jump count: a total, "start fresh", a logged jump, or tunnel only. Rig: a rig in use with AAD details. Repack date: a repack for a rig in use. Insurance: liability or medical with details. Documents: at least one photo or scan (licence, rating, document or repack card).',
  p_weeks: 'Reassessments per week (Monday to Sunday) in this period. A reassessment is a radar save on a day after the person\'s first radar. "Radars per person" and "Out of date" count all time.',
  p_active: 'People by how complete their profile is. Active: opened Arc in the last 30 days. Jumps: jumps saved to the logbook in this period, on average per person. Reassessed: updated the skill radar at least once, ever.',
} as const;
export type DefKey = keyof typeof DEF;

// ── helpers ────────────────────────────────────────────────────────
export const range = () => {
  const to = new Date();
  const from = new Date(to.getTime() - days() * 86400000);
  return { p_from: from.toISOString(), p_to: to.toISOString(), p_filter: filterJson() };
};
export function filterJson() {
  const f: Record<string, string | boolean> = {};
  if (filter.platform) f.platform = filter.platform;
  if (filter.version) f.version = filter.version;
  if (filter.audience) f.audience = filter.audience;
  if (filter.premium) f.premium = filter.premium === 'true';
  return f;
}
export const filtered = () => Object.values(filter).some(Boolean);

export const MIGRATION: Record<string, string> = { admin_report: '0101', admin_ux_report: '0121', admin_flow_report: '0158', admin_an_usage: '0211', admin_an_profiles: '0228' };
// The function is not on this database: cards built on a newer migration
// (admin_an_usage, 0211) hide or fall back instead of failing.
export class MissingFunction extends Error {}
export async function call<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await client().rpc(name, args);
  if (error) {
    if (isMissingFunction(error, name)) throw new MissingFunction(`${name} is missing on this database. It needs migration ${MIGRATION[name] ?? '0160'}.`);
    throw new Error(error.message);
  }
  if (data == null) throw new Error(`${name} returned nothing.`);
  return data as T;
}
// Every card here: a ~220 px placeholder (most are charts), and on Refresh
// the old numbers stay, dimmed, until the new ones are in (keep: same tab,
// period, filters and title).
export const anCard = (o: Parameters<typeof asyncCard>[0], load: Parameters<typeof asyncCard>[1]) =>
  asyncCard({ minHeight: 220, keep: `${A.tab}|${A.period}|${JSON.stringify(filter)}|${o.title}`, ...o }, load);

// One request per RPC, period and filters, shared by every card that needs
// it and kept while you switch tabs, sort or pick a month. Refresh, or a
// failed request, asks again.
const cache = new Map<string, Promise<unknown>>();
export const clearCache = () => cache.clear();
export function cached<T>(name: string, args: () => Record<string, unknown>, extra = '') {
  const key = `${name}|${A.period}|${JSON.stringify(filter)}|${extra}`;
  return () => {
    let p = cache.get(key) as Promise<T> | undefined;
    if (!p) {
      p = call<T>(name, args());
      cache.set(key, p);
      p.catch(() => cache.delete(key));
    }
    return p;
  };
}

export const SCREEN: Record<string, string> = {
  '/': 'Home', '/map': 'Map', '/logbook': 'Logbook', '/profile': 'Profile', '/log-jump': 'Log a jump', '/settings': 'Settings',
  '/location': 'Dropzone / tunnel page', '/premium': 'Premium page', '/jump-detail': 'Jump details',
};
export const screenName = (p: string | null) => {
  if (!p) return 'Unknown screen';
  const [base, ov] = p.split('#');
  const b = SCREEN[base] ?? base.replace(/^\//, '').replace(/[-/]/g, ' ').replace(/^./, (c) => c.toUpperCase());
  return ov ? `${b} › ${ov.replace(/_/g, ' ')}` : b;
};
export const stepName = (s: string | null) => (s ?? '(none)').replace(/^skill_/, 'skill · ').replace(/^about_/, 'about · ').replace(/_/g, ' ');
export const pct = (a: number, b: number) => (b ? (a / b) * 100 : 0);
// A day ("2026-12-09") at local noon, a timestamp as it is.
export const shortDate = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? dayDate(iso) : new Date(iso)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
export const mmss = (s: Num) => (s == null ? '–' : `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`);
export const sum = <T,>(rows: T[], f: (r: T) => number) => rows.reduce((a, r) => a + (Number(f(r)) || 0), 0);
export const deltaPct = (now: Num | undefined, before: Num | undefined): Delta | undefined => {
  if (now == null || before == null || !before) return undefined;
  const d = ((now - before) / before) * 100;
  if (Math.abs(d) < 1) return { text: '±0 %', dir: 'flat' };
  return { text: `${d > 0 ? '+' : '−'}${formatPercent(Math.abs(d))}`, dir: d > 0 ? 'up' : 'down' };
};
export const legend = (...items: [string, string][]) => el('div', { class: 'an-legend' }, ...items.map(([label, color]) => {
  const i = el('i'); i.style.background = color;
  return el('span', {}, i, label);
}));
export const info = (k: DefKey) => infoDot(DEF[k]);
// Chart drawing width close to the card's real width, so axis text stays
// about 11 px on a phone and on a wide screen (half: a card in two columns).
export const chartW = (half = false) => {
  const w = Math.max(320, root.clientWidth - 40);
  return Math.round(Math.min(half && !window.matchMedia('(max-width: 1000px)').matches ? (root.clientWidth - 16) / 2 - 40 : w, 1100));
};
export const mini = (label: string, value: string, note?: string, delta?: Delta) =>
  el('div', { class: 'an-mini' }, el('span', { class: 'a-tl', textContent: label }), el('span', { class: 'an-mini-num', textContent: value }),
    delta && el('span', { class: 'a-tile-delta' }, el('span', { 'aria-hidden': 'true', textContent: delta.dir === 'up' ? '↑' : delta.dir === 'down' ? '↓' : '' }), el('span', { textContent: delta.text })),
    note && el('span', { class: 'an-mini-note', textContent: note }));
export const empty = (title: string, text?: string): CardContent => ({ body: [inlineEmpty(title, text)] });
export const UPDATE_NOTE = 'Usage events arrive from the app update of 12 Nov 2026 on.';
// Cards that read the server tables or admin_ux_report ignore the filters: say so.
export const unfilteredSub = (sub: string) => (filtered() ? `${sub} Filters do not apply to this card.` : sub);
export const ONBOARD_ORDER = ['welcome', 'register', 'login', 'social', 'verify_email', 'terms', 'about_intro', 'about_name', 'about_licence', 'about_units', 'about_weight', 'about_jumps',
  'skill_intro', 'skill_interests', 'skill_overview', 'skill_chart', 'docs', 'done'];
export function orderedSteps(d: Onboarding) {
  const byStep = new Map(d.steps.map((s) => [s.step, s]));
  const order = [...ONBOARD_ORDER.filter((s) => byStep.has(s)), ...d.steps.map((s) => s.step).filter((s) => !ONBOARD_ORDER.includes(s)).sort()];
  return order.map((s) => byStep.get(s)!).filter(Boolean);
}
// Flow names (Flows, Friction and the session timeline).
export const FLOW_NAME: Record<string, string> = {
  onboard: 'Onboarding', skill_assess: 'Skill re-assessment', log_jump: 'Log a jump', log_tunnel: 'Log a tunnel session', backfill: 'Add an old jump',
  import_scan: 'Import: scan pages', import_file: 'Import: file', import_draft: 'Import: continue draft', sign_request: 'Request a signature', sign: 'Sign a friend\'s jump',
  sign_hand: 'Sign by hand', add_friend: 'Add a friend', post: 'Share a post', event_create: 'Create an event', event_join: 'Join an event', place_review: 'Review a place',
  place_edit: 'Suggest a place edit', gear_add: 'Add a rig', doc_scan: 'Scan a document', premium: 'Premium', export: 'Export logbook', delete_account: 'Delete account',
};
export const flowName = (f: string | null) => (f ? FLOW_NAME[f] ?? f : 'Outside a flow');
