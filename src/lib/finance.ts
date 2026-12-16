// Finance planner (/admin/finance): the plan the admins edit, its defaults,
// and the calculation month by month. No DOM here. The plan is saved whole
// as jsonb in admin_finance_plan (ARC migration 0226), so anything read back
// is checked by normalizePlan() before use.
//
// Model (agreed with Maik 2026-12-16, month by month the same day):
//   active users    past months and the current one: the real "active in
//                   the month" (admin_finance_stats().monthly). Later months
//                   rise in a straight line from the current month to each
//                   plan year's target, which is the value in December of
//                   that year (PlanYear.active, "Ende Jahr").
//   paying          the current month: the real store subscriptions today.
//                   Earlier months: 0 (there is no history of paying). Later
//                   months: active x share paying of that month's year.
//   monthly payers  paying x share monthly, each pays the monthly price.
//   yearly payers   the rest, the yearly price spread over 12 months. Early
//                   bird spots per year as before: the yearly payers of the
//                   year (average of its months) split into early birds and
//                   regular. In the first year with yearly payers
//                   min(spots left today, yearly). Every later year the early
//                   birds of the year before renew at "renew %", and spots
//                   never taken go to new yearly payers. The year's average
//                   yearly price is used for each of its months.
//   VAT             net = gross / (1 + VAT)
//   Apple / Google  their % of net
//   RevenueCat      its % of gross, in a month whose gross passes the
//                   yearly threshold / 12
//   cost lines      the year's amount / 12 per month
//   profit tax      per year, only on a positive result (not per month)
// A year in the result table is the sum of its months, so table and chart
// agree. With constant users the year equals the old per-year calculation.

export type PlanYear = { year: number; active: number; payShare: number; monthlyShare: number };
export type CostLine = { name: string; amounts: Record<string, number> };
export type Globals = {
  priceYearly: number; priceEarly: number; earlySpots: number; priceMonthly: number; earlyRenew: number;
  vat: number; storeFee: number; rcThreshold: number; rcPct: number; profitTax: number;
};
export type Plan = { version: 1; years: PlanYear[]; globals: Globals; costs: CostLine[] };

export const DEFAULT_GLOBALS: Globals = {
  priceYearly: 55, priceEarly: 45, earlySpots: 100, priceMonthly: 6.9, earlyRenew: 80,
  vat: 11.5, storeFee: 15, rcThreshold: 26000, rcPct: 1, profitTax: 12.5,
};

const DEFAULT_COSTS: [string, number, number][] = [
  ['Supabase Pro', 270, 400],
  ['Wetterdaten Open-Meteo', 360, 600],
  ['KI (Scans, Logbuch bearbeiten)', 250, 600],
  ['Expo Builds', 200, 200],
  ['Apple- und Google-Entwicklerkonto', 110, 90],
  ['Website und Domain', 100, 100],
  ['Treuhand und Buchhaltung', 1500, 2000],
  ['Anwalt', 0, 0],
];

export function defaultPlan(): Plan {
  return {
    version: 1,
    years: [
      { year: 2027, active: 800, payShare: 8, monthlyShare: 20 },
      { year: 2028, active: 2500, payShare: 8, monthlyShare: 20 },
    ],
    globals: { ...DEFAULT_GLOBALS },
    costs: DEFAULT_COSTS.map(([name, a, b]) => ({ name, amounts: { 2027: a, 2028: b } })),
  };
}

const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

