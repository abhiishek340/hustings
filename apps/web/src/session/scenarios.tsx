import {
  breakEven,
  FIELD_LABELS,
  optionLabel,
  priceRiseTolerance,
  simulate,
  tornado,
  type Scenario,
  type ScenarioField,
  type ScenarioInputs,
  type ScenarioResult,
} from '@hustings/core';
import { useMemo, useState } from 'react';
import { Figure, LineChart, Swatch, Tornado } from '../charts/index.tsx';
import { compact, money, pct, stop } from '../lib/format.ts';
import {
  Button,
  Confirm,
  Empty,
  NumberField,
  Section,
  SelectField,
  Table,
  Tabs,
  TextField,
  useDraft,
  useRun,
  useToast,
} from '../ui/index.tsx';
import { useView } from './view.ts';

const FIELDS = Object.keys(FIELD_LABELS) as ScenarioField[];
const RATE = new Set<ScenarioField>([
  'conversionRate',
  'monthlyChurn',
  'leadGrowthPerMonth',
  'grossMargin',
]);
const BLANK: ScenarioInputs = {
  ...(Object.fromEntries(FIELDS.map((f) => [f, null])) as Record<ScenarioField, null>),
  months: 12,
};
const CASES = [
  ['base', 'Base case'],
  ['optimistic', 'Optimistic'],
  ['pessimistic', 'Pessimistic'],
  ['custom', 'Custom'],
] as const;
const ok = (r: ReturnType<typeof simulate>): r is ScenarioResult => r.ok;
const month = (m: number | null, none: string) => (m === null ? none : `Month ${m}`);

function Editor({ initial, onDone }: { initial: Scenario; onDone: () => void }) {
  const { s, feed } = useView();
  const [d, patch] = useDraft<Scenario>(initial);
  const [busy, run] = useRun();
  const toast = useToast();
  const r = simulate(d.inputs);
  const set = (f: ScenarioField, v: number | null) => patch({ inputs: { ...d.inputs, [f]: v } });
  return (
    <form
      className="stack scen-edit"
      onSubmit={(e) => {
        e.preventDefault();
        void run(async () => {
          await feed.act({ type: 'save-scenario', scenario: d });
          toast(`Saved "${d.name}".`);
          onDone();
        });
      }}
    >
      <div className="grid2">
        <TextField
          label="Name"
          value={d.name}
          onChange={(v) => patch({ name: v })}
          maxLength={80}
        />
        <SelectField
          label="Case"
          value={d.case}
          onChange={(v) => patch({ case: v })}
          options={CASES}
        />
        <SelectField
          label="Option"
          value={d.optionId ?? ''}
          onChange={(v) => patch({ optionId: v || null })}
          options={[
            ['', 'Not tied to an option'],
            ...(s.intake?.options ?? []).map((o) => [o.id, o.label] as const),
          ]}
        />
        <NumberField
          label="Months to look ahead"
          min={1}
          max={60}
          step={1}
          value={d.inputs.months}
          onChange={(v) =>
            patch({
              inputs: { ...d.inputs, months: Math.min(60, Math.max(1, Math.round(v ?? 12))) },
            })
          }
        />
      </div>
      <p className="muted sm">
        Leave a number blank if you do not know it. Blanks count as zero and are listed with the
        result.
      </p>
      <div className="grid3">
        {FIELDS.map((f) => (
          <NumberField
            key={f}
            label={`${FIELD_LABELS[f]}${RATE.has(f) ? ' (%)' : ''}`}
            scale={RATE.has(f) ? 100 : 1}
            value={d.inputs[f]}
            onChange={(v) => set(f, v)}
          />
        ))}
      </div>
      <TextField area label="Note" value={d.note} onChange={(v) => patch({ note: v })} />
      <div className="row">
        <Button type="submit" look="primary" busy={busy} disabled={!d.name.trim() || !r.ok}>
          Save scenario
        </Button>
        <Button onClick={onDone}>Cancel</Button>
        {r.ok ? (
          <span className="muted num">
            Ends at {compact(r.endingMrr)} a month, {compact(r.totalNet)} net
          </span>
        ) : (
          <span className="muted">
            Needs {r.missing.map((f) => FIELD_LABELS[f].toLowerCase()).join(', ')}
          </span>
        )}
      </div>
    </form>
  );
}

