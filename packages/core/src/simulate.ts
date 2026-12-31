import type { ScenarioField, ScenarioInputs } from './schema.ts';

/** Transparent monthly subscription model. See docs/scoring.md#scenario-model. */
export interface MonthRow {
  month: number;
  customers: number;
  newCustomers: number;
  churned: number;
  revenue: number;
  costs: number;
  net: number;
  cumulative: number;
  cash: number | null;
}
export interface ScenarioResult {
  ok: true;
  rows: MonthRow[];
  totalRevenue: number;
  totalNet: number;
  endingCustomers: number;
  endingMrr: number;
  /** First month whose net is >= 0. */
  profitableMonth: number | null;
  /** First month in which cumulative net (including one-time cost) is >= 0. */
  paybackMonth: number | null;
  /** First month cash drops below zero; null if it never does or cash is unknown. */
  cashOutMonth: number | null;
  /** Inputs the user left blank, treated as zero and disclosed. */
  treatedAsZero: ScenarioField[];
}
export interface ScenarioIncomplete {
  ok: false;
  missing: ScenarioField[];
}

export const FIELD_LABELS: Record<ScenarioField, string> = {
  startingCustomers: 'Starting customers',
  pricePerMonth: 'Price per month',
  leadsPerMonth: 'Leads per month',
  conversionRate: 'Lead conversion rate',
  monthlyChurn: 'Monthly churn',
  leadGrowthPerMonth: 'Lead growth per month',
  acquisitionCost: 'Cost to acquire a customer',
  grossMargin: 'Gross margin',
  payrollPerMonth: 'Payroll per month',
  opexPerMonth: 'Operating expenses per month',
  infrastructurePerMonth: 'Infrastructure per month',
  oneTimeCost: 'One-time cost',
  startingCash: 'Starting cash',
};

const REQUIRED: ScenarioField[] = ['startingCustomers', 'pricePerMonth', 'monthlyChurn'];
const OPTIONAL_ZERO: ScenarioField[] = [
  'leadsPerMonth',
  'conversionRate',
  'leadGrowthPerMonth',
  'acquisitionCost',
  'payrollPerMonth',
  'opexPerMonth',
  'infrastructurePerMonth',
  'oneTimeCost',
];

export function simulate(input: ScenarioInputs): ScenarioResult | ScenarioIncomplete {
  const missing = REQUIRED.filter((f) => input[f] === null);
  if (missing.length) return { ok: false, missing };
  const v = (f: ScenarioField) => input[f] ?? 0;
  const margin = input.grossMargin ?? 1;
  const fixed = v('payrollPerMonth') + v('opexPerMonth') + v('infrastructurePerMonth');
  const rows: MonthRow[] = [];
  let customers = v('startingCustomers');
  let cumulative = -v('oneTimeCost');
  let cash = input.startingCash === null ? null : input.startingCash - v('oneTimeCost');
  for (let month = 1; month <= input.months; month++) {
    const leads = v('leadsPerMonth') * (1 + v('leadGrowthPerMonth')) ** (month - 1);
    const churned = customers * v('monthlyChurn');
    const newCustomers = leads * v('conversionRate');
    customers = customers - churned + newCustomers;
    const revenue = customers * v('pricePerMonth');
    const costs = revenue * (1 - margin) + fixed + newCustomers * v('acquisitionCost');
    const net = revenue - costs;
    cumulative += net;
    if (cash !== null) cash += net;
    rows.push({ month, customers, newCustomers, churned, revenue, costs, net, cumulative, cash });
  }
  const last = rows[rows.length - 1] as MonthRow;
  return {
    ok: true,
    rows,
    totalRevenue: rows.reduce((a, r) => a + r.revenue, 0),
    totalNet: cumulative,
    endingCustomers: last.customers,
    endingMrr: last.revenue,
    profitableMonth: rows.find((r) => r.net >= 0)?.month ?? null,
    paybackMonth: rows.find((r) => r.cumulative >= 0)?.month ?? null,
    cashOutMonth: rows.find((r) => r.cash !== null && r.cash < 0)?.month ?? null,
    treatedAsZero: OPTIONAL_ZERO.filter((f) => input[f] === null),
  };
}

export interface TornadoBar {
  field: ScenarioField;
  low: number;
  high: number;
  swing: number;
}

/** One-at-a-time sensitivity of total net to each supplied input. */
export function tornado(input: ScenarioInputs, spread = 0.2): TornadoBar[] {
  const base = simulate(input);
  if (!base.ok) return [];
  const clamp = (f: ScenarioField, x: number) =>
    f === 'conversionRate' || f === 'monthlyChurn' || f === 'grossMargin' ? Math.min(1, x) : x;
  return (Object.keys(FIELD_LABELS) as ScenarioField[])
    .filter((f) => f !== 'startingCash' && input[f] !== null && input[f] !== 0)
    .map((field) => {
      const at = (k: number) => {
        const r = simulate({ ...input, [field]: clamp(field, (input[field] as number) * k) });
        return r.ok ? r.totalNet : base.totalNet;
      };
      const low = at(1 - spread);
      const high = at(1 + spread);
      return { field, low, high, swing: Math.abs(high - low) };
    })
    .sort((a, b) => b.swing - a.swing);
}

/** Value of `field` at which total net equals `target`, by bisection; null if not bracketed. */
export function breakEven(
  input: ScenarioInputs,
  field: ScenarioField,
  lo: number,
  hi: number,
  target = 0,
): number | null {
  const f = (x: number) => {
    const r = simulate({ ...input, [field]: x });
    return r.ok ? r.totalNet - target : NaN;
  };
  let a = lo;
  let b = hi;
  let fa = f(a);
  const fb = f(b);
  if (Number.isNaN(fa) || Number.isNaN(fb) || fa * fb > 0) return null;
  for (let i = 0; i < 80; i++) {
    const m = (a + b) / 2;
    const fm = f(m);
    if (fa * fm <= 0) b = m;
    else {
      a = m;
      fa = fm;
    }
  }
  return (a + b) / 2;
}

/**
 * Largest customer loss a price rise can absorb before monthly gross profit falls.
 * loss = 1 - (oldPrice - unitCost) / (newPrice - unitCost)
 */
export function priceRiseTolerance(
  oldPrice: number,
  newPrice: number,
  unitCost = 0,
): number | null {
  if (newPrice <= unitCost || oldPrice < unitCost || newPrice <= oldPrice) return null;
  return 1 - (oldPrice - unitCost) / (newPrice - unitCost);
}
