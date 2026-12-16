// Finance planner (/admin/finance): the plan the admins edit, its defaults,
// and the calculation per year. No DOM here. The plan is saved whole as
// jsonb in admin_finance_plan (ARC migration 0226), so anything read back is
// checked by normalizePlan() before use.
//
// Model (agreed with Maik 2026-12-16):
//   paying          = active users x share paying
//   monthly payers  = paying x share monthly, each pays 12 x monthly price
//   yearly payers   = the rest. Early bird spots go to the first yearly
//                     payers: in the first plan year min(spots left today,
//                     yearly). Every later year the early birds of the year
//                     before renew at "renew %", and spots never taken go to
//                     new yearly payers. Everyone else pays the regular price.
//   VAT             net = gross / (1 + VAT)
//   Apple / Google  their % of net
//   RevenueCat      its % of gross, only once gross passes the threshold
//   profit tax      only on a positive result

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
  ['KI (Scans, Edit logbook)', 250, 600],
  ['Expo Builds', 200, 200],
  ['Apple / Google Entwicklerkonto', 110, 90],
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

export type YearResult = {
  year: number; paying: number; monthly: number; yearly: number; early: number; regular: number;
  gross: number; vat: number; net: number; store: number; payout: number;
  costs: number[]; revenueCat: number; costTotal: number; before: number; tax: number; after: number;
};

// earlyTakenToday: spots already taken (admin_finance_stats.early_bird_taken).
export function calculate(plan: Plan, earlyTakenToday: number): YearResult[] {
  const g = plan.globals;
  const spots = Math.round(g.earlySpots);
  let prevEarly = 0;
  let everTaken = Math.min(spots, Math.max(0, earlyTakenToday));
  return plan.years.map((y, idx) => {
    const paying = Math.round(y.active * (y.payShare / 100));
    const monthly = Math.min(paying, Math.round(paying * (y.monthlyShare / 100)));
    const yearly = paying - monthly;
    let early: number;
    if (idx === 0) {
      early = Math.min(spots - everTaken, yearly);
      everTaken += early;
    } else {
      const renewing = Math.min(yearly, Math.round(prevEarly * (g.earlyRenew / 100)));
      const fresh = Math.min(spots - everTaken, yearly - renewing);
      early = renewing + fresh;
      everTaken += fresh;
    }
    early = Math.max(0, early);
    prevEarly = early;
    const regular = yearly - early;
    const gross = monthly * 12 * g.priceMonthly + early * g.priceEarly + regular * g.priceYearly;
    const net = gross / (1 + g.vat / 100);
    const vat = gross - net;
    const store = net * (g.storeFee / 100);
    const payout = net - store;
    const costs = plan.costs.map((c) => c.amounts[y.year] ?? 0);
    const revenueCat = gross > g.rcThreshold ? gross * (g.rcPct / 100) : 0;
    const costTotal = costs.reduce((a, b) => a + b, 0);
    const before = payout - costTotal - revenueCat;
    const tax = before > 0 ? before * (g.profitTax / 100) : 0;
    return { year: y.year, paying, monthly, yearly, early, regular, gross, vat, net, store, payout, costs, revenueCat, costTotal, before, tax, after: before - tax };
  });
}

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
