// Analytics tab Releases & notes.
import { el, toast, errorText } from '../admin';
import { sampleBadge, inlineEmpty, button, fieldTile, formatPercent, zurichToday } from '../adminUi';
import { nf, dur } from '../charts';
import { type NoteRow, type Num, type Release } from './types';
import { MIN_N, anCard, cached, client, empty, info, page, range, shortDate, sum } from './core';

// ── Releases & notes ───────────────────────────────────────────────
export function compare(): Node[] {
  const rel = anCard({ title: 'What did each release change?', sub: 'Every OTA update and build that sent events, oldest first. ↑ ↓ = better or worse than the one before.', wide: true, aside: info('compare') }, async () => {
    const d = await cached<{ releases: Release[] }>('admin_an_compare', range)();
    const rows = d.releases;
    if (!rows.length) return empty('No releases with events yet.');
    const cmp = (a: Num, b: Num | undefined, goodUp: boolean) => (a == null || b == null || a === b ? '' : (a > b) === goodUp ? ' ↑' : ' ↓');
    return {
      aside: sampleBadge(sum(rows, (r) => r.sessions), 'sessions', MIN_N),
      body: [el('div', { class: 'an-scroll' }, el('table', { class: 'an-table' },
        el('thead', {}, el('tr', {}, ...['Release', 'First seen', 'Sessions', 'Typical session', 'Errors / session', 'Sessions with a crash', 'Flows completed'].map((h) => el('th', { scope: 'col', textContent: h })))),
        el('tbody', {}, ...rows.map((r, i) => {
          const prev = rows[i - 1];
          return el('tr', {},
            el('td', {}, r.version ?? '–', r.update_id ? el('small', { textContent: `update ${String(r.update_id).slice(0, 8)}` }) : null),
            el('td', { textContent: r.first_seen ? shortDate(r.first_seen) : '–' }),
            el('td', {}, nf(r.sessions), r.sessions < MIN_N ? el('span', { class: 'a-sample low an-few', textContent: 'few' }) : null),
            el('td', { textContent: dur(r.median_session_s) + cmp(r.median_session_s, prev?.median_session_s, true) }),
            el('td', { textContent: nf(r.errors_per_session, 2) + cmp(r.errors_per_session, prev?.errors_per_session, false) }),
            el('td', { textContent: nf(r.crash_sessions) }),
            el('td', { textContent: r.flow_completion_pct != null ? formatPercent(r.flow_completion_pct, 1) + cmp(r.flow_completion_pct, prev?.flow_completion_pct, true) : '–' }));
        }))))],
    };
  });

  const notes = anCard({ title: 'Notes', sub: 'What you changed and when. Notes show as violet flags in the Active users chart.', wide: true }, async () => {
    const { data, error } = await client().from('admin_notes').select('id, at, text').order('at', { ascending: false }).limit(50);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as NoteRow[];
    const date = el('input', { type: 'date', name: 'at', required: true, value: zurichToday() });
    const text = el('input', { type: 'text', name: 'text', required: true, maxLength: 500, placeholder: 'For example: onboarding step 3 rebuilt' });
    const form = el('form', { class: 'an-noteform' }, fieldTile({ label: 'Date', control: date }), fieldTile({ label: 'What changed', control: text }), button({ label: 'Add note', type: 'submit' }));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const t = text.value.trim();
      if (!t) return;
      const { error: err } = await client().from('admin_notes').insert({ at: date.value, text: t });
      if (err) { toast(errorText(err.message)); return; }
      toast('Note added');
      page.render();
    });
    const list = rows.length
      ? el('div', {}, ...rows.map((n) => el('div', { class: 'an-noterow' },
        el('span', { textContent: new Date(n.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) }),
        el('span', { textContent: n.text }),
        button({ label: 'Remove', kind: 'danger', small: true, onClick: async () => {
          if (!confirm(`Remove the note "${n.text.slice(0, 80)}"?`)) return;
          const { error: err } = await client().from('admin_notes').delete().eq('id', n.id);
          if (err) { toast(errorText(err.message)); return; }
          toast('Note removed');
          page.render();
        } }))))
      : inlineEmpty('No notes yet.', 'Add one when you ship something you want to see in the charts.');
    return { body: [list, form] };
  });
  return [el('div', { class: 'an-cards' }, rel, notes)];
}
