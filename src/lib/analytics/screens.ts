// Analytics tab Screens.
import { el } from '../admin';
import { sampleBadge, countOf, formatPercent } from '../adminUi';
import { hbars, nf, dur } from '../charts';
import { type ScreenRow, type Screens } from './types';
import { MIN_N, UPDATE_NOTE, anCard, cached, empty, info, page, range, screenName, sum } from './core';
import { openDrawer } from './drawer';

// ── Screens ────────────────────────────────────────────────────────
let sortKey: keyof ScreenRow = 'views';

export function screens(): Node[] {
  const scr = cached<Screens>('admin_an_screens', range);
  // Two short rankings instead of a scatter: one outlier squashed every other
  // dot into a corner and the names overlapped (Maik 2026-12-09).
  const ranked = (pick: (r: ScreenRow) => number, fmt: (v: number) => string, sub: (r: ScreenRow) => string) => async () => {
    const d = await scr();
    if (!d.screens.length) return empty('No screen views yet.', UPDATE_NOTE);
    const rows = d.screens.filter((r) => r.views >= MIN_N && pick(r) > 0).sort((x, y) => pick(y) - pick(x)).slice(0, 8);
    if (!rows.length) return empty('Not enough views yet.', `Screens show from ${MIN_N} views on.`);
    return {
      aside: sampleBadge(sum(d.screens, (r) => r.views), 'views', MIN_N),
      body: [hbars(rows.map((r) => ({ label: screenName(r.screen), value: pick(r), sub: sub(r), onClick: () => openScreen(r) })), { fmt })],
    };
  };
  const linger = anCard({ title: 'Where do people linger?', sub: 'Typical time on a screen, longest first. Long can mean engaged or stuck.' },
    ranked((r) => Number(r.median_s ?? 0), (v) => dur(v), (r) => `${countOf(r.views, 'views')} · p90 ${dur(r.p90_s)}`));
  const ends = anCard({ title: 'Where do sessions end?', sub: 'How often a screen is the last one before Arc is closed.' },
    ranked((r) => Number(r.exit_pct ?? 0), (v) => formatPercent(v), (r) => `${countOf(r.views, 'views')} · typical ${dur(r.median_s)}`));
  const COLS: [keyof ScreenRow, string, (r: ScreenRow) => string][] = [
    ['screen', 'Screen', (r) => screenName(r.screen)], ['views', 'Views', (r) => nf(r.views)], ['users', 'People', (r) => nf(r.users)],
    ['median_s', 'Typical', (r) => dur(r.median_s)], ['p90_s', 'p90', (r) => dur(r.p90_s)], ['exit_pct', 'Exit', (r) => formatPercent(Number(r.exit_pct ?? 0), 1)],
    ['back_fast_pct', 'Quick back', (r) => formatPercent(Number(r.back_fast_pct ?? 0), 1)], ['load_p90_ms', 'Load p90', (r) => (r.load_p90_ms != null ? `${nf(r.load_p90_ms / 1000, 1)} s` : '–')],
    ['errors', 'Errors', (r) => nf(r.errors)], ['rage', 'Rage taps', (r) => nf(r.rage)],
  ];
  const table = anCard({ title: 'All screens', sub: 'Click a column to sort. Overlays (search, panels, pickers) show as "Screen › overlay".', wide: true, aside: info('screens') }, async () => {
    const d = await scr();
    if (!d.screens.length) return empty('No screen views yet.', UPDATE_NOTE);
    const sorted = [...d.screens].sort((a, b) => (sortKey === 'screen' ? a.screen.localeCompare(b.screen) : (Number(b[sortKey]) || 0) - (Number(a[sortKey]) || 0)));
    return {
      aside: sampleBadge(sum(d.screens, (r) => r.views), 'views', MIN_N),
      body: [el('div', { class: 'an-scroll' }, el('table', { class: 'an-table' },
        el('thead', {}, el('tr', {}, ...COLS.map(([k, h]) => el('th', { scope: 'col', 'aria-sort': sortKey === k ? (k === 'screen' ? 'ascending' : 'descending') : 'none' },
          el('button', { type: 'button', textContent: h + (sortKey === k ? ' ↓' : ''), onclick: () => { sortKey = k; page.render(); } }))))),
        el('tbody', {}, ...sorted.map((r) => el('tr', {}, ...COLS.map(([, , f], i) => el('td', {}, f(r), i === 0 && r.views < MIN_N ? el('span', { class: 'a-sample low an-few', textContent: 'few' }) : null)))))))],
    };
  });
  const ui = anCard({ title: 'What gets used, what doesn\'t?', sub: 'Named controls by use. Rarely used ones are candidates to move, rename or drop.', aside: info('ui') }, async () => {
    const d = await scr();
    if (!d.ui.length) return empty('No control usage yet.', UPDATE_NOTE);
    const viewsOf = (prefix: string) => sum(d.screens.filter((r) => screenName(r.screen).toLowerCase().replace(/ /g, '_').startsWith(prefix)), (r) => r.views);
    return {
      aside: sampleBadge(sum(d.ui, (u) => u.times), 'uses', MIN_N),
      body: [hbars(d.ui.slice(0, 30).map((u) => ({ label: u.el.replace('.', ' › ').replace(/_/g, ' '), value: u.times, sub: countOf(u.users, 'people'),
        tip: [u.el, ['Used', nf(u.times)], ['People', nf(u.users)], ['Views of its screen', nf(viewsOf(u.el.split('.')[0]))]] })))],
    };
  });
  return [el('div', { class: 'an-cards' }, linger, ends, ui, table)];
}
export function openScreen(r: ScreenRow) {
  openDrawer(screenName(r.screen), [
    hbars([
      { label: 'Views', value: r.views }, { label: 'People', value: r.users },
      { label: 'Exit rate', value: Number(r.exit_pct ?? 0), of: 100 }, { label: 'Quick back', value: Number(r.back_fast_pct ?? 0), of: 100 },
      { label: 'Errors', value: r.errors }, { label: 'Rage taps', value: r.rage }, { label: 'Crashes', value: r.crashes },
    ], { fmt: (v) => nf(v, 1) }),
    el('p', { class: 'an-dsub', textContent: `Typical time ${dur(r.median_s)} · p90 ${dur(r.p90_s)} · load p90 ${r.load_p90_ms != null ? `${nf(r.load_p90_ms / 1000, 1)} s` : '–'}` }),
  ]);
}
