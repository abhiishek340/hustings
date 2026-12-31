import {
  CouncilTemplate,
  DEFAULT_CRITERIA,
  DOMAINS,
  normalizeWeights,
  type AdvisorProfile,
} from '@hustings/core';
import { useState } from 'react';
import { Link } from 'react-router';
import { Portrait } from '../art/portrait.tsx';
import { api, invalidate, paths, useApi } from '../lib/api.ts';
import { pct, plural, slugify } from '../lib/format.ts';
import { useTitle } from '../lib/hooks.ts';
import { AdvisorSearch, CriteriaEditor } from '../session/council-picker.tsx';
import {
  Bullets,
  Button,
  Confirm,
  Load,
  PageHead,
  Table,
  TextField,
  useRun,
  useToast,
} from '../ui/index.tsx';
import '../styles/screens.css';
import '../styles/session.css';

function Editor({ onClose }: { onClose: () => void }) {
  const all = useApi<AdvisorProfile[]>(paths.advisors);
  const existing = useApi<CouncilTemplate[]>(paths.councils);
  const [name, setName] = useState('');
  const [purpose, setPurpose] = useState('');
  const [ids, setIds] = useState<string[]>([]);
  const [criteria, setCriteria] = useState(DEFAULT_CRITERIA);
  const [busy, run] = useRun();
  const toast = useToast();
  const members = ids
    .map((id) => all.data?.find((a) => a.id === id))
    .filter((a): a is AdvisorProfile => Boolean(a));
  const save = () => {
    const id = slugify(name);
    if (existing.data?.some((c) => c.id === id))
      return toast('A council with that name already exists. Choose another name.', true);
    const r = CouncilTemplate.safeParse({
      id,
      name,
      purpose,
      domains: [...new Set(members.flatMap((m) => m.domains))].slice(0, 8),
      seats: members.map((m) => ({
        role: m.title.slice(0, 80),
        candidates: [m.id],
        required: true,
      })),
      minSeats: 2,
      maxSeats: Math.max(2, members.length),
      selectionLogic: 'Seats the advisors you listed, in order.',
      evidenceRequirements: ['Whatever the advisors ask for'],
      riskPriorities: ['Loss that cannot be undone'],
      criteria,
      debateStrategy: 'Debate disagreements that could change the choice.',
      deliverables: ['Recommendation and plan'],
      custom: true,
    });
    if (!r.success)
      return toast(
        `Not saved. ${r.error.issues[0]?.path.join('.')}: ${r.error.issues[0]?.message}`,
        true,
      );
    void run(async () => {
      await api.saveCouncil(r.data);
      invalidate('/councils');
      toast(`${name} saved.`);
      onClose();
    });
  };
  return (
    <div className="page narrow stack l">
      <h1>New council</h1>
      <div className="stack">
        <TextField label="Name" value={name} onChange={setName} maxLength={80} />
        <TextField area label="What it is for" value={purpose} onChange={setPurpose} />
      </div>
      <section>
        <div className="section-head">
          <h2>Seats</h2>
          <span className="muted sm">
            In order of importance. Shorter sessions seat the first few.
          </span>
        </div>
        <ol className="rows">
          {members.map((a, i) => (
            <li key={a.id} className="pickrow">
              <Portrait advisor={a} size={40} />
              <div>
                <b>{a.name}</b>
                <span className="muted sm">{a.title}</span>
              </div>
              <span className="row tight">
                <Button
                  small
                  look="quiet"
                  disabled={i === 0}
                  aria-label={`Move ${a.name} up`}
                  onClick={() => {
                    const x = [...ids];
                    [x[i - 1], x[i]] = [x[i] as string, x[i - 1] as string];
                    setIds(x);
                  }}
                >
                  Up
                </Button>
                <Button
                  small
                  look="quiet"
                  aria-label={`Remove ${a.name}`}
                  onClick={() => setIds(ids.filter((x) => x !== a.id))}
                >
                  Remove
                </Button>
              </span>
            </li>
          ))}
        </ol>
        {ids.length < 9 && (
          <div style={{ marginTop: 20 }}>
            <AdvisorSearch exclude={ids} onPick={(a) => setIds([...ids, a.id])} />
          </div>
        )}
      </section>
      <section className="stack">
        <div className="section-head">
          <h2>Criteria</h2>
        </div>
        <CriteriaEditor value={criteria} onChange={setCriteria} />
      </section>
      <div className="row">
        <Button
          look="primary"
          busy={busy}
          disabled={
            !slugify(name) ||
            !purpose.trim() ||
            members.length < 2 ||
            criteria.every((c) => !c.weight)
          }
          onClick={save}
        >
          Save council
        </Button>
        <Button onClick={onClose}>Cancel</Button>
        {members.length < 2 && <span className="muted sm">Seat at least two advisors.</span>}
      </div>
    </div>
  );
}

