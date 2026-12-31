import { DOMAINS, type AdvisorProfile, type AdvisorSource } from '@hustings/core';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { Portrait } from '../art/portrait.tsx';
import { api, invalidate, paths, useApi } from '../lib/api.ts';
import { cap, date } from '../lib/format.ts';
import { useTitle } from '../lib/hooks.ts';
import {
  Bullets,
  Button,
  Confirm,
  Empty,
  Load,
  Section,
  SelectField,
  Tag,
  useRun,
  useToast,
} from '../ui/index.tsx';
import '../styles/screens.css';

const CHECKED: Record<AdvisorSource['verification'], { text: string; mood?: 'good' | 'warn' }> = {
  'url-checked': { text: 'Link opened and matched', mood: 'good' },
  'cited-not-checked': { text: 'Cited, not opened', mood: 'warn' },
  'user-provided': { text: 'Added by you' },
};

export function download(name: string, data: unknown): void {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
  );
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Profile({ a, versions }: { a: AdvisorProfile; versions: AdvisorProfile[] }) {
  const [shown, setShown] = useState(String(a.version));
  const [removing, setRemoving] = useState(false);
  const [busy, run] = useRun();
  const toast = useToast();
  const navigate = useNavigate();
  const p = versions.find((v) => String(v.version) === shown) ?? a;
  const old = p.version !== a.version;
  const edited = a.kind !== 'custom' && versions.length > 1;
  const library = useApi<AdvisorProfile[]>(paths.advisors);
  const src = (ids: string[]) =>
    ids
      .map((id) => p.sources.find((s) => s.id === id))
      .filter((s): s is AdvisorSource => Boolean(s));
  const sourced = p.principles.filter((x) => x.basis === 'sourced');
  const ours = p.principles.filter((x) => x.basis === 'interpretation');
  useTitle(a.name);
  return (
    <div className="page stack l">
      <header className="profile-head">
        <Portrait advisor={p} size={190} />
        <div className="stack">
          <div>
            <h1>{p.name}</h1>
            <p className="lede muted" style={{ marginTop: 8 }}>
              {p.title}
            </p>
          </div>
          {p.kind === 'inspired' && (
            <p className="note">
              A simulation built from {p.inspiredBy}’s published work. {p.inspiredBy} is not
              involved, has not reviewed it and has not endorsed it.
            </p>
          )}
          <p className="measure">{p.summary}</p>
          <p className="muted sm">
            {p.domains.map((d) => DOMAINS[d]).join(', ')}. {cap(p.riskTolerance)} risk tolerance,
            thinks in {p.timeHorizon}. Reviewed {date(p.lastReviewed)}.
          </p>
          <div className="row">
            <Button
              busy={busy}
              onClick={() =>
                run(async () => {
                  await api.enableAdvisor(a.id, !a.enabled);
                  invalidate('/advisors');
                  toast(
                    a.enabled
                      ? `${a.name} will not be seated in new councils.`
                      : `${a.name} can be seated again.`,
                  );
                })
              }
            >
              {a.enabled ? 'Turn off' : 'Turn on'}
            </Button>
            <Link className="btn" to={`/advisors/${a.id}/edit`}>
              Edit
            </Link>
            <Button onClick={() => download(`${p.id}.json`, p)}>Export</Button>
            {(a.kind === 'custom' || edited) && (
              <Button look="danger" onClick={() => setRemoving(true)}>
                {a.kind === 'custom' ? 'Delete' : 'Undo my edits'}
              </Button>
            )}
          </div>
          {versions.length > 1 && (
            <div style={{ maxWidth: 280 }}>
              <SelectField
                label="Version"
                value={shown}
                onChange={setShown}
                options={versions.map(
                  (v) =>
                    [
                      String(v.version),
                      `${v.version}${v.version === a.version ? ' (current)' : ''}`,
                    ] as const,
                )}
              />
            </div>
          )}
          {old && (
            <p className="note warn">
              You are reading an old version. New sessions use version {a.version}.
            </p>
          )}
        </div>
      </header>

      <Section title="What they hold to">
        {sourced.length > 0 && (
          <div>
            <h3>From the sources</h3>
            <ul className="principles">
              {sourced.map((x, i) => (
                <li key={i}>
                  <span>{x.text}</span>
                  <span className="muted sm">
                    {src(x.sourceIds)
                      .map((s) => `${s.title}${s.year ? `, ${s.year}` : ''}`)
                      .join('; ')}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {ours.length > 0 && (
          <div style={{ marginTop: 12 }}>
            <h3>{p.kind === 'inspired' ? 'Our interpretation' : 'Our own wording'}</h3>
            <p className="muted sm">
              {p.kind === 'inspired'
                ? 'These are readings of the work, not statements the person has made.'
                : 'Written for this advisor, not taken from a source.'}
            </p>
            <ul className="principles">
              {ours.map((x, i) => (
                <li key={i}>
                  <span>{x.text}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Section>
      <div className="two">
        <Section title="What they ask">
          <Bullets items={p.diagnosticQuestions} />
        </Section>
        <Section title="Rules of thumb">
          <Bullets items={p.heuristics} />
        </Section>
        <Section title="Mental models">
          <dl className="stack s">
            {p.mentalModels.map((m) => (
              <div key={m.name}>
                <dt>
                  <b>{m.name}</b>
                </dt>
                <dd className="muted">{m.use}</dd>
              </div>
            ))}
          </dl>
        </Section>
        <Section title="Evidence they trust">
          <Bullets items={p.preferredEvidence} />
        </Section>
        <Section title="Seat them when">
          <Bullets items={p.useWhen} />
        </Section>
        <Section title="Leave them out when">
          <Bullets items={p.avoidWhen} />
        </Section>
        <Section title="Blind spots">
          <Bullets items={[...p.blindSpots, ...p.limitations]} />
        </Section>
        <Section title="Who they clash with">
          <dl className="stack s">
            {p.disagreements.map((d, i) => (
              <div key={i}>
                <dt>
                  <b>
                    {(() => {
                      const other = library.data?.find((x) => x.id === d.with);
                      return other ? (
                        <Link to={`/advisors/${other.id}`}>{other.name}</Link>
                      ) : (
                        cap(d.with)
                      );
                    })()}
                  </b>
                </dt>
                <dd className="muted">{d.about}</dd>
              </div>
            ))}
          </dl>
        </Section>
      </div>
      <Section title="Sources">
        {p.sources.length ? (
          <ul className="rows">
            {p.sources.map((s) => (
              <li key={s.id} style={{ padding: '13px 0' }} className="row apart">
                <div>
                  <b>
                    {s.url ? (
                      <a href={s.url} target="_blank" rel="noreferrer noopener">
                        {s.title}
                      </a>
                    ) : (
                      s.title
                    )}
                  </b>
                  <p className="muted sm">
                    {s.author}
                    {s.year && `, ${s.year}`}. {cap(s.kind)}
                    {s.primary ? ', primary source' : ', about them'}.
                  </p>
                </div>
                <span className="row tight">
                  <Tag mood={CHECKED[s.verification].mood}>{CHECKED[s.verification].text}</Tag>
                  {s.checkedOn && <span className="muted sm">{date(s.checkedOn)}</span>}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">
            None. This advisor is a point of view we wrote, not a summary of someone’s work.
          </p>
        )}
      </Section>
      <Section title="How we test them">
        <ul className="stack">
          {p.testScenarios.map((t, i) => (
            <li key={i}>
              <p>{t.decision}</p>
              <p className="muted sm">Should raise: {t.shouldRaise.join('; ')}</p>
            </li>
          ))}
        </ul>
      </Section>
      {removing && (
        <Confirm
          title={a.kind === 'custom' ? `Delete ${a.name}?` : `Undo your edits to ${a.name}?`}
          body={
            a.kind === 'custom'
              ? 'Past sessions keep their own copy. New councils cannot seat this advisor.'
              : 'The advisor goes back to the version that shipped with the app.'
          }
          action={a.kind === 'custom' ? 'Delete advisor' : 'Undo edits'}
          onClose={() => setRemoving(false)}
          onConfirm={async () => {
            await api.deleteAdvisor(a.id);
            invalidate('/advisors');
            if (a.kind === 'custom') void navigate('/advisors');
          }}
        />
      )}
    </div>
  );
}

export default function AdvisorPage() {
  const { id = '' } = useParams();
  const all = useApi<AdvisorProfile[]>(paths.advisors);
  const versions = useApi<AdvisorProfile[]>(paths.versions(id));
  const a = all.data?.find((x) => x.id === id);
  if (all.data && !a)
    return (
      <div className="page">
        <Empty
          title="No such advisor"
          action={
            <Link className="btn" to="/advisors">
              All advisors
            </Link>
          }
        >
          It may have been deleted.
        </Empty>
      </div>
    );
  return (
    <Load of={all}>
      {() => a && <Profile key={`${a.id}.${a.version}`} a={a} versions={versions.data ?? [a]} />}
    </Load>
  );
}
