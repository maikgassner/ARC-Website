// Analytics tab Friction.
import { el } from '../admin';
import { sampleBadge, countOf, externalLink, formatPercent } from '../adminUi';
import { hbars, nf } from '../charts';
import { type Friction, type PartKey } from './types';
import { MIN_N, anCard, cached, empty, flowName, info, legend, range, screenName, stepName, sum } from './core';

// ── Friction ───────────────────────────────────────────────────────
export const PARTS: [PartKey, string, string][] = [
  ['drop', 'Drop-off', 'var(--chartSeries1)'], ['errors', 'Errors', 'var(--chartSeries2)'], ['rage', 'Rage taps', 'var(--chartSeries3)'], ['back', 'Quick back', 'var(--chartSeries4)'],
  ['hesitate', 'Hesitation', 'var(--chartSeries5)'], ['slow', 'Slow (p90)', 'var(--chartSeries6)'], ['load', 'Load time', 'var(--chartSeries7)'],
];
export function friction(): Node[] {
  const fr = cached<Friction>('admin_an_friction', range);
  const issues = anCard({ title: 'Where is it worth working next?', sub: 'Screens by friction score, worst first. The bar shows what the score is made of.', wide: true, aside: info('friction') }, async () => {
    const d = await fr();
    if (!d.screens.length) return empty('Not enough screen views yet.', 'A screen needs at least 5 views to get a score, 20 to be reliable.');
    return {
      aside: sampleBadge(sum(d.screens, (r) => r.views), 'views', MIN_N),
      body: [el('div', {}, ...d.screens.slice(0, 12).map((r) => {
        const parts = el('div', { class: 'an-parts', 'aria-hidden': 'true' }, ...PARTS.map(([k, , c]) => {
          const v = Number(r.parts[k]);
          if (!(v > 0)) return null;
          const span = el('span'); span.style.width = `${v}%`; span.style.background = c;
          return span;
        }));
        const why = PARTS.filter(([k]) => Number(r.parts[k]) >= 8).map(([, l]) => l).join(' · ') || 'nothing stands out';
        return el('div', { class: 'an-issue', title: PARTS.map(([k, l]) => `${l} ${nf(Number(r.parts[k]), 1)}`).join(' · ') },
          el('div', { class: `an-score ${!r.reliable ? 'lo' : r.score >= 50 ? 'hi' : r.score >= 25 ? 'mid' : 'lo'}`, textContent: nf(r.score) }),
          el('div', {}, el('strong', { textContent: screenName(r.screen) }), el('small', { textContent: `  ${nf(r.views)} views${r.reliable ? '' : ' · few, not reliable'}` }), parts),
          el('small', { textContent: why }));
      })), legend(...PARTS.map(([, l, c]): [string, string] => [l, c]))],
    };
  });
  const list = <T,>(title: string, sub: string, rows: (d: Friction) => T[], label: (r: T) => string, value: (r: T) => number, extra?: (r: T) => string) =>
    anCard({ title, sub }, async () => {
      const rs = rows(await fr());
      if (!rs.length) return empty('None so far.', 'Good, or the update is not on enough phones yet.');
      return { aside: sampleBadge(sum(rs, value), 'times', MIN_N), body: [hbars(rs.map((r) => ({ label: label(r), value: value(r), sub: extra?.(r) })))] };
    });
  const load = anCard({ title: 'Do slow screens lose people?', sub: 'Exit rate of screen views that loaded in more than 2 s against 2 s or less.' }, async () => {
    const sl = (await fr()).slow_load;
    const n = (sl?.n_slow ?? 0) + (sl?.n_fast ?? 0);
    if (!sl || !n) return empty('No load times yet.');
    return {
      aside: sampleBadge(n, 'views', MIN_N),
      body: [hbars([
        { label: 'Loaded in more than 2 s', value: Number(sl.exit_pct_slow ?? 0), of: 100, sub: `${nf(sl.n_slow)} views`, color: 'var(--chartFocus1)' },
        { label: 'Loaded in 2 s or less', value: Number(sl.exit_pct_fast ?? 0), of: 100, sub: `${nf(sl.n_fast)} views`, color: 'var(--chartFocus2)' },
      ], { fmt: (v) => formatPercent(v, 1) })],
    };
  });
  const sentry = anCard({ title: 'Crash details', sub: 'Stack traces, devices and versions are in Sentry.' }, async () => ({ body: [externalLink('Open Sentry', 'https://arc-4v.sentry.io/issues/')] }));
  return [el('div', { class: 'an-cards' }, issues,
    list('Which fields cause errors?', 'Validation errors by field (and flow).', (d) => d.fields, (r) => r.field ?? '(no field)', (r) => r.errors, (r) => `${flowName(r.flow)} · ${countOf(r.people, 'people')}`),
    list('Where are forms abandoned?', 'Forms left with input: the last field touched.', (d) => d.forms, (r) => r.last_field ?? '(none)', (r) => r.times, (r) => flowName(r.flow)),
    list('Which errors do people see?', 'Error messages shown, by screen.', (d) => d.errors, (r) => (r.title ?? '(no title)').replace(/_/g, ' '), (r) => r.times, (r) => screenName(r.screen)),
    list('Which requests fail?', 'Failed server calls by table or function and status.', (d) => d.requests, (r) => r.op ?? '(unknown)', (r) => r.times, (r) => `status ${r.code ?? '?'}`),
    list('Where do people hesitate?', '20 s or more without a touch in a flow step.', (d) => d.hesitations, (r) => `${flowName(r.flow)} › ${stepName(r.step)}`, (r) => r.times),
    list('Where does Arc crash?', 'Crash screen shown, by screen.', (d) => d.crashes, (r) => screenName(r.screen), (r) => r.times, (r) => r.name ?? ''),
    load, sentry)];
}
