// Small SVG / DOM charts for the admin analytics (no library): line with
// crosshair, columns (histograms), paired columns, horizontal bars, funnel,
// heatmap, step-flow diagram. Built to the data-viz
// rules: thin marks, 4 px rounded data ends, 2 px lines, recessive hairline
// grid, text in text colours (never the series colour), a hover tooltip on
// every mark, one y-axis only.
// Colours: the --chart* tokens (styles/admin-tokens.css). One series:
// --chartSingle. Up to 4: --chartFocus1..4. More: --chartSeries1..8 in order.
// Amounts: --chartSeq1..6. None / too few: --chartNone. Styles: admin-ui.css.
// Security: every label (screen names, notes, steps) goes in as a text node.
import { formatNumber } from './adminUi';

const NS = 'http://www.w3.org/2000/svg';
type Attrs = Record<string, string | number | undefined>;
function s<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Attrs = {}, ...kids: (Node | string | null | undefined)[]): SVGElementTagNameMap[K] {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== undefined) n.setAttribute(k, String(v));
  for (const k of kids) if (k != null) n.append(typeof k === 'string' ? document.createTextNode(k) : k);
  return n;
}

// 1'284 (the admin's number format), '–' when there is no number.
export const nf = (v: number | null | undefined, digits = 0) =>
  v == null || Number.isNaN(Number(v)) ? '–' : formatNumber(Number(v), digits);
export const compact = (v: number) => (Math.abs(v) >= 1000 ? `${nf(v / 1000, 1)}K` : nf(v));
export const dur = (sec: number | null | undefined) => {
  if (sec == null) return '–';
  if (sec < 60) return `${nf(sec, sec < 10 ? 1 : 0)} s`;
  if (sec < 3600) return `${nf(sec / 60, 1)} min`;
  if (sec < 86400) return `${nf(sec / 3600, 1)} h`;
  return `${nf(sec / 86400, 1)} d`;
};

// ── tooltip (one per page) ───────────────────────────────────────────
let tip: HTMLDivElement | null = null;
function tipEl() {
  if (!tip) { tip = document.createElement('div'); tip.className = 'an-tip'; tip.setAttribute('role', 'status'); document.body.append(tip); }
  return tip;
}
function showTip(e: MouseEvent | { clientX: number; clientY: number }, lines: (string | [string, string])[]) {
  const t = tipEl();
  t.replaceChildren(...lines.map((l, i) => {
    const row = document.createElement('div');
    if (Array.isArray(l)) {
      const k = document.createElement('span'); k.textContent = l[0];
      const v = document.createElement('b'); v.textContent = l[1];
      row.className = 'an-tip-row'; row.append(k, v);
    } else { row.textContent = l; if (i === 0) row.className = 'an-tip-head'; }
    return row;
  }));
  t.style.display = 'block';
  const w = t.offsetWidth, h = t.offsetHeight;
  const x = Math.min(window.innerWidth - w - 12, e.clientX + 14);
  const y = e.clientY - h - 12 < 8 ? e.clientY + 16 : e.clientY - h - 12;
  t.style.left = `${x + window.scrollX}px`; t.style.top = `${y + window.scrollY}px`;
}
export function hideTip() { if (tip) tip.style.display = 'none'; }
function hover(node: Element, lines: () => (string | [string, string])[]) {
  node.addEventListener('mousemove', (e) => showTip(e as MouseEvent, lines()));
  node.addEventListener('mouseleave', hideTip);
}

const niceMax = (v: number) => {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((m) => m >= v) ?? v;
};

