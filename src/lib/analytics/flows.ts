// Analytics tab Flows.
import { el } from '../admin';
import { sampleBadge, formatPercent } from '../adminUi';
import { hbars, funnel, stepFlow, nf, dur } from '../charts';
import { type Flows } from './types';
import { MIN_N, UPDATE_NOTE, anCard, cached, chartW, empty, flowName, info, mini, page, pct, range, stepName, sum } from './core';
import { openSessions } from './drawer';

// ── Flows ──────────────────────────────────────────────────────────
let flowPick = 'onboard';
export const EXIT: Record<string, string> = { back: 'Went back', close: 'Closed it', background: 'Left the app', other: 'Opened something else', finish_later: 'Finish later / draft', skipped: 'Skipped' };

export function flows(): Node[] {
  const fl = cached<Flows>('admin_an_flows', () => ({ ...range(), p_flow: flowPick }), flowPick);
  const name = flowName(flowPick);
  const list = anCard({ title: 'Which flows work, which don\'t?', sub: 'Completion of every flow. Click one to see its steps.', wide: true, aside: info('flow') }, async () => {
    const d = await fl();
    if (!d.summary.length) return empty('No flow runs yet.', UPDATE_NOTE);
    return {
      aside: sampleBadge(sum(d.summary, (s) => s.started), 'runs', MIN_N),
      body: [hbars(d.summary.map((s) => ({
        label: flowName(s.flow), sub: `${nf(s.started)} started · typical ${dur(s.median_s)}`,
        value: s.started ? Math.round((s.completed / s.started) * 100) : 0, of: 100, color: s.flow === flowPick ? 'var(--chartFocus1)' : 'var(--chartSingle)',
        tip: [flowName(s.flow), ['Started', nf(s.started)], ['Completed', nf(s.completed)], ['Left', nf(s.left_)], ['Typical time', dur(s.median_s)], ['p90', dur(s.p90_s)], ['People', nf(s.people)]],
        onClick: () => { flowPick = s.flow; page.render(); },
      })), { fmt: (v) => formatPercent(v) })],
    };
  });
  const steps = anCard({ title: `${name}: where does it break?`, sub: 'Runs per step, the drop to the next, and typical time in the step. Click a step for the sessions that left there.', wide: true, aside: info('steps') }, async () => {
    const d = await fl();
    if (!d.steps.length) return empty('No steps recorded for this flow yet.');
    return {
      aside: sampleBadge(d.instances, 'runs', MIN_N),
      body: [funnel(d.steps.map((s) => ({ label: stepName(s.step), value: s.reached, median: dur(s.median_s), left: s.left,
        onClick: () => openSessions(flowPick, s.step, `${name}: left at "${stepName(s.step)}"`) })))],
    };
  });
  const exits = anCard({ title: 'Where do they go when they leave?', sub: 'How the runs that were not completed ended.', aside: info('flow') }, async () => {
    const d = await fl();
    const total = sum(Object.values(d.exits), (v) => v);
    if (!total) return empty('Nobody left this flow.');
    return {
      aside: sampleBadge(total, 'runs', MIN_N),
      body: [hbars(Object.entries(d.exits).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ label: EXIT[k] ?? k, value: v, of: total })), { pct: true })],
    };
  });
  const resumed = anCard({ title: 'Do interrupted runs get finished later?', sub: 'Left, then completed by the same person in another session within 7 days.', aside: info('resumed') }, async () => {
    const r = (await fl()).resumed;
    if (!r || !r.left_total) return empty('No interrupted runs.');
    return {
      aside: sampleBadge(r.left_total, 'runs', MIN_N),
      body: [el('div', { class: 'an-minis' },
        mini('Finished later', formatPercent(pct(r.resumed, r.left_total)), `${nf(r.resumed)} of ${nf(r.left_total)}`),
        mini('Typical gap', r.median_gap_h != null ? dur(r.median_gap_h * 3600) : '–'))],
    };
  });
  const paths = anCard({ title: `${name}: the paths people really take`, sub: 'Step to next step. Coral = forward, violet = back to an earlier step (loops).', wide: true, aside: info('paths') }, async () => {
    const d = await fl();
    if (!d.links.length) return empty('No paths yet.');
    return { body: [stepFlow(d.steps.map((s) => s.step), d.links, chartW())] };
  });
  return [el('div', { class: 'an-cards' }, list, steps, exits, resumed, paths)];
}