// A saved plan back into shape. Anything missing or broken falls back to the
// default for that one value. null when there is nothing usable at all.
export function normalizePlan(raw: unknown): Plan | null {
  if (!isObj(raw) || !Array.isArray(raw.years)) return null;
  const years = raw.years.filter(isObj).map((y) => ({
    year: Math.round(num(y.year, NaN)), active: Math.max(0, num(y.active, 0)),
    payShare: Math.max(0, num(y.payShare, 0)), monthlyShare: Math.max(0, num(y.monthlyShare, 0)),
  })).filter((y) => Number.isFinite(y.year)).sort((a, b) => a.year - b.year);
  if (!years.length) return null;
  const g = isObj(raw.globals) ? raw.globals : {};
  const globals = Object.fromEntries((Object.keys(DEFAULT_GLOBALS) as (keyof Globals)[]).map((k) => [k, Math.max(0, num(g[k], DEFAULT_GLOBALS[k]))])) as Globals;
  const costs = (Array.isArray(raw.costs) ? raw.costs : []).filter(isObj).map((c) => {
    const amounts: Record<string, number> = {};
    const a = isObj(c.amounts) ? c.amounts : {};
    for (const y of years) amounts[y.year] = Math.max(0, num(a[y.year], 0));
    return { name: typeof c.name === 'string' ? c.name : '', amounts };
  });
  return { version: 1, years, globals, costs };
}

export type HistoryMonth = { month: string; registered: number; active: number };

// Inputs that come from the database (admin_finance_stats) and the clock.
export type Actuals = {
  now: string;                         // the current month, 'YYYY-MM'
  history: HistoryMonth[];             // real months, oldest first
  payingYearly: number; payingMonthly: number;   // store subscriptions today
  earlyTakenToday: number;             // early_bird_taken
};

export type MonthResult = {
  month: string; year: number; ist: boolean; inPlan: boolean;
  active: number; paying: number; monthly: number; yearly: number;
  gross: number; vat: number; net: number; store: number; payout: number;
  costs: number[]; revenueCat: number; costTotal: number; before: number;
};

export type YearResult = {
  year: number; paying: number; monthly: number; yearly: number; early: number; regular: number;
  gross: number; vat: number; net: number; store: number; payout: number;
  costs: number[]; revenueCat: number; costTotal: number; before: number; tax: number; after: number;
};

