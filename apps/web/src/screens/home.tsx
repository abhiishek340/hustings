import {
  BRAND,
  isOverdue,
  isTerminal,
  reviewDue,
  type OutcomeRecord,
  type SessionSummary,
} from '@hustings/core';
import { Link } from 'react-router';
import { Faces } from '../art/faces.tsx';
import { paths, useApi } from '../lib/api.ts';
import { date, today } from '../lib/format.ts';
import { useTitle } from '../lib/hooks.ts';
import { useWorkspace } from '../lib/workspace.tsx';
import { ErrorState, Loading, Section } from '../ui/index.tsx';
import { SessionRow, stateText } from './session-row.tsx';
import '../styles/screens.css';

export default function Home() {
  useTitle(BRAND.name);
  const { current, list } = useWorkspace();
  const sessions = useApi<SessionSummary[]>(current ? paths.sessions(current.id) : null);
  const outcomes = useApi<OutcomeRecord[]>(current ? paths.outcomes(current.id) : null);
  if (list.error || sessions.error)
    return (
      <div className="page">
        <ErrorState
          error={(list.error ?? sessions.error) as Error}
          retry={() => {
            list.reload();
            sessions.reload();
          }}
        />
      </div>
    );
  if (!sessions.data)
    return (
      <div className="page">
        <Loading what="Loading your decisions" />
      </div>
    );
  const mine = sessions.data
    .filter((x) => !x.isExample)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const examples = sessions.data.filter((x) => x.isExample);
  const open = mine.filter((x) => !isTerminal(x.phase));
  const done = mine.filter((x) => x.phase === 'COMPLETED').slice(0, 5);
  const due = (outcomes.data ?? []).filter((o) => isOverdue(o, today()));
  const unrecorded = done.filter((x) => x.verdict && !x.hasOutcome);
  return (
    <div className="page home">
      <header className="home-head">
        {!mine.length && <Faces />}
        <h1>{mine.length ? 'What are you deciding?' : 'Bring one decision.'}</h1>
        {!mine.length && (
          <p className="lede measure">
            Describe it in a paragraph. A council of advisors answers alone, reviews each other
            blind, argues over what matters, and leaves you with a recommendation, the best case
            against it, and a plan.
          </p>
        )}
        <div className="row">
          <Link className="btn primary" to="/new">
            New decision
          </Link>
          {!mine.length && (
            <Link className="btn" to="/welcome">
              How it works
            </Link>
          )}
        </div>
      </header>
      <div className={mine.length ? 'home-cols' : ''}>
        <div className="stack l">
          {open.length > 0 && (
            <Section title="Open">
              <ul className="rows">
                {open.map((x) => (
                  <SessionRow key={x.id} x={x} />
                ))}
              </ul>
            </Section>
          )}
          {done.length > 0 && (
            <Section title="Decided" aside={<Link to="/history">All decisions</Link>}>
              <ul className="rows">
                {done.map((x) => (
                  <SessionRow key={x.id} x={x} />
                ))}
              </ul>
            </Section>
          )}
          {examples.length > 0 && (
            <Section
              title={mine.length ? 'Examples' : 'Or watch one first'}
              aside="Recorded, with fictional companies. No key needed."
            >
              <ul className="examples">
                {examples.map((x) => (
                  <li key={x.id}>
                    <h3>
                      <Link to={`/s/${x.id}`}>{x.title}</Link>
                    </h3>
                    <p>{x.question}</p>
                    <p className="muted sm">{stateText(x)}</p>
                    <p className="row tight">
                      <Link to={`/s/${x.id}?replay=1`}>Watch the discussion</Link>
                      <span className="faint">or</span>
                      <Link to={`/s/${x.id}/verdict`}>read the verdict</Link>
                    </p>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </div>
        {mine.length > 0 && (
          <aside className="stack">
            <h2>Reviews</h2>
            {due.length > 0 ? (
              <ul className="rows">
                {due.map((o) => (
                  <li key={o.sessionId}>
                    <Link className="rowlink" to={`/journal/${o.sessionId}`}>
                      <div>
                        <strong>{o.title}</strong>
                        <p className="muted sm">
                          Due {date(reviewDue(o) as string)}. {o.hypothesis.metric}
                        </p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">Nothing is due today.</p>
            )}
            {unrecorded.length > 0 && (
              <>
                <h3>Not recorded yet</h3>
                <p className="muted sm">Write down what you chose, so you can check it later.</p>
                <ul className="stack s">
                  {unrecorded.map((x) => (
                    <li key={x.id}>
                      <Link to={`/s/${x.id}/verdict`}>{x.title}</Link>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
