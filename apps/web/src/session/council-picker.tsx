import {
  DOMAINS,
  normalizeWeights,
  type AdvisorProfile,
  type Criterion,
  type EstimateResponse,
  type SessionConfig,
  type SessionState,
} from '@hustings/core';
import { useDeferredValue, useEffect, useState } from 'react';
import { Portrait } from '../art/portrait.tsx';
import { api, paths, useApi } from '../lib/api.ts';
import { pct, usd } from '../lib/format.ts';
import { Button, NumberField, Tag, TextField } from '../ui/index.tsx';

export function EstimateLine({
  of,
}: {
  of: Pick<SessionConfig, 'depth' | 'seats' | 'stages' | 'budget'> & { hasIntake: boolean };
}) {
  const key = JSON.stringify(of);
  const [r, setR] = useState<{ key: string; e: EstimateResponse | null } | null>(null);
  useEffect(() => {
    let live = true;
    api.estimate(JSON.parse(key)).then(
      (e) => live && setR({ key, e }),
      () => live && setR({ key, e: null }),
    );
    return () => {
      live = false;
    };
  }, [key]);
  if (!r) return <p className="muted sm">Estimating...</p>;
  if (!r.e) return <p className="muted sm">No estimate available.</p>;
  const { min, max, breakdown, costUsd, costNote } = r.e;
  return (
    <div className="estimate" aria-live="polite">
      <p>
        <b className="num">{min === max ? min : `${min} to ${max}`}</b> model requests
        {costUsd && (
          <>
            , about{' '}
            <b className="num">
              {usd(costUsd.min)}
              {costUsd.max !== costUsd.min && ` to ${usd(costUsd.max)}`}
            </b>
          </>
        )}
      </p>
      <p className="muted sm">{costNote}</p>
      <details>
        <summary>By stage</summary>
        <ul className="sm">
          {breakdown.map((b) => (
            <li key={b.stage} className="row apart">
              <span>{b.stage}</span>
              <span className="num">{b.min === b.max ? b.min : `${b.min} to ${b.max}`}</span>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}

export function AdvisorSearch({
  exclude,
  onPick,
  label = 'Add an advisor',
}: {
  exclude: readonly string[];
  onPick: (a: AdvisorProfile) => void;
  label?: string;
}) {
  const all = useApi<AdvisorProfile[]>(paths.advisors);
  const [q, setQ] = useState('');
  const needle = useDeferredValue(q.trim().toLowerCase());
  const found = (all.data ?? [])
    .filter((a) => a.enabled && a.id !== 'independent-chairman' && !exclude.includes(a.id))
    .filter(
      (a) =>
        !needle ||
        [a.name, a.title, a.inspiredBy, ...a.domains.map((d) => DOMAINS[d])]
          .join(' ')
          .toLowerCase()
          .includes(needle),
    )
    .slice(0, needle ? 8 : 4);
  return (
    <div className="stack s">
      <TextField
        label={label}
        hint="Search by name, title or field"
        value={q}
        onChange={setQ}
        type="search"
      />
      <ul className="rows">
        {found.map((a) => (
          <li key={a.id} className="pickrow">
            <Portrait advisor={a} size={36} />
            <div>
              <b>{a.name}</b>
              <span className="muted sm">{a.title}</span>
            </div>
            <Button
              small
              onClick={() => {
                onPick(a);
                setQ('');
              }}
              aria-label={`Add ${a.name}`}
            >
              Add
            </Button>
          </li>
        ))}
        {all.data && !found.length && (
          <li className="muted" style={{ padding: '12px 0' }}>
            No advisor matches.
          </li>
        )}
      </ul>
    </div>
  );
}

export function CriteriaEditor({
  value,
  onChange,
}: {
  value: Criterion[];
  onChange: (c: Criterion[]) => void;
}) {
  const total = value.reduce((a, c) => a + c.weight, 0);
  const shares = total > 0 ? normalizeWeights(value) : {};
  return (
    <ul className="stack s">
      {value.map((c, i) => (
        <li key={c.id} className="critrow">
          <div>
            <b>{c.label}</b> {c.direction === 'cost' && <Tag>lower is better</Tag>}
            <p className="muted sm">{c.description}</p>
          </div>
          <NumberField
            label={
              <>
                <span className="sr">{c.label} </span>Weight
              </>
            }
            min={0}
            max={100}
            value={c.weight}
            onChange={(v) =>
              onChange(
                value.map((x, j) =>
                  j === i ? { ...x, weight: Math.min(100, Math.max(0, v ?? 0)) } : x,
                ),
              )
            }
          />
          <span className="num muted" aria-label="Share of the score">
            {pct(shares[c.id] ?? 0)}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Who sits, and why. No dragging: remove, add, reorder with buttons. */
export function CouncilPicker({
  s,
  busy,
  onConfirm,
}: {
  s: SessionState;
  busy: boolean;
  onConfirm: (ids: string[], criteria?: Criterion[]) => void;
}) {
  const council = s.council;
  const library = useApi<AdvisorProfile[]>(paths.advisors);
  const [ids, setIds] = useState(() => council?.seats.map((x) => x.advisorId) ?? []);
  const [criteria, setCriteria] = useState<Criterion[]>(() => council?.criteria ?? []);
  if (!council) return null;
  const profile = (id: string) => s.profiles[id] ?? library.data?.find((a) => a.id === id);
  const reason = (id: string) => council.seats.find((x) => x.advisorId === id);
  const total = criteria.reduce((a, c) => a + c.weight, 0);
  const edited = JSON.stringify(criteria) !== JSON.stringify(council.criteria);
  const dissent = ids.some((id) => ['dissent', 'skeptic'].includes(profile(id)?.stance ?? ''));
  return (
    <div className="split">
      <div className="stack l">
        <section>
          <div className="section-head">
            <h2>{council.name}</h2>
            <span className="muted sm">{council.why}</span>
          </div>
          <ol className="rows">
            {ids.map((id) => {
              const a = profile(id);
              const seat = reason(id);
              return (
                <li key={id} className="pickrow tall">
                  {a && <Portrait advisor={a} size={56} />}
                  <div>
                    <b className="serif lg">{a?.name ?? id}</b>
                    <span className="muted sm">{seat?.role ?? a?.title}</span>
                    <p>{seat?.reason ?? 'You picked this advisor.'}</p>
                  </div>
                  <Button
                    small
                    look="quiet"
                    disabled={ids.length <= 2}
                    aria-label={`Remove ${a?.name ?? id}`}
                    onClick={() => setIds(ids.filter((x) => x !== id))}
                  >
                    Remove
                  </Button>
                </li>
              );
            })}
          </ol>
          {!dissent && (
            <p className="note warn">
              Nobody here is responsible for arguing the other side. Consider adding a skeptic or
              the contrarian.
            </p>
          )}
        </section>
        {ids.length < 9 ? (
          <AdvisorSearch exclude={ids} onPick={(a) => setIds([...ids, a.id])} />
        ) : (
          <p className="muted">Nine is the most a council can hold.</p>
        )}
        <details className="more">
          <summary>How options will be scored</summary>
          <div style={{ paddingTop: 16 }}>
            <CriteriaEditor value={criteria} onChange={setCriteria} />
            {total <= 0 && <p className="err">At least one weight must be above zero.</p>}
          </div>
        </details>
      </div>
      <aside className="stack">
        <h3>What this will take</h3>
        <EstimateLine
          of={{
            depth: s.config.depth,
            seats: ids.length,
            stages: s.config.stages,
            budget: s.config.budget,
            hasIntake: true,
          }}
        />
        <p className="muted sm">
          Each advisor answers alone first. Nobody sees another answer until all are in.
        </p>
        <Button
          look="primary"
          busy={busy}
          disabled={total <= 0}
          onClick={() => onConfirm(ids, edited ? criteria : undefined)}
        >
          Seat this council
        </Button>
      </aside>
    </div>
  );
}