export default function Councils() {
  useTitle('Councils');
  const councils = useApi<CouncilTemplate[]>(paths.councils);
  const advisors = useApi<AdvisorProfile[]>(paths.advisors);
  const [making, setMaking] = useState(false);
  const [removing, setRemoving] = useState<CouncilTemplate | null>(null);
  const name = (id: string) => advisors.data?.find((a) => a.id === id)?.name ?? id;
  if (making) return <Editor onClose={() => setMaking(false)} />;
  return (
    <div className="page">
      <PageHead
        title="Councils"
        actions={
          <>
            <Link className="btn" to="/advisors">
              Advisors
            </Link>
            <Button look="primary" onClick={() => setMaking(true)}>
              New council
            </Button>
          </>
        }
      >
        Ready-made line-ups with their own criteria. The app picks one from the wording of your
        decision, or you choose.
      </PageHead>
      <Load of={councils} what="Loading councils">
        {(list) => (
          <ul className="rows">
            {list.map((c) => {
              const w = normalizeWeights(c.criteria);
              return (
                <li key={c.id}>
                  <details className="council">
                    <summary>
                      <h3>{c.name}</h3>
                      <p className="muted">{c.purpose}</p>
                    </summary>
                    <div className="stack" style={{ padding: '8px 0 28px' }}>
                      <div className="two">
                        <div>
                          <h4>Seats, in order</h4>
                          <ol className="stack s">
                            {c.seats.map((s, i) => (
                              <li key={i}>
                                {s.role}:{' '}
                                {s.candidates[0] && (
                                  <Link to={`/advisors/${s.candidates[0]}`}>
                                    {name(s.candidates[0])}
                                  </Link>
                                )}
                                {s.candidates.length > 1 && (
                                  <span className="muted sm">
                                    , or {s.candidates.slice(1).map(name).join(', ')}
                                  </span>
                                )}
                              </li>
                            ))}
                          </ol>
                        </div>
                        <div className="stack">
                          <div>
                            <h4>How it argues</h4>
                            <p>{c.debateStrategy}</p>
                          </div>
                          <div>
                            <h4>Risks it watches</h4>
                            <Bullets items={c.riskPriorities} />
                          </div>
                          <p className="muted sm">{c.domains.map((d) => DOMAINS[d]).join(', ')}</p>
                        </div>
                      </div>
                      <Table
                        caption="Criteria"
                        numeric={[1]}
                        head={['Criterion', 'Weight', 'Meaning']}
                        rows={c.criteria.map((x) => [
                          x.label,
                          pct(w[x.id]),
                          `${x.description}${x.direction === 'cost' ? ' Lower is better.' : ''}`,
                        ])}
                      />
                      {c.custom && (
                        <div>
                          <Button small look="danger" onClick={() => setRemoving(c)}>
                            Delete this council
                          </Button>
                        </div>
                      )}
                    </div>
                  </details>
                </li>
              );
            })}
            <li className="muted sm" style={{ paddingTop: 12 }}>
              {plural(list.length, 'council')}
            </li>
          </ul>
        )}
      </Load>
      {removing && (
        <Confirm
          title={`Delete ${removing.name}?`}
          body="Past sessions are not affected."
          action="Delete council"
          onClose={() => setRemoving(null)}
          onConfirm={async () => {
            await api.deleteCouncil(removing.id);
            invalidate('/councils');
          }}
        />
      )}
    </div>
  );
}
