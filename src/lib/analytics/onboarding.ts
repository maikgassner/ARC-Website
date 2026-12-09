// Analytics tab Onboarding.
import { el } from '../admin';
import { sampleBadge, countOf, formatPercent } from '../adminUi';
import { columns, hbars, funnel, nf, dur } from '../charts';
import { type Onboarding } from './types';
import { MIN_N, anCard, cached, chartW, empty, info, legend, mini, orderedSteps, pct, range, stepName, sum } from './core';
import { openSessions } from './drawer';

// ── Onboarding ─────────────────────────────────────────────────────
export function onboarding(): Node[] {
  const onb = cached<Onboarding>('admin_an_onboarding', range);
  const fun = anCard({ title: 'Where do new people drop off before they arrive?', sub: 'Onboarding steps in order. Click a step for the sessions that left there.', wide: true, aside: info('funnel') }, async () => {
    const d = await onb();
    const steps = orderedSteps(d);
    if (!steps.length) return empty('No onboarding runs yet.', 'They arrive from the app update of 12 Nov 2026 on. Welcome and sign-up are counted per device until the account exists.');
    const leftBy = new Map<string, number>();
    for (const l of d.left) if (l.step) leftBy.set(l.step, (leftBy.get(l.step) ?? 0) + l.people);
    return {
      aside: sampleBadge(d.started ?? 0, 'people', MIN_N),
      body: [funnel(steps.map((s) => ({ label: stepName(s.step), value: s.people, median: dur(s.median_s), left: leftBy.get(s.step),
        onClick: () => openSessions('onboard', s.step, `Left onboarding at "${stepName(s.step)}"`) })))],
    };
  });
  const aha = anCard({ title: 'How fast do they get value?', sub: 'Aha 1: skill chart reached. Aha 2: first logbook entry. Of the people who signed up in the period.', aside: info('aha') }, async () => {
    const d = await onb();
    const tv = d.ttv;
    if (!tv || !tv.signups) return empty('No sign-ups in this period.');
    return {
      aside: sampleBadge(tv.signups, 'sign-ups', MIN_N),
      body: [
        el('div', { class: 'an-minis' },
          mini('Reached the chart', formatPercent(pct(tv.chart_n, tv.signups)), `typical ${tv.chart_median_min != null ? dur(tv.chart_median_min * 60) : '–'}`),
          mini('First log entry', formatPercent(pct(tv.log_n, tv.signups)), `typical ${tv.log_median_h != null ? dur(tv.log_median_h * 3600) : '–'} · p90 ${tv.log_p90_h != null ? dur(tv.log_p90_h * 3600) : '–'}`),
          mini('First friend', formatPercent(pct(tv.friend_n, tv.signups)))),
        columns({ width: chartW(true), items: ['< 1 h', '< 1 day', '1–7 days', '7–30 days', '30+ days', 'none yet'].map((b) => ({ label: b, value: d.ttv_hist[b] ?? 0 })), highlight: (i) => i < 5, height: 170 }),
        el('p', { class: 'a-card-sub', textContent: 'Time from sign-up to the first logbook entry. Grey: nobody logged anything yet.' }),
      ],
    };
  });
  const ORDER = ['both', 'chart only', 'log only', 'neither'];
  const groups = anCard({ title: 'Do people who reach the aha moments stay?', sub: 'Active again in days 7 to 13 (D7) and 30 to 59 (D30), by what they reached.', aside: info('groups') }, async () => {
    const d = await onb();
    const g = [...d.groups].sort((a, b) => ORDER.indexOf(a.grp) - ORDER.indexOf(b.grp));
    if (!g.length) return empty('No sign-ups in this period.');
    return {
      aside: sampleBadge(sum(g, (x) => x.n), 'people', MIN_N),
      body: [hbars(g.flatMap((x) => [
        { label: `${x.grp} · D7`, sub: countOf(x.n, 'people'), value: x.e7 ? Math.round((x.d7 / x.e7) * 100) : 0, color: 'var(--chartFocus1)', tip: [x.grp, ['People', nf(x.n)], ['Back in days 7 to 13', `${nf(x.d7)} of ${nf(x.e7)}`]] },
        { label: `${x.grp} · D30`, value: x.e30 ? Math.round((x.d30 / x.e30) * 100) : 0, color: 'var(--chartFocus2)', tip: [x.grp, ['Back in days 30 to 59', `${nf(x.d30)} of ${nf(x.e30)}`]] },
      ]), { fmt: (v) => formatPercent(v) }), legend(['D7', 'var(--chartFocus1)'], ['D30', 'var(--chartFocus2)'])],
    };
  });
  const skips = anCard({ title: 'Which optional steps are skipped?', sub: 'Skip and later buttons in onboarding, by people.', wide: true }, async () => {
    const d = await onb();
    if (!d.skips.length) return empty('Nothing skipped yet.');
    return { body: [hbars([...d.skips].sort((a, b) => b.people - a.people).map((k) => ({ label: k.el.replace('onboard.', '').replace(/_/g, ' '), value: k.people, of: d.started || undefined })), { pct: !!d.started })] };
  });
  return [el('div', { class: 'an-cards' }, fun, aha, groups, skips)];
}
