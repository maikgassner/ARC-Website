// Opening hours: one tile per day. (/admin/places/edit, see state.ts)
import { el } from '../admin';
import { button, fieldTile, toggleSwitch } from '../adminUi';
import { WEEKDAYS, WEEKDAYS_SHORT, parseHours, serializeHours, textOf } from '../places';
import { S, view, cur } from './state';
import { setVal, unflag } from './form';

// ---------- Opening hours ----------
// Fixed hours are optional on top of the link: the switch shows the days.
// Each day keeps its own text ("09:00–sunset", "Closed", or empty = not
// shown in the app). Pick days, then type their hours. Switching off
// clears the hours on save.
export function hoursField() {
  const vals = cur().values;
  const days = parseHours(textOf(vals.hours));
  const picked = new Set<number>(days.every((d) => !d) ? [0, 1, 2, 3, 4, 5, 6] : []);
  const save = () => setVal('hours', serializeHours(days) || null);
  const grid = el('div', { class: 'pe-days', role: 'group', 'aria-label': 'Days' });
  const input = el('input', { type: 'text', placeholder: 'e.g. 09:00–sunset' });
  const hoursTile = fieldTile({ label: 'Hours', control: input });
  const label = hoursTile.querySelector('.a-field-label');
  const common = () => {
    const vs = [...picked].map((i) => days[i]);
    return vs.length && vs.every((x) => x === vs[0]) ? vs[0] : null;
  };
  const paintDays = () => grid.replaceChildren(...days.map((d, i) => el('button', {
    type: 'button', class: `pe-day${d === 'Closed' ? ' closed' : d ? ' open' : ''}`, 'aria-pressed': String(picked.has(i)),
    title: `${WEEKDAYS[i]}: ${d || 'not shown'}`,
    onclick: () => { if (picked.has(i)) picked.delete(i); else picked.add(i); paintPick(); },
  }, el('strong', { textContent: WEEKDAYS_SHORT[i] }), el('small', { textContent: d === 'Closed' ? 'Closed' : d || 'Not shown' }))));
  const paintPick = () => {
    paintDays();
    const order = [...picked].sort((a, b) => a - b);
    if (label) label.textContent = order.length === 7 ? 'Hours every day' : order.length ? `Hours on ${order.map((i) => WEEKDAYS_SHORT[i]).join(', ')}` : 'Hours';
    input.disabled = !order.length;
    const c = common();
    input.value = c ?? '';
    input.placeholder = !order.length ? 'Pick one or more days above' : c === null ? 'Different hours. Type to give them all the same' : 'e.g. 09:00–sunset';
  };
  const setPicked = (value: string) => { picked.forEach((i) => { days[i] = value; }); save(); paintPick(); };
  input.addEventListener('input', () => { picked.forEach((i) => { days[i] = input.value; }); save(); paintDays(); });
  paintPick();
  const body = el('div', { class: 'pe-hours-body', hidden: !vals._showHours },
    grid,
    hoursTile,
    el('div', { class: 'pe-row' },
      button({ label: 'All days', kind: 'secondary', small: true, onClick: () => { for (let i = 0; i < 7; i++) picked.add(i); paintPick(); } }),
      button({ label: 'Set to closed', kind: 'secondary', small: true, onClick: () => setPicked('Closed') }),
      button({ label: 'Clear', kind: 'secondary', small: true, onClick: () => setPicked('') })),
    el('p', { class: 'a-hint', textContent: 'Pick days, then type their hours. A day left empty is not shown in the app. “Closed” says so.' }));
  const flagged = S.fromWeb.has('hours');
  return el('div', { class: `pe-hours${flagged ? ' flagged' : ''}`, 'data-key': 'hours' },
    flagged && el('span', { class: 'a-tl', textContent: 'Opening hours · From website', 'data-label': 'Opening hours' }),
    toggleSwitch({ label: 'Also show fixed opening hours in the app', checked: vals._showHours === true, onChange: (on) => { vals._showHours = on; body.hidden = !on; unflag('hours'); view.touch(); } }),
    body);
}