// 'YYYY-MM' <-> a running month number (year * 12 + month - 1).
export const monthIndex = (ym: string) => Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1;
export const monthKey = (i: number) => `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;

// The first and last month the chart and the table cover: from the first
// real month (or January of the first plan year, if earlier) to December of
// the last plan year.
export function monthRange(plan: Plan, a: Actuals): [number, number] {
  const first = plan.years[0]?.year ?? Number(a.now.slice(0, 4));
  const last = plan.years[plan.years.length - 1]?.year ?? first;
  const fromHistory = a.history.length ? monthIndex(a.history[0].month) : Infinity;
  return [Math.min(fromHistory, first * 12), last * 12 + 11];
}

export function calculate(plan: Plan, a: Actuals): { months: MonthResult[]; years: YearResult[] } {
  const g = plan.globals;
  const nowIdx = monthIndex(a.now);
  const real = new Map(a.history.map((h) => [monthIndex(h.month), Math.max(0, Number(h.active) || 0)]));
  const byYear = new Map(plan.years.map((y) => [y.year, y]));
  const [from, to] = monthRange(plan, a);

  // Anchors for the straight lines after today: the current month, then
  // December of every plan year that ends after it.
  const anchors: [number, number][] = [[nowIdx, real.get(nowIdx) ?? 0]];
  for (const y of plan.years) if (y.year * 12 + 11 > nowIdx) anchors.push([y.year * 12 + 11, y.active]);
  const activeAt = (i: number) => {
    if (i <= nowIdx) return real.get(i) ?? 0;
    for (let k = 1; k < anchors.length; k++) {
      const [t1, v1] = anchors[k - 1], [t2, v2] = anchors[k];
      if (i <= t2) return Math.round(v1 + ((v2 - v1) * (i - t1)) / (t2 - t1));
    }
    return anchors[anchors.length - 1][1];
  };

  // Payers per month first, prices need the year's early bird split.
  type Base = { i: number; year: number; inPlan: boolean; active: number; paying: number; monthly: number; yearly: number };
  const base: Base[] = [];
  for (let i = from; i <= to; i++) {
    const year = Math.floor(i / 12);
    const py = byYear.get(year);
    const active = activeAt(i);
    let paying = 0, monthly = 0;
    if (i === nowIdx) {
      monthly = Math.max(0, a.payingMonthly);
      paying = monthly + Math.max(0, a.payingYearly);
    } else if (i > nowIdx && py) {
      paying = Math.round(active * (py.payShare / 100));
      monthly = Math.min(paying, Math.round(paying * (py.monthlyShare / 100)));
    }
    base.push({ i, year, inPlan: !!py, active, paying, monthly, yearly: paying - monthly });
  }

  // Early birds per plan year, walked in order like the per-year model.
  const spots = Math.round(g.earlySpots);
  let prevEarly = 0;
  let everTaken = Math.min(spots, Math.max(0, a.earlyTakenToday));
  const split = new Map<number, { yearly: number; early: number; price: number }>();
  plan.years.forEach((y, idx) => {
    const ms = base.filter((b) => b.year === y.year);
    const yearly = ms.length ? Math.round(ms.reduce((s, b) => s + b.yearly, 0) / ms.length) : 0;
    let early: number;
    if (idx === 0) {
      early = Math.min(spots - everTaken, yearly);
      everTaken += Math.max(0, early);
    } else {
      const renewing = Math.min(yearly, Math.round(prevEarly * (g.earlyRenew / 100)));
      const fresh = Math.min(spots - everTaken, yearly - renewing);
      early = renewing + fresh;
      everTaken += Math.max(0, fresh);
    }
    early = Math.max(0, early);
    prevEarly = early;
    const price = yearly > 0 ? (early * g.priceEarly + (yearly - early) * g.priceYearly) / yearly : g.priceYearly;
    split.set(y.year, { yearly, early, price });
  });

  const months: MonthResult[] = base.map((b) => {
    const price = split.get(b.year)?.price ?? g.priceYearly;
    const gross = b.monthly * g.priceMonthly + (b.yearly * price) / 12;
    const net = gross / (1 + g.vat / 100);
    const store = net * (g.storeFee / 100);
    const payout = net - store;
    const costs = plan.costs.map((c) => (b.inPlan ? (c.amounts[b.year] ?? 0) / 12 : 0));
    const revenueCat = gross > g.rcThreshold / 12 ? gross * (g.rcPct / 100) : 0;
    const costTotal = costs.reduce((x, y) => x + y, 0);
    return {
      month: monthKey(b.i), year: b.year, ist: b.i <= nowIdx, inPlan: b.inPlan,
      active: b.active, paying: b.paying, monthly: b.monthly, yearly: b.yearly,
      gross, vat: gross - net, net, store, payout, costs, revenueCat, costTotal,
      before: payout - costTotal - revenueCat,
    };
  });

  const years: YearResult[] = plan.years.map((y) => {
    const ms = months.filter((m) => m.year === y.year);
    const sum = (f: (m: MonthResult) => number) => ms.reduce((s, m) => s + f(m), 0);
    const avg = (f: (m: MonthResult) => number) => (ms.length ? Math.round(sum(f) / ms.length) : 0);
    const sp = split.get(y.year) ?? { yearly: 0, early: 0, price: g.priceYearly };
    const before = sum((m) => m.before);
    const tax = before > 0 ? before * (g.profitTax / 100) : 0;
    const monthly = avg((m) => m.monthly);
    return {
      year: y.year, paying: monthly + sp.yearly, monthly, yearly: sp.yearly, early: sp.early, regular: sp.yearly - sp.early,
      gross: sum((m) => m.gross), vat: sum((m) => m.vat), net: sum((m) => m.net), store: sum((m) => m.store), payout: sum((m) => m.payout),
      costs: plan.costs.map((_, k) => sum((m) => m.costs[k] ?? 0)), revenueCat: sum((m) => m.revenueCat),
      costTotal: sum((m) => m.costTotal), before, tax, after: before - tax,
    };
  });
  return { months, years };
}

// Break-even: the first month of a plan year in which more comes in than goes
// off. Months outside the plan have no cost lines and never count.
export const breakEvenIndex = (months: MonthResult[]) => months.findIndex((m) => m.inPlan && m.before > 0);

// A new year after the last: its values copied, cost amounts too.
export function addYear(plan: Plan): Plan {
  const last = plan.years[plan.years.length - 1];
  const next = last ? last.year + 1 : new Date().getFullYear() + 1;
  return {
    ...plan,
    years: [...plan.years, { ...(last ?? { active: 0, payShare: 0, monthlyShare: 0 }), year: next }],
    costs: plan.costs.map((c) => ({ ...c, amounts: { ...c.amounts, [next]: last ? c.amounts[last.year] ?? 0 : 0 } })),
  };
}

// A year before the first: the first year's values and cost amounts copied.
export function addEarlierYear(plan: Plan): Plan {
  const first = plan.years[0];
  const prev = first ? first.year - 1 : new Date().getFullYear();
  return {
    ...plan,
    years: [{ ...(first ?? { active: 0, payShare: 0, monthlyShare: 0 }), year: prev }, ...plan.years],
    costs: plan.costs.map((c) => ({ ...c, amounts: { ...c.amounts, [prev]: first ? c.amounts[first.year] ?? 0 : 0 } })),
  };
}

// What is lost before the break-even: the sum of (costs - revenue) over the
// plan months before it that end in the minus. Without a break-even, every
// plan month in the minus. Months outside the plan have no cost lines and
// are left out (the page warns when the first real year is missing).
export function lossBeforeBreakEven(months: MonthResult[]): number {
  const be = breakEvenIndex(months);
  const upTo = be < 0 ? months.length : be;
  let loss = 0;
  for (let i = 0; i < upTo; i++) if (months[i].inPlan && months[i].before < 0) loss -= months[i].before;
  return loss;
}

// The cost lines of one plan year added up (without store fees and taxes).
export const costLinesOfYear = (plan: Plan, year: number) => plan.costs.reduce((s, c) => s + (c.amounts[year] ?? 0), 0);

// How many values differ between two plans, for "2 Änderungen". A year or a
// cost line added or removed is one change, every other differing value one.
// Cost lines have no id: matched by name first, the rest by position.
export function countChanges(from: Plan, to: Plan): number {
  let n = 0;
  const fy = new Map(from.years.map((y) => [y.year, y]));
  const ty = new Map(to.years.map((y) => [y.year, y]));
  const common: number[] = [];
  for (const [year, a] of fy) {
    const b = ty.get(year);
    if (!b) { n++; continue; }
    common.push(year);
    for (const k of ['active', 'payShare', 'monthlyShare'] as const) if (a[k] !== b[k]) n++;
  }
  for (const year of ty.keys()) if (!fy.has(year)) n++;
  for (const k of Object.keys(from.globals) as (keyof Globals)[]) if (from.globals[k] !== to.globals[k]) n++;
  const left = from.costs.map((c, i) => ({ c, i }));
  const right = to.costs.map((c, i) => ({ c, i }));
  const pairs: [CostLine, CostLine][] = [];
  for (const r of [...right]) {
    const k = left.findIndex((l) => l.c.name === r.c.name);
    if (k >= 0) { pairs.push([left[k].c, r.c]); left.splice(k, 1); right.splice(right.indexOf(r), 1); }
  }
  while (left.length && right.length) pairs.push([left.shift()!.c, right.shift()!.c]);
  n += left.length + right.length;
  for (const [a, b] of pairs) {
    if (a.name !== b.name) n++;
    for (const year of common) if ((a.amounts[year] ?? 0) !== (b.amounts[year] ?? 0)) n++;
  }
  return n;
}