function BreakEven({ sc }: { sc: Scenario }) {
  const fields: ScenarioField[] = [
    'pricePerMonth',
    'monthlyChurn',
    'conversionRate',
    'leadsPerMonth',
    'acquisitionCost',
    'payrollPerMonth',
  ];
  const rows = fields
    .filter((f) => sc.inputs[f] !== null)
    .map((f) => {
      const cur = sc.inputs[f] as number;
      const x = breakEven(sc.inputs, f, 0, RATE.has(f) ? 1 : Math.max(cur * 20, 100));
      const show = (v: number) =>
        RATE.has(f)
          ? `${(v * 100).toFixed(1)}%`
          : v.toLocaleString(undefined, { maximumFractionDigits: v < 100 ? 1 : 0 });
      return [FIELD_LABELS[f], show(cur), x === null ? 'No value reaches it' : show(x)];
    });
  return (
    <Table
      caption={`Value of one input at which "${sc.name}" breaks even over ${sc.inputs.months} months, everything else unchanged`}
      numeric={[1, 2]}
      head={['Input', 'Now', 'Breaks even at']}
      rows={rows}
    />
  );
}

function PriceRise() {
  const [a, setA] = useState<number | null>(null);
  const [b, setB] = useState<number | null>(null);
  const [c, setC] = useState<number | null>(null);
  const t = a !== null && b !== null ? priceRiseTolerance(a, b, c ?? 0) : null;
  return (
    <Section title="How many customers could a price rise cost you?">
      <div className="grid3">
        <NumberField label="Price today" min={0} value={a} onChange={setA} />
        <NumberField label="New price" min={0} value={b} onChange={setB} />
        <NumberField label="Cost to serve each" min={0} value={c} onChange={setC} />
      </div>
      <p role="status">
        {t === null ? (
          <span className="muted">
            {a !== null && b !== null
              ? 'The new price has to be above both the old price and the cost to serve.'
              : 'Enter both prices.'}
          </span>
        ) : (
          <>
            You could lose up to <b>{pct(t)}</b> of customers before monthly gross profit falls.
          </>
        )}
      </p>
    </Section>
  );
}

