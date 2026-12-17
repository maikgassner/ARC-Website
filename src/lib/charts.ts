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
// labelColor: the name's colour in endLabels (a text token, never the line's).
type Series = { name: string; color: string; values: number[]; area?: boolean; labelColor?: string };
type Marker = { at: string; label: string; kind?: string };
// crossing: where series 0 first rises above series 1 (revenue over costs),
// marked with a dashed line, a dot and this label (the finance break-even).
// crossingAt: the index where it happens, when the caller decides (-1 = not
// in this chart). Without it the first index where series 0 is above.
// now: the current point. A hairline with this label there, and the lines
// after it dashed (actual before, plan after).
// tipRows: the tooltip rows of a point (default: one row per series).
// showLabel: which x labels to draw (default: evenly spaced by width).
// Finance options (other charts leave them out and stay as they were):
// evenTicks: grid steps of 1, 2, 2.5 or 5 x 10^k, so the axis reads
// 0, 250, 500, 750, 1'000 (never 625). between: fills the space between
// series 0 and 1, `below` where series 0 is under series 1 (loss), `above`
// where it is over (profit), each with a label at its widest point.
// endLabels: each line named at its right end with its last value, instead
// of a legend. callout: a pinned box at the crossing (title + rows), in
// place of the crossing label.
type Fill = { color: string; opacity: number; label?: string; labelColor?: string };
export function lineChart(opts: { labels: string[]; iso?: string[]; series: Series[]; markers?: Marker[]; height?: number; width?: number; fmt?: (v: number) => string; tipLabel?: (i: number) => string; crossing?: string; crossingAt?: number; now?: { index: number; label: string }; tipRows?: (i: number) => (string | [string, string])[]; showLabel?: (i: number) => boolean; evenTicks?: boolean; between?: { below: Fill; above: Fill }; endLabels?: boolean; callout?: { title: string; rows: { label: string; value: string; accent?: boolean }[] } }): SVGSVGElement {
  const W = opts.width ?? 760, H = opts.height ?? 220, L = opts.evenTicks ? 44 : 36, R = opts.endLabels ? 78 : 16, T = 14, B = 26;
  const n = opts.labels.length;
  const all = opts.series.flatMap((x) => x.values);
  let max = niceMax(Math.max(1, ...all));
  // Counts (people, sessions) with a small maximum: four grid steps of 0.25
  // would read "0, 0, 1, 1, 1". Keep the steps whole numbers.
  if (all.every(Number.isInteger) && max < 20 && max % 4) max = Math.ceil(max / 4) * 4;
  let ticks = 4;
  if (opts.evenTicks) {
    const top = Math.max(1, ...all);
    const p = 10 ** Math.floor(Math.log10(top / 4));
    const stepV = [1, 2, 2.5, 5, 10].map((m) => m * p).find((m) => m * 4 >= top) ?? top / 4;
    ticks = Math.max(1, Math.ceil(top / stepV));
    max = ticks * stepV;
  }
  const x = (i: number) => L + (n <= 1 ? 0 : (i / (n - 1)) * (W - L - R));
  const y = (v: number) => T + (1 - v / max) * (H - T - B);
  const fmt = opts.fmt ?? ((v: number) => compact(v));
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'an-chart', role: 'img' });
  for (let k = 0; k <= ticks; k++) {
    const v = (max / ticks) * k;
    svg.append(s('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: k === 0 ? 'an-base' : 'an-grid' }), s('text', { x: L - 6, y: y(v) + 4, class: 'an-axis', 'text-anchor': 'end' }, fmt(v)));
  }
  if (opts.between && opts.series.length >= 2 && n > 1) {
    const [a, b] = [opts.series[0].values, opts.series[1].values];
    const paths = { below: '', above: '' };
    const poly = (side: 'below' | 'above', pts: [number, number][]) => { paths[side] += `M${pts.map(([px, py]) => `${px},${py}`).join('L')}Z`; };
    for (let i = 0; i < n - 1; i++) {
      const d0 = (a[i] ?? 0) - (b[i] ?? 0), d1 = (a[i + 1] ?? 0) - (b[i + 1] ?? 0);
      if (d0 === 0 && d1 === 0) continue;
      if (d0 * d1 >= 0) {
        poly(d0 + d1 < 0 ? 'below' : 'above', [[x(i), y(a[i])], [x(i + 1), y(a[i + 1])], [x(i + 1), y(b[i + 1])], [x(i), y(b[i])]]);
      } else {
        const t = d0 / (d0 - d1);
        const cx = x(i) + t * (x(i + 1) - x(i)), cy = y(a[i] + t * (a[i + 1] - a[i]));
        poly(d0 < 0 ? 'below' : 'above', [[x(i), y(a[i])], [cx, cy], [x(i), y(b[i])]]);
        poly(d1 < 0 ? 'below' : 'above', [[cx, cy], [x(i + 1), y(a[i + 1])], [x(i + 1), y(b[i + 1])]]);
      }
    }
    for (const side of ['below', 'above'] as const) {
      const f = opts.between[side];
      if (!paths[side]) continue;
      svg.append(s('path', { d: paths[side], fill: f.color, 'fill-opacity': f.opacity, stroke: 'none' }));
      if (!f.label) continue;
      // The label where the gap is widest, when there is room for it.
      // Of the points at least 70 % as wide as the widest, the middle one,
      // so the label sits inside the area and not on its edge.
      const gaps = Array.from({ length: n }, (_, i) => {
        const d = (a[i] ?? 0) - (b[i] ?? 0);
        return (side === 'below' ? d < 0 : d > 0) ? Math.abs(y(a[i]) - y(b[i])) : 0;
      });
      const widest = Math.max(...gaps);
      if (widest < 16) continue;
      const wide = gaps.map((g, i) => (g >= widest * 0.7 ? i : -1)).filter((i) => i >= 0);
      const best = wide[Math.floor(wide.length / 2)];
      const nearEnd = x(best) > W - R - 40, nearStart = x(best) < L + 40;
      svg.append(s('text', {
        x: x(best) + (nearEnd ? -6 : nearStart ? 6 : 0), y: (y(a[best]) + y(b[best])) / 2 + 4, class: 'an-axis', 'font-weight': 600,
        'text-anchor': nearEnd ? 'end' : nearStart ? 'start' : 'middle', fill: f.labelColor,
      }, f.label));
    }
  }
  const step = Math.max(1, Math.ceil(n / Math.max(3, Math.min(8, Math.floor(W / 100)))));
  const showLabel = opts.showLabel ?? ((i: number) => (i % step === 0 && n - 1 - i >= step * 0.6) || i === n - 1);
  opts.labels.forEach((l, i) => { if (showLabel(i)) svg.append(s('text', { x: x(i), y: H - 6, class: 'an-axis', 'text-anchor': i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle' }, l)); });
  // Release markers and notes: a hairline and a small flag.
  for (const m of opts.markers ?? []) {
    const idx = opts.iso?.indexOf(m.at.slice(0, 10)) ?? -1;
    if (idx < 0) continue;
    const g = s('g', { class: `an-marker ${m.kind ?? ''}` }, s('line', { x1: x(idx), x2: x(idx), y1: T, y2: H - B }), s('circle', { cx: x(idx), cy: T + 2, r: 4 }));
    hover(g, () => [m.kind === 'note' ? 'Note' : m.kind === 'update' ? 'Update' : 'Release', m.label]);
    svg.append(g);
  }
  const nowAt = opts.now && opts.now.index >= 0 && opts.now.index < n ? opts.now.index : -1;
  if (opts.now && nowAt >= 0) {
    svg.append(
      s('line', { x1: x(nowAt), x2: x(nowAt), y1: T, y2: H - B, class: 'an-now' }),
      // At the top, one line under the crossing label, clear of the data.
      s('text', { x: x(nowAt) + (x(nowAt) > W - 80 ? -6 : 6), y: T + 24, class: 'an-axis', 'text-anchor': x(nowAt) > W - 80 ? 'end' : 'start' }, opts.now.label));
  }
  // With a "now" point, the plan part after it is dashed. A "now" before the
  // chart (index < 0 with now given) makes the whole line plan.
  const solidTo = !opts.now ? n - 1 : opts.now.index >= n ? n - 1 : opts.now.index;
  const line = (se: Series, from: number, to: number, dashed: boolean) => s('polyline', {
    points: se.values.slice(from, to + 1).map((v, k) => `${x(k + from)},${y(v)}`).join(' '),
    fill: 'none', stroke: se.color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', 'stroke-dasharray': dashed ? '5 5' : undefined,
  });
  for (const se of opts.series) {
    const pts = se.values.map((v, i) => `${x(i)},${y(v)}`).join(' ');
    if (se.area) svg.append(s('polygon', { points: `${x(0)},${y(0)} ${pts} ${x(n - 1)},${y(0)}`, fill: se.color, 'fill-opacity': 0.1 }));
    if (solidTo >= 1 || (solidTo === 0 && n === 1)) svg.append(line(se, 0, solidTo, false));
    if (solidTo < n - 1) svg.append(line(se, Math.max(0, solidTo), n - 1, true));
    const last = se.values.length - 1;
    if (last >= 0) svg.append(s('circle', { cx: x(last), cy: y(se.values[last]), r: 4, fill: se.color, stroke: 'var(--surface)', 'stroke-width': 2 }));
  }
  if (opts.endLabels && n > 0) {
    // Name and last value right of each line's end, pushed apart when close.
    const ends = opts.series.map((se) => ({ se, py: y(se.values[n - 1] ?? 0) })).sort((p, q) => p.py - q.py);
    for (let k = 1; k < ends.length; k++) if (ends[k].py - ends[k - 1].py < 30) ends[k].py = ends[k - 1].py + 30;
    for (const { se, py } of ends) {
      const top = Math.min(Math.max(py, T + 4), H - B - 18);
      svg.append(s('text', { x: x(n - 1) + 8, y: top, class: 'an-axis' },
        s('tspan', { 'font-weight': 700, fill: se.labelColor ?? 'var(--fg)' }, se.name),
        s('tspan', { x: x(n - 1) + 8, dy: 14 }, fmt(se.values[n - 1] ?? 0))));
    }
  }
  if (opts.crossing && opts.series.length >= 2) {
    const [a, b] = [opts.series[0].values, opts.series[1].values];
    const only = opts.crossingAt;
    for (let i = only ?? 0; i >= 0 && i < n; i++) {
      const d = (a[i] ?? 0) - (b[i] ?? 0);
      if (only === undefined && d <= 0) continue;
      // Already above at the first point (or the point before was above
      // too, crossingAt after a month that did not count): mark it at i.
      // Else where the lines cross between i-1 and i.
      const prev = i === 0 ? d : (a[i - 1] ?? 0) - (b[i - 1] ?? 0);
      const t = i === 0 || prev > 0 || d <= prev ? 1 : -prev / (d - prev);
      const px = i === 0 ? x(0) : x(i - 1) + t * (x(i) - x(i - 1));
      const pv = i === 0 ? a[0] : (a[i - 1] ?? 0) + t * ((a[i] ?? 0) - (a[i - 1] ?? 0));
      svg.append(
        s('line', { x1: px, x2: px, y1: T, y2: H - B, stroke: 'var(--fg2)', 'stroke-width': 1, 'stroke-dasharray': '4 4' }),
        s('circle', { cx: px, cy: y(pv), r: 5, fill: 'var(--surface)', stroke: 'var(--fg)', 'stroke-width': 2 }));
      if (!opts.callout) {
        svg.append(s('text', { x: px + (px > W - 120 ? -8 : 8), y: T + 10, class: 'an-axis', 'text-anchor': px > W - 120 ? 'end' : 'start', 'font-weight': 700 }, opts.crossing));
      } else {
        // A pinned box like the tooltip, left of the point (right when there
        // is no room), above it, kept inside the plot.
        const c = opts.callout, bw = 168, bh = 30 + c.rows.length * 15;
        const bx = px - bw - 14 >= L ? px - bw - 14 : Math.min(px + 14, W - bw - 2);
        const by = Math.max(T, Math.min(y(pv) - bh - 10, H - B - bh));
        svg.append(s('g', { class: 'an-callout' },
          s('rect', { x: bx, y: by, width: bw, height: bh, rx: 8 }),
          s('text', { x: bx + 10, y: by + 18, class: 'an-callout-head' }, c.title),
          ...c.rows.flatMap((r, k) => [
            s('text', { x: bx + 10, y: by + 36 + k * 15, class: 'an-axis' }, r.label),
            s('text', { x: bx + bw - 10, y: by + 36 + k * 15, class: `an-callout-val${r.accent ? ' accent' : ''}`, 'text-anchor': 'end' }, r.value),
          ])));
      }
      break;
    }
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
    showTip(e, [opts.tipLabel ? opts.tipLabel(i) : opts.labels[i], ...(opts.tipRows ? opts.tipRows(i) : opts.series.map((se): [string, string] => [se.name, fmt(se.values[i] ?? 0)]))]);
  });
  hit.addEventListener('mouseleave', () => { cross.setAttribute('visibility', 'hidden'); dots.forEach((d) => d.setAttribute('visibility', 'hidden')); hideTip(); });
  svg.append(cross, ...dots, hit);
  return svg;
}

// ── columns (histogram / ordered buckets) ────────────────────────────
// tip: the tooltip lines of a column (defaults to label + value + note).
// values: false leaves the number above each column out (many narrow
// columns, e.g. 30 days). labelEvery: only every n-th label under the axis
// (the last one always). An item's color overrides the chart's (one bar
// emphasised, e.g. the current week).
export function columns(opts: { items: { label: string; value: number; note?: string; tip?: (string | [string, string])[]; color?: string }[]; color?: string; height?: number; width?: number; fmt?: (v: number) => string; highlight?: (i: number) => boolean; values?: boolean; labelEvery?: number }): SVGSVGElement {
  const W = opts.width ?? 760, H = opts.height ?? 200, L = 8, R = 8, T = 22, B = 26;
  const n = Math.max(1, opts.items.length);
  const max = niceMax(Math.max(1, ...opts.items.map((i) => i.value)));
  const band = (W - L - R) / n, bw = Math.min(56, band * 0.6);
  const fmt = opts.fmt ?? ((v: number) => nf(v));
  const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, class: 'an-chart', role: 'img' });
  svg.append(s('line', { x1: L, x2: W - R, y1: H - B, y2: H - B, class: 'an-base' }));
  opts.items.forEach((it, i) => {
    const h = (it.value / max) * (H - T - B), cx = L + band * i + band / 2, top = H - B - h;
    const color = opts.highlight && !opts.highlight(i) ? 'var(--chartNone)' : (it.color ?? opts.color ?? 'var(--chartSingle)');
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

// ── horizontal bars (ranked list) ────────────────────────────────────
// flag: the row gets a coral tint (a value that needs attention).
export function hbars(items: { label: string; value: number; of?: number; sub?: string; color?: string; flag?: boolean; tip?: (string | [string, string])[]; onClick?: () => void }[], opts: { fmt?: (v: number) => string; pct?: boolean } = {}): HTMLDivElement {
  const box = document.createElement('div'); box.className = 'an-hbars';
  const max = Math.max(1, ...items.map((i) => i.of ?? i.value));
  const fmt = opts.fmt ?? ((v: number) => nf(v));
  for (const it of items) {
    const row = document.createElement(it.onClick ? 'button' : 'div');
    row.className = it.flag ? 'an-hrow flag' : 'an-hrow';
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
