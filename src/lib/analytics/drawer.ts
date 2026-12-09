// The sessions drawer: who left a step, and one session's timeline.
import { el, errorText, type Child } from '../admin';
import { inlineEmpty, inlineError, inlineLoading } from '../adminUi';
import { hbars, nf, dur } from '../charts';
import { type SessionEvent, type SessionRow } from './types';
import { call, flowName, range, screenName, stepName } from './core';

// ── Sessions drawer (drill-down) ───────────────────────────────────
export const drawer = document.querySelector('[data-drawer]') as HTMLDialogElement;
export function openDrawer(title: string, body: Child[]) {
  (document.querySelector('[data-drawer-title]') as HTMLElement).textContent = title;
  const box = document.querySelector('[data-drawer-body]') as HTMLElement;
  box.replaceChildren();
  for (const b of body) if (b) box.append(b);
  if (!drawer.open) drawer.showModal();
}
export async function openSessions(flow: string, step: string, title: string) {
  openDrawer(title, [inlineLoading()]);
  try {
    const rows = await call<SessionRow[]>('admin_an_sessions', { ...range(), p_flow: flow, p_step: step, p_limit: 40 });
    openDrawer(title, rows.length ? [
      el('p', { class: 'an-dsub', textContent: 'Pseudonymous: people as a short code, never a name. Click one for its timeline.' }),
      hbars(rows.map((s) => ({
        label: `${new Date(s.started).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · ${s.who}`,
        sub: `${s.platform ?? ''} ${s.version ?? ''} · ${nf(s.events)} events${s.friction ? ` · ${nf(s.friction)} friction signals` : ''}`, value: Math.round((s.ms ?? 0) / 1000),
        onClick: () => { void openTimeline(s.session_id, s.who); },
      })), { fmt: (v) => dur(v) }),
    ] : [inlineEmpty('No sessions.', 'Nobody left at this step in the period.')]);
  } catch (e) {
    openDrawer(title, [inlineError({ message: errorText(e instanceof Error ? e.message : String(e)), onRetry: () => { void openSessions(flow, step, title); } })]);
  }
}
export async function openTimeline(id: string, who: string) {
  const title = `Session ${who}`;
  openDrawer(title, [inlineLoading()]);
  try {
    const evs = await call<SessionEvent[]>('admin_an_session', { p_session: id });
    const t0 = evs[0] ? new Date(evs[0].at).getTime() : 0;
    const kind = (e: SessionEvent) => (['error_shown', 'request_failed', 'crash', 'rage_taps', 'field_error', 'hesitation'].includes(e.name) ? 'bad'
      : e.name === 'flow_completed' ? 'done' : e.name.startsWith('flow_') ? 'flow' : '');
    const propText = (v: unknown) => (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean' ? String(v) : v == null ? '' : '…');
    const text = (e: SessionEvent) => {
      const p = e.props ?? {};
      const n = (k: string) => (typeof p[k] === 'number' ? (p[k] as number) : null);
      if (e.name === 'screen_view') return `${screenName(e.screen)} · ${dur((e.ms ?? 0) / 1000)}${p.exit ? ` · ${propText(p.exit)}` : ''}${n('load_ms') != null ? ` · load ${nf(n('load_ms')! / 1000, 1)} s` : ''}`;
      if (e.name.startsWith('flow_')) return `${e.name.replace('flow_', 'Flow ')}: ${flowName(propText(p.flow) || null)}${p.step ? ` › ${stepName(propText(p.step))}` : ''}${p.to ? ` (${propText(p.to)})` : ''}${n('ms') ? ` · ${dur(n('ms')! / 1000)}` : ''}`;
      const extra = Object.entries(p).filter(([k]) => k !== 'seg').map(([k, v]) => `${k} ${propText(v)}`).join(', ');
      return `${e.name.replace(/_/g, ' ')}${extra ? ` · ${extra}` : ''}`;
    };
    openDrawer(title, [evs.length ? el('div', { class: 'an-timeline' }, ...evs.flatMap((e) => [
      el('time', { textContent: `+${dur((new Date(e.at).getTime() - t0) / 1000)}` }), el('i', { class: kind(e) }), el('div', { textContent: text(e) })])) : inlineEmpty('No events in this session.')]);
  } catch (e) {
    openDrawer(title, [inlineError({ message: errorText(e instanceof Error ? e.message : String(e)), onRetry: () => { void openTimeline(id, who); } })]);
  }
}
(document.querySelector('[data-drawer-close]') as HTMLButtonElement).addEventListener('click', () => drawer.close());