export default function Scenarios() {
  const { s, cursor, feed } = useView();
  const editable = cursor === null;
  const [picked, setPicked] = useState<string | null>(null);
  const [editing, setEditing] = useState<Scenario | null>(null);
  const [removing, setRemoving] = useState<Scenario | null>(null);
  const [series, setSeries] = useState<'cash' | 'revenue' | 'cumulative'>('cash');
  const runs = useMemo(
    () =>
      s.scenarios.map((sc, i) => ({
        sc,
        r: simulate(sc.inputs),
        color: `var(--cat-${(i % 6) + 1})`,
      })),
    [s.scenarios],
  );
  const good = runs.filter((x): x is typeof x & { r: ScenarioResult } => ok(x.r));
  const cur = good.find((x) => x.sc.id === picked) ?? good[0];
  const hasCash = good.some((x) => x.r.rows.some((r) => r.cash !== null));
  const show = series === 'cash' && !hasCash ? 'cumulative' : series;
  const fresh = (from?: Scenario): Scenario => ({
    id: `sc-${Date.now().toString(36)}`,
    name: from ? `${from.name} (copy)`.slice(0, 80) : '',
    case: from ? 'custom' : 'base',
    optionId: from?.optionId ?? s.verdict?.optionId ?? null,
    inputs: from ? { ...from.inputs } : BLANK,
    note: '',
  });
  if (editing)
    return (
      <div className="page narrow">
        <h2 style={{ marginBottom: 24 }}>
          {s.scenarios.some((x) => x.id === editing.id) ? 'Edit scenario' : 'New scenario'}
        </h2>
        <Editor initial={editing} onDone={() => setEditing(null)} />
      </div>
    );
  if (!runs.length)
    return (
      <div className="page stack l">
        <Empty
          title="No scenarios yet"
          action={
            editable && (
              <Button look="primary" onClick={() => setEditing(fresh())}>
                Add a scenario
              </Button>
            )
          }
        >
          A scenario is a month-by-month subscription model: customers, price, churn and costs. It
          is plain arithmetic on numbers you enter. No advisor writes them.
        </Empty>
        <PriceRise />
      </div>
    );
  const bars = cur ? tornado(cur.sc.inputs).slice(0, 8) : [];
  return (
    <div className="page stack l">
      <Section
        title="Compared"
        aside={
          editable && (
            <Button small onClick={() => setEditing(fresh())}>
              Add a scenario
            </Button>
          )
        }
      >
        <Figure
          title={
            show === 'cash'
              ? 'Cash in the bank'
              : show === 'revenue'
                ? 'Monthly revenue'
                : 'Running total, profit or loss'
          }
          table={
            <Table
              caption="End of period"
              numeric={[2, 3, 4]}
              head={[
                'Scenario',
                'Option',
                'Customers',
                'Monthly revenue',
                'Net total',
                'First profitable',
                'Pays back',
                'Cash runs out',
              ]}
              rows={good.map(({ sc, r }) => [
                sc.name,
                sc.optionId ? optionLabel(s, sc.optionId) : '-',
                Math.round(r.endingCustomers).toLocaleString(),
                money(r.endingMrr),
                money(r.totalNet),
                month(r.profitableMonth, 'Never in this period'),
                month(r.paybackMonth, 'Not in this period'),
                month(
                  r.cashOutMonth,
                  sc.inputs.startingCash === null ? 'Cash not given' : 'Not in this period',
                ),
              ])}
            />
          }
        >
          <Tabs
            label="Measure"
            value={show}
            onChange={setSeries}
            tabs={[
              ...(hasCash ? [['cash', 'Cash'] as const] : []),
              ['revenue', 'Revenue'] as const,
              ['cumulative', 'Running total'] as const,
            ]}
          />
          <LineChart
            format={compact}
            xLabel={(i) => `Month ${i + 1}`}
            lines={good.map(({ sc, r, color }) => ({
              id: sc.id,
              label: sc.name,
              color,
              values: r.rows.map((x) =>
                show === 'cash' ? x.cash : show === 'revenue' ? x.revenue : x.cumulative,
              ),
            }))}
          />
        </Figure>
        <ul className="rows">
          {runs.map(({ sc, r, color }) => (
            <li key={sc.id} className="scenrow">
              <Swatch color={color}>
                <b>{sc.name}</b>
              </Swatch>
              <span className="muted sm">
                {sc.optionId && `${stop(optionLabel(s, sc.optionId))} `}
                {ok(r) ? (
                  <>
                    {r.cashOutMonth !== null ? (
                      <strong className="bad-text">
                        Cash runs out in month {r.cashOutMonth}.{' '}
                      </strong>
                    ) : (
                      ''
                    )}
                    Net {money(r.totalNet)} over {sc.inputs.months} months.
                    {r.treatedAsZero.length > 0 &&
                      ` Counted as zero: ${r.treatedAsZero.map((f) => FIELD_LABELS[f].toLowerCase()).join(', ')}.`}
                  </>
                ) : (
                  `Needs ${r.missing.map((f) => FIELD_LABELS[f].toLowerCase()).join(', ')}.`
                )}{' '}
                {sc.note}
              </span>
              {editable && (
                <span className="row tight">
                  <Button small look="quiet" onClick={() => setEditing(sc)}>
                    Edit<span className="sr"> {sc.name}</span>
                  </Button>
                  <Button small look="quiet" onClick={() => setEditing(fresh(sc))}>
                    Copy<span className="sr"> {sc.name}</span>
                  </Button>
                  <Button small look="quiet" onClick={() => setRemoving(sc)}>
                    Remove<span className="sr"> {sc.name}</span>
                  </Button>
                </span>
              )}
            </li>
          ))}
        </ul>
      </Section>
      {cur && (
        <Section
          title="What moves the result"
          aside={
            good.length > 1 && (
              <SelectField
                label={<span className="sr">Scenario</span>}
                value={cur.sc.id}
                onChange={setPicked}
                options={good.map((x) => [x.sc.id, x.sc.name] as const)}
              />
            )
          }
        >
          <Figure
            title={`Net total of "${cur.sc.name}" when one input moves 20%`}
            caption={`Line: the scenario as entered, ${money(cur.r.totalNet)}. Longest bar matters most.`}
            legend={
              <div className="legend">
                <Swatch color="var(--cat-6)">20% less</Swatch>
                <Swatch color="var(--cat-1)">20% more</Swatch>
              </div>
            }
            table={
              <Table
                numeric={[1, 2, 3]}
                head={['Input', '20% less', '20% more', 'Swing']}
                rows={bars.map((b) => [
                  FIELD_LABELS[b.field],
                  money(b.low),
                  money(b.high),
                  money(b.swing),
                ])}
              />
            }
          >
            <Tornado
              base={cur.r.totalNet}
              format={compact}
              bars={bars.map((b) => ({
                id: b.field,
                label: FIELD_LABELS[b.field],
                low: b.low,
                high: b.high,
              }))}
            />
          </Figure>
          <BreakEven sc={cur.sc} />
        </Section>
      )}
      <PriceRise />
      {removing && (
        <Confirm
          title={`Remove "${removing.name}"?`}
          body="It disappears from the comparison and from exports."
          action="Remove scenario"
          onClose={() => setRemoving(null)}
          onConfirm={() => feed.act({ type: 'remove-scenario', scenarioId: removing.id })}
        />
      )}
    </div>
  );
}