// ── line chart (time series) ─────────────────────────────────────────
type Series = { name: string; color: string; values: number[]; area?: boolean };
type Marker = { at: string; label: string; kind?: string };
export function lineChart(opts: { labels: string[]; iso?: string[]; series: Series[]; markers?: Marker[]; height?: number; width?: number; fmt?: (v: number) => string; tipLabel?: (i: number) => string }): SVGSVGElement {
  const W = opts.width ?? 760, H = opts.height ?? 220, L = 36, R = 16, T = 14, B = 26;
  const n = opts.labels.length;
  const all = opts.series.flatMap((x) => x.values);
  let max = niceMax(Math.max(1, ...all));
  // Counts (people, sessions) with a small maximum: four grid steps of 0.25
  // would read "0, 0, 1, 1, 1". Keep the steps whole numbers.
  if (all.every(Number.isInteger) && max < 20 && max % 4) max = Math.ceil(max / 4) * 4;
  const x = (i: number) => L + (n <= 1 ? 0 : (i / (n - 1)) * (W - L - R));
  const y = (v: number) => T + (1 - v / max) * (H - T - B);
  const fmt = opts.fmt ?? ((v: number) => compact(v));
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'an-chart', role: 'img' });
  for (let k = 0; k <= 4; k++) {
    const v = (max / 4) * k;
    svg.append(s('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: k === 0 ? 'an-base' : 'an-grid' }), s('text', { x: L - 6, y: y(v) + 4, class: 'an-axis', 'text-anchor': 'end' }, fmt(v)));
  }
  const step = Math.max(1, Math.ceil(n / Math.max(3, Math.min(8, Math.floor(W / 100)))));
  opts.labels.forEach((l, i) => { if ((i % step === 0 && n - 1 - i >= step * 0.6) || i === n - 1) svg.append(s('text', { x: x(i), y: H - 6, class: 'an-axis', 'text-anchor': i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle' }, l)); });
  // Release markers and notes: a hairline and a small flag.
  for (const m of opts.markers ?? []) {
    const idx = opts.iso?.indexOf(m.at.slice(0, 10)) ?? -1;
    if (idx < 0) continue;
    const g = s('g', { class: `an-marker ${m.kind ?? ''}` }, s('line', { x1: x(idx), x2: x(idx), y1: T, y2: H - B }), s('circle', { cx: x(idx), cy: T + 2, r: 4 }));
    hover(g, () => [m.kind === 'note' ? 'Note' : m.kind === 'update' ? 'Update' : 'Release', m.label]);
    svg.append(g);
  }
  for (const se of opts.series) {
    const pts = se.values.map((v, i) => `${x(i)},${y(v)}`).join(' ');
    if (se.area) svg.append(s('polygon', { points: `${x(0)},${y(0)} ${pts} ${x(n - 1)},${y(0)}`, fill: se.color, 'fill-opacity': 0.1 }));
    svg.append(s('polyline', { points: pts, fill: 'none', stroke: se.color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    const last = se.values.length - 1;
    if (last >= 0) svg.append(s('circle', { cx: x(last), cy: y(se.values[last]), r: 4, fill: se.color, stroke: 'var(--surface)', 'stroke-width': 2 }));
  }
  // Crosshair + tooltip over the whole plot.
  const cross = s('line', { y1: T, y2: H - B, class: 'an-cross', visibility: 'hidden' });
  const dots = opts.series.map((se) => s('circle', { r: 4, fill: se.color, stroke: 'var(--surface)', 'stroke-width': 2, visibility: 'hidden' }));
  const hit = s('rect', { x: L, y: T, width: W - L - R, height: H - T - B, fill: 'transparent' });
  hit.addEventListener('mousemove', (e) => {
    const r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.max(0, Math.min(n - 1, Math.round(((px - L) / (W - L - R)) * (n - 1))));
    cross.setAttribute('x1', String(x(i))); cross.setAttribute('x2', String(x(i))); cross.setAttribute('visibility', 'visible');
    dots.forEach((d, k) => { d.setAttribute('cx', String(x(i))); d.setAttribute('cy', String(y(opts.series[k].values[i] ?? 0))); d.setAttribute('visibility', 'visible'); });
    showTip(e, [opts.tipLabel ? opts.tipLabel(i) : opts.labels[i], ...opts.series.map((se): [string, string] => [se.name, fmt(se.values[i] ?? 0)])]);
  });
  hit.addEventListener('mouseleave', () => { cross.setAttribute('visibility', 'hidden'); dots.forEach((d) => d.setAttribute('visibility', 'hidden')); hideTip(); });
  svg.append(cross, ...dots, hit);
  return svg;
}

// ── columns (histogram / ordered buckets) ────────────────────────────
// tip: the tooltip lines of a column (defaults to label + value + note).
// values: false leaves the number above each column out (many narrow
// columns, e.g. 30 days). labelEvery: only every n-th label under the axis
// (the last one always).
export function columns(opts: { items: { label: string; value: number; note?: string; tip?: (string | [string, string])[] }[]; color?: string; height?: number; width?: number; fmt?: (v: number) => string; highlight?: (i: number) => boolean; values?: boolean; labelEvery?: number }): SVGSVGElement {
  const W = opts.width ?? 760, H = opts.height ?? 200, L = 8, R = 8, T = 22, B = 26;
  const n = Math.max(1, opts.items.length);
  const max = niceMax(Math.max(1, ...opts.items.map((i) => i.value)));
  const band = (W - L - R) / n, bw = Math.min(56, band * 0.6);
  const fmt = opts.fmt ?? ((v: number) => nf(v));
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'an-chart', role: 'img' });
  svg.append(s('line', { x1: L, x2: W - R, y1: H - B, y2: H - B, class: 'an-base' }));
  opts.items.forEach((it, i) => {
    const h = (it.value / max) * (H - T - B), cx = L + band * i + band / 2, top = H - B - h;
    const color = opts.highlight && !opts.highlight(i) ? 'var(--chartNone)' : (opts.color ?? 'var(--chartSingle)');
    const r = Math.min(4, h / 2);
    const g = s('g', {},
      s('path', { d: `M${cx - bw / 2},${H - B} V${top + r} q0,-${r} ${r},-${r} H${cx + bw / 2 - r} q${r},0 ${r},${r} V${H - B} Z`, fill: color }),
      opts.values === false ? null : s('text', { x: cx, y: top - 6, class: 'an-val', 'text-anchor': 'middle' }, fmt(it.value)),
      !opts.labelEvery || i % opts.labelEvery === 0 || i === n - 1 ? s('text', { x: cx, y: H - 8, class: 'an-axis', 'text-anchor': 'middle' }, it.label) : null,
      s('rect', { x: cx - band / 2, y: T, width: band, height: H - T - B, fill: 'transparent' }));
    hover(g, () => it.tip ?? [it.label, ['Count', fmt(it.value)], ...(it.note ? [it.note] : [])]);
    svg.append(g);
  });
  return svg;
}

// ── paired columns (two measures per period, e.g. new and active users) ──
export function pairColumns(opts: { items: { label: string; sub?: string; a: number; b: number }[]; names: [string, string]; colors?: [string, string]; height?: number; width?: number }): SVGSVGElement {
  const W = opts.width ?? 760, H = opts.height ?? 220, L = 8, R = 8, T = 22, B = 34;
  const n = Math.max(1, opts.items.length);
  const max = niceMax(Math.max(1, ...opts.items.flatMap((i) => [i.a, i.b])));
  const band = (W - L - R) / n, bw = Math.min(22, band * 0.3);
  const [ca, cb] = opts.colors ?? ['var(--chartFocus1)', 'var(--chartFocus2)'];
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'an-chart', role: 'img' });
  svg.append(s('line', { x1: L, x2: W - R, y1: H - B, y2: H - B, class: 'an-base' }));
  const bar = (x: number, v: number, color: string) => {
    const h = (v / max) * (H - T - B), top = H - B - h, r = Math.min(4, h / 2);
    return s('g', {},
      s('path', { d: `M${x},${H - B} V${top + r} q0,-${r} ${r},-${r} H${x + bw - r} q${r},0 ${r},${r} V${H - B} Z`, fill: color }),
      v > 0 ? s('text', { x: x + bw / 2, y: top - 5, class: 'an-val', 'text-anchor': 'middle' }, nf(v)) : null);
  };
  opts.items.forEach((it, i) => {
    const cx = L + band * i + band / 2;
    const g = s('g', {}, bar(cx - bw - 1, it.a, ca), bar(cx + 1, it.b, cb),
      s('text', { x: cx, y: H - 18, class: 'an-axis', 'text-anchor': 'middle' }, it.label),
      it.sub ? s('text', { x: cx, y: H - 4, class: 'an-axis', 'text-anchor': 'middle' }, it.sub) : null,
      s('rect', { x: cx - band / 2, y: T, width: band, height: H - T - B, fill: 'transparent' }));
    hover(g, () => [`${it.label}${it.sub ? ` ${it.sub}` : ''}`, [opts.names[0], nf(it.a)], [opts.names[1], nf(it.b)]]);
    svg.append(g);
  });
  return svg;
}

// ── bars + line around zero (money per year, Finanzen) ───────────────
// Per item: up to three bars side by side from zero (e.g. revenue, costs)
// and one value on a line (what is left). Values may be negative: the axis
// runs from the lowest to the highest value, and zero is drawn as a clear
// dashed line with its own label (zeroLabel, e.g. "Break-even").
// sub: a second line under the label ("Plan", "Ist").
export function barsLine(opts: {
  items: { label: string; sub?: string; bars: number[]; line: number }[];
  barNames: string[]; barColors: string[]; lineName: string; lineColor: string; zeroLabel: string;
  height?: number; width?: number; fmt?: (v: number) => string; tipFmt?: (v: number) => string;
}): SVGSVGElement {
  const W = opts.width ?? 760, H = opts.height ?? 260, L = 48, R = 12, T = 16, B = 38;
  const n = Math.max(1, opts.items.length);
  const all = opts.items.flatMap((i) => [...i.bars, i.line]);
  const rawMax = Math.max(0, ...all), rawMin = Math.min(0, ...all);
  const step = niceMax(Math.max(1, rawMax - rawMin) / 4);
  const hi = Math.max(step, Math.ceil(rawMax / step) * step), lo = Math.floor(rawMin / step) * step;
  const y = (v: number) => T + ((hi - v) / (hi - lo)) * (H - T - B);
  const fmt = opts.fmt ?? ((v: number) => compact(v));
  const tipFmt = opts.tipFmt ?? fmt;
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'an-chart', role: 'img' });
  for (let v = lo; v <= hi + step / 2; v += step) {
    if (Math.abs(v) < step / 1e6) continue;
    svg.append(s('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'an-grid' }), s('text', { x: L - 6, y: y(v) + 4, class: 'an-axis', 'text-anchor': 'end' }, fmt(v)));
  }
  const band = (W - L - R) / n, k = Math.max(1, opts.barColors.length);
  const bw = Math.min(28, (band * 0.62) / k);
  const cx = (i: number) => L + band * i + band / 2;
  opts.items.forEach((it, i) => {
    const g = s('g', {});
    it.bars.forEach((v, b) => {
      const x = cx(i) - (k * bw + (k - 1) * 2) / 2 + b * (bw + 2);
      const top = y(Math.max(0, v)), bottom = y(Math.min(0, v)), h = bottom - top, r = Math.min(4, h / 2);
      if (h <= 0) return;
      // Rounded at the end away from zero (top for positive, bottom for negative).
      const d = v >= 0
        ? `M${x},${bottom} V${top + r} q0,-${r} ${r},-${r} H${x + bw - r} q${r},0 ${r},${r} V${bottom} Z`
        : `M${x},${top} V${bottom - r} q0,${r} ${r},${r} H${x + bw - r} q${r},0 ${r},-${r} V${top} Z`;
      g.append(s('path', { d, fill: opts.barColors[b] }));
    });
    g.append(s('text', { x: cx(i), y: H - 20, class: 'an-axis', 'text-anchor': 'middle' }, it.label));
    if (it.sub) g.append(s('text', { x: cx(i), y: H - 6, class: 'an-axis', 'text-anchor': 'middle' }, it.sub));
    g.append(s('rect', { x: cx(i) - band / 2, y: T, width: band, height: H - T - B, fill: 'transparent' }));
    hover(g, () => [`${it.label}${it.sub ? ` · ${it.sub}` : ''}`, ...it.bars.map((v, b): [string, string] => [opts.barNames[b], tipFmt(v)]), [opts.lineName, tipFmt(it.line)]]);
    svg.append(g);
  });
  // Zero: the break-even line, above the bars so it stays visible.
  svg.append(
    s('line', { x1: L, x2: W - R, y1: y(0), y2: y(0), class: 'an-zero' }),
    s('text', { x: W - R, y: y(0) - 6, class: 'an-zero-label', 'text-anchor': 'end' }, opts.zeroLabel),
    s('text', { x: L - 6, y: y(0) + 4, class: 'an-axis', 'text-anchor': 'end' }, fmt(0)));
  const pts = opts.items.map((it, i) => `${cx(i)},${y(it.line)}`).join(' ');
  if (opts.items.length > 1) svg.append(s('polyline', { points: pts, fill: 'none', stroke: opts.lineColor, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'pointer-events': 'none' }));
  opts.items.forEach((it, i) => svg.append(s('circle', { cx: cx(i), cy: y(it.line), r: 4, fill: opts.lineColor, stroke: 'var(--surface)', 'stroke-width': 2, 'pointer-events': 'none' })));
  return svg;
}

// ── horizontal bars (ranked list) ────────────────────────────────────
export function hbars(items: { label: string; value: number; of?: number; sub?: string; color?: string; tip?: (string | [string, string])[]; onClick?: () => void }[], opts: { fmt?: (v: number) => string; pct?: boolean } = {}): HTMLDivElement {
  const box = document.createElement('div'); box.className = 'an-hbars';
  const max = Math.max(1, ...items.map((i) => i.of ?? i.value));
  const fmt = opts.fmt ?? ((v: number) => nf(v));
  for (const it of items) {
    const row = document.createElement(it.onClick ? 'button' : 'div');
    row.className = 'an-hrow';
    if (it.onClick) { (row as HTMLButtonElement).type = 'button'; row.addEventListener('click', it.onClick); }
    const lab = document.createElement('span'); lab.className = 'an-hlabel'; lab.textContent = it.label;
    if (it.sub) { const sub = document.createElement('small'); sub.textContent = it.sub; lab.append(sub); }
    const track = document.createElement('span'); track.className = 'an-htrack';
    const fill = document.createElement('span'); fill.className = 'an-hfill';
    fill.style.width = `${Math.max(it.value > 0 ? 1.5 : 0, (it.value / (it.of ?? max)) * 100)}%`;
    if (it.color) fill.style.background = it.color;
    track.append(fill);
    const val = document.createElement('b');
    val.textContent = fmt(it.value);
    if (opts.pct && it.of) { const p = document.createElement('small'); p.textContent = ` ${nf((it.value / it.of) * 100)} %`; val.append(p); }
    if (it.onClick) row.setAttribute('aria-label', `${it.label}: ${val.textContent}`);
    row.append(lab, track, val);
    if (it.tip) hover(row, () => it.tip!);
    box.append(row);
  }
  return box;
}

// ── funnel (steps with drop between them) ────────────────────────────
// Each step: name, "86 100 %" (of the first step), a bar, and a grey line
// with the drop from the step before and the typical time in it.
// compact: no grey line under each bar (a short funnel on a dashboard).
export function funnel(steps: { label: string; value: number; median?: string; left?: number; onClick?: () => void }[], compact = false): HTMLDivElement {
  const box = document.createElement('div'); box.className = 'an-funnel';
  // Steps can be skipped and runs can start mid-flow (resumed), so a later
  // step may count more than the first: share of the largest step, never over 100 %.
  const top = Math.max(1, ...steps.map((st) => st.value));
  steps.forEach((st, i) => {
    const prev = i ? steps[i - 1].value : st.value;
    const row = document.createElement(st.onClick ? 'button' : 'div');
    row.className = 'an-fstep';
    if (st.onClick) { (row as HTMLButtonElement).type = 'button'; row.addEventListener('click', st.onClick); }
    const head = document.createElement('span'); head.className = 'an-ftop';
    const name = document.createElement('span'); name.className = 'an-fname'; name.textContent = st.label;
    const num = document.createElement('span'); num.className = 'an-fnum';
    const b = document.createElement('b'); b.textContent = nf(st.value);
    const p = document.createElement('small'); p.textContent = ` ${nf((st.value / top) * 100)} %`;
    num.append(b, p); head.append(name, num);
    const bar = document.createElement('span'); bar.className = 'an-fbar';
    const fill = document.createElement('span'); fill.className = 'an-ffill'; fill.style.width = `${Math.min(100, (st.value / top) * 100)}%`;
    bar.append(fill);
    row.append(head, bar);
    const meta = [i && prev > st.value ? `−${nf(prev - st.value)} from the step before` : '', st.left ? `${nf(st.left)} left here` : '', st.median ? `typical ${st.median}` : ''].filter(Boolean).join(' · ');
    if (meta && !compact) { const m = document.createElement('span'); m.className = 'an-fmeta'; m.textContent = meta; row.append(m); }
    hover(row, () => [st.label, ['Reached', nf(st.value)], ['Of the largest step', `${nf((st.value / top) * 100)} %`], ...(i ? [['Of previous', `${nf(prev ? (st.value / prev) * 100 : 0)} %`] as [string, string]] : []),
      ...(st.left ? [['Left here', nf(st.left)] as [string, string]] : []), ...(st.median ? [['Typical time here', st.median] as [string, string]] : []), ...(st.onClick ? ['Click: sessions that left here'] : [])]);
    box.append(row);
  });
  return box;
}

// ── heatmap (cohort × period) ────────────────────────────────────────
// counts: "1 of 2" under each share; a cell resting on fewer than minN people
// stays grey (no colour that suggests a result), the numbers still show.
// Steps of the coral ramp: 0 % grey, then 5 shades (see admin-ui.css).
export function heatmap(rows: { label: string; n: number; cells: (number | null)[]; ns: (number | null)[]; counts?: (string | null)[] }[], cols: string[], minN = 5, firstCol = 'Sign-up week'): HTMLTableElement {
  const t = document.createElement('table'); t.className = 'an-heat';
  const thead = document.createElement('thead');
  const head = document.createElement('tr');
  for (const h of [firstCol, 'People', ...cols]) { const th = document.createElement('th'); th.scope = 'col'; th.textContent = h; head.append(th); }
  thead.append(head); t.append(thead);
  const body = document.createElement('tbody');
  for (const r of rows) {
    const tr = document.createElement('tr');
    const a = document.createElement('th'); a.scope = 'row'; a.textContent = r.label; tr.append(a);
    const b = document.createElement('td'); b.textContent = nf(r.n); b.className = 'an-heat-n'; tr.append(b);
    r.cells.forEach((v, i) => {
      const td = document.createElement('td');
      if (v == null) { td.textContent = '·'; td.className = 'an-heat-na'; }
      else {
        const few = (r.ns[i] ?? 0) < minN;
        const step = v === 0 ? 0 : v < 15 ? 1 : v < 30 ? 2 : v < 45 ? 3 : v < 60 ? 4 : 5;
        td.className = few ? 'an-heat-few' : `an-heat-${step}`;
        const pct = document.createElement('span'); pct.textContent = `${nf(v)} %`;
        td.append(pct);
        const count = r.counts?.[i];
        if (count) { const c = document.createElement('small'); c.textContent = count; td.append(c); }
        hover(td, () => [`${r.label} · ${cols[i]}`, ['Came back', count ?? `${nf(v)} %`], ...(few ? [`Fewer than ${minN} people: a hint, not a result.`] : [])]);
      }
      tr.append(td);
    });
    body.append(tr);
  }
  t.append(body);
  return t;
}

// ── week heatmap (weekday × hour) ────────────────────────────────────
// cells: dow 1 (Monday) to 7 (Sunday), hour 0 to 23, sessions. Rows Mon..Sun,
// columns 0..23. Six steps of --chartSeq against the busiest hour, empty
// hours grey. Every cell has a tooltip. weekPeak() gives the busiest two hours.
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const hh = (h: number) => `${String(h).padStart(2, '0')}:00`;
function weekGrid(cells: { dow: number; hour: number; sessions: number }[]): number[][] {
  const g = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
  for (const c of cells) {
    const d = Number(c.dow), h = Number(c.hour);
    if (d >= 1 && d <= 7 && h >= 0 && h <= 23) g[d - 1][h] += Number(c.sessions) || 0;
  }
  return g;
}
export function weekPeak(cells: { dow: number; hour: number; sessions: number }[]): { day: string; from: string; to: string; sessions: number } | null {
  const g = weekGrid(cells);
  let best: { d: number; h: number; n: number } | null = null;
  for (let d = 0; d < 7; d++) for (let h = 0; h < 23; h++) {
    const n = g[d][h] + g[d][h + 1];
    if (n > 0 && (!best || n > best.n)) best = { d, h, n };
  }
  return best && { day: WEEKDAYS[best.d], from: hh(best.h), to: hh(best.h + 2), sessions: best.n };
}
export function weekHeatmap(cells: { dow: number; hour: number; sessions: number }[], unit = 'Sessions'): HTMLElement {
  const g = weekGrid(cells);
  const max = Math.max(0, ...g.flat());
  const box = document.createElement('div');
  box.className = 'an-week';
  const peak = weekPeak(cells);
  box.setAttribute('role', 'img');
  box.setAttribute('aria-label', `${unit} by weekday and hour, Zurich time.${peak ? ` Busiest: ${peak.day} ${peak.from} to ${peak.to}.` : ''}`);
  g.forEach((row, d) => {
    const day = document.createElement('span'); day.className = 'an-week-day'; day.textContent = WEEKDAYS[d].slice(0, 3); box.append(day);
    row.forEach((v, h) => {
      const c = document.createElement('i');
      const step = v > 0 && max > 0 ? Math.min(6, Math.max(1, Math.ceil((v / max) * 6))) : 0;
      c.className = `an-week-cell${step ? ` s${step}` : ''}`;
      hover(c, () => [`${WEEKDAYS[d]} ${hh(h)} to ${hh((h + 1) % 24)}`, [unit, nf(v)]]);
      box.append(c);
    });
  });
  box.append(document.createElement('span'));
  for (let h = 0; h < 24; h++) {
    const t = document.createElement('span'); t.className = 'an-week-hour';
    if (h % 6 === 0 || h === 23) t.textContent = String(h).padStart(2, '0');
    box.append(t);
  }
  return box;
}
// "Fewer ■■■■■■ More" for the week heatmap.
export function weekScale(): HTMLElement {
  const box = document.createElement('span'); box.className = 'an-week-scale'; box.setAttribute('aria-hidden', 'true');
  const word = (t: string) => { const w = document.createElement('span'); w.textContent = t; return w; };
  box.append(word('Fewer'));
  for (let i = 0; i <= 6; i++) { const c = document.createElement('i'); c.className = `an-week-cell${i ? ` s${i}` : ''}`; box.append(c); }
  box.append(word('More'));
  return box;
}

// ── flow diagram: steps as columns by order, links as ribbons ────────
// A light Sankey: each step is a node in the column of its typical position,
// link width = how often people went from one step to the next. Links that go
// back (to an earlier column) are drawn in violet (--chartSeries2).
export function stepFlow(steps: string[], links: { from_step: string; to_step: string; times: number }[], width = 760): SVGSVGElement {
  const order = [...steps, ...(links.some((l) => l.to_step === '(end)') ? ['(end)'] : [])];
  const W = width, colW = (W - 40) / Math.max(1, order.length - 1 || 1), H = 260, top = 30, nodeH = 150;
  const x = (k: number) => 20 + (order.length === 1 ? (W - 40) / 2 : k * colW);
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'an-chart', role: 'img' });
  const maxT = Math.max(1, ...links.map((l) => l.times));
  const idx = (st: string) => order.indexOf(st);
  // A long skip ahead arcs higher, but its peak (3/4 of the lift for this
  // curve) stays inside the chart: with many steps it drew over the cards above.
  const lift = (span: number) => Math.min(30 + (span - 1) * 18, (top + nodeH / 2 - 4) / 0.75);
  // Narrow columns: every second name goes under its node so names don't overlap.
  const stagger = colW < 90;
  for (const l of links) {
    const a = idx(l.from_step), b = idx(l.to_step);
    if (a < 0 || b < 0) continue;
    const w = 2 + (l.times / maxT) * 22;
    const y1 = top + nodeH / 2, back = b <= a;
    const d = back
      ? `M${x(a)},${y1} C${x(a)},${y1 + 90} ${x(b)},${y1 + 90} ${x(b)},${y1 + 6}`
      : `M${x(a)},${y1} C${(x(a) + x(b)) / 2},${y1 - lift(b - a)} ${(x(a) + x(b)) / 2},${y1 - lift(b - a)} ${x(b)},${y1}`;
    const p = s('path', { d, fill: 'none', stroke: back ? 'var(--chartSeries2)' : 'var(--chartFocus1)', 'stroke-width': w, 'stroke-opacity': back ? 0.45 : 0.35, 'stroke-linecap': 'round' });
    hover(p, () => [`${l.from_step} → ${l.to_step}`, ['Times', nf(l.times)], back ? 'Went back (loop)' : b === a + 1 ? 'Next step' : 'Skipped ahead']);
    svg.append(p);
  }
  order.forEach((st, k) => {
    svg.append(s('rect', { x: x(k) - 5, y: top + nodeH / 2 - 14, width: 10, height: 28, rx: 4, fill: st === '(end)' ? 'var(--green600)' : 'var(--chartFocus2)' }),
      s('text', { x: x(k), y: stagger && k % 2 ? top + nodeH / 2 + 30 : top + nodeH / 2 - 22, class: 'an-val', 'text-anchor': k === 0 ? 'start' : k === order.length - 1 ? 'end' : 'middle' }, st));
  });
  return svg;
}
