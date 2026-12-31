import { advisorName, estimateRequests } from '@hustings/core';
import { Link } from 'react-router';
import { Portrait } from '../art/portrait.tsx';
import { cap, pct, stop } from '../lib/format.ts';
import { Bullets, Empty, Section, Table, Tag } from '../ui/index.tsx';
import { OptionMark } from './pieces.tsx';
import { useView } from './view.ts';

export default function Brief() {
  const { s, openAdvisor } = useView();
  const i = s.intake;
  const { stages, budget } = s.config;
  const est = estimateRequests(s.config, false);
  const lists: [string, string[]][] = i
    ? [
        ['Assumptions', i.assumptions],
        ['Not known yet', i.missingInformation],
        ['Affected', i.stakeholders],
        ['To work with', i.resources],
        ['Measures of success', i.successMetrics],
      ]
    : [];
  return (
    <div className="page stack l">
      {!i ? (
        <Empty title="The brief is not written yet">{s.question}</Empty>
      ) : (
        <>
          <header className="stack s">
            <h2 className="display">{i.statement}</h2>
            {i.situation && <p className="lede measure">{i.situation}</p>}
            <p className="muted">
              {cap(i.stakes)} stakes, {i.reversibility.replaceAll('-', ' ')}, {i.riskTolerance}{' '}
              appetite for risk.{i.budget && ` Budget: ${stop(i.budget)}`}
              {i.timeline && ` Timeline: ${stop(i.timeline)}`}
            </p>
          </header>
          <Section title="Options">
            <ol className="stack">
              {i.options.map((o) => (
                <li key={o.id}>
                  <OptionMark s={s} id={o.id} />
                  {o.description && (
                    <p className="muted" style={{ paddingLeft: 32 }}>
                      {o.description}
                    </p>
                  )}
                </li>
              ))}
            </ol>
            {i.currentPreference && (
              <p className="muted sm">
                You were leaning towards{' '}
                {stop(i.options.find((o) => o.id === i.currentPreference)?.label ?? '')} The
                advisors were not told before their first answer.
              </p>
            )}
          </Section>
          {i.constraints.length > 0 && (
            <Section title="Limits">
              <ul className="stack s">
                {i.constraints.map((c) => (
                  <li key={c.id} className="row tight">
                    <Tag mood={c.hard ? 'copper' : undefined}>
                      {c.hard ? 'Hard limit' : 'Preference'}
                    </Tag>{' '}
                    {c.text}
                  </li>
                ))}
              </ul>
            </Section>
          )}
          {i.clarifyingQuestions.length > 0 && (
            <Section title="Questions asked">
              <dl className="stack">
                {i.clarifyingQuestions.map((q) => (
                  <div key={q.id}>
                    <dt>
                      <b>{q.question}</b>
                    </dt>
                    <dd>
                      {q.answer ?? (
                        <span className="muted">Not answered. Assumed: {q.fallbackAssumption}</span>
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            </Section>
          )}
          <div className="grid2 loose">
            {lists
              .filter(([, x]) => x.length)
              .map(([t, x]) => (
                <Section key={t} title={t}>
                  <Bullets items={x} />
                </Section>
              ))}
          </div>
        </>
      )}
      {s.council && (
        <Section title={s.council.name} aside={s.council.why}>
          <ul className="rows">
            {s.council.seats.map((x) => (
              <li key={x.advisorId}>
                <button
                  type="button"
                  className="pickrow as-button"
                  onClick={() => openAdvisor(x.advisorId)}
                >
                  {s.profiles[x.advisorId] && (
                    <Portrait advisor={s.profiles[x.advisorId] as never} size={44} />
                  )}
                  <div>
                    <b>{advisorName(s, x.advisorId)}</b>
                    <span className="muted sm">{x.role}</span>
                    {!(s.isExample && x.reason === 'You picked this advisor.') && (
                      <span>{x.reason}</span>
                    )}
                  </div>
                </button>
              </li>
            ))}
          </ul>
          <Table
            caption="Criteria and weights"
            numeric={[1]}
            head={['Criterion', 'Weight', 'Meaning']}
            rows={s.council.criteria.map((c) => [
              c.label,
              pct(c.weight / (s.council?.criteria.reduce((a, x) => a + x.weight, 0) || 1)),
              `${c.description}${c.direction === 'cost' ? ' Lower is better.' : ''}`,
            ])}
          />
        </Section>
      )}
      {s.memory.length > 0 && (
        <Section title="Used from your workspace">
          <ul className="stack s">
            {s.memory.map((m) => (
              <li key={m.id}>
                <b>{m.title}</b> <span className="muted sm">{m.evidenceId}</span>
                <p className="muted">{m.why}</p>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Section title="How this session runs">
        <dl className="dl">
          <dt>Depth</dt>
          <dd>{cap(s.config.depth)}</dd>
          <dt>Run by</dt>
          <dd>
            {s.isExample
              ? 'A recording'
              : s.config.executor === 'claude-code'
                ? 'Claude Code'
                : 'Your API provider'}
          </dd>
          <dt>Stages</dt>
          <dd>
            {[
              stages.research && 'research',
              'independent analysis',
              stages.peerReview && 'blind review',
              stages.debate !== 'off' &&
                (stages.debate === 'if-split' ? 'debate if split' : 'debate'),
              stages.redTeam && 'red team',
              stages.verify && 'evidence check',
              'verdict',
            ]
              .filter(Boolean)
              .join(', ')}
          </dd>
          <dt>Budget</dt>
          <dd>
            At most {budget.maxRequests} requests
            {budget.maxMinutes !== null && `, ${budget.maxMinutes} minutes`}
            {budget.maxTokens !== null && `, ${budget.maxTokens.toLocaleString()} tokens`}
            {budget.maxCostUsd !== null && `, $${budget.maxCostUsd}`}. Expected {est.min} to{' '}
            {est.max}.
          </dd>
          {s.parentId && (
            <>
              <dt>Branched from</dt>
              <dd>
                <Link to={`/s/${s.parentId}`}>The original session</Link>
              </dd>
            </>
          )}
        </dl>
      </Section>
    </div>
  );
}
