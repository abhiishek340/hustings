import {
  advisorHistory,
  ballots,
  calibration,
  fold,
  isOverdue,
  qualityGrid,
  repeatedAssumptions,
  reviewDue,
  type AdvisorHistory,
  type AdvisorProfile,
  type OutcomeRecord,
} from '@hustings/core';
import { useState } from 'react';
import { Link } from 'react-router';
import { api, paths, useApi } from '../lib/api.ts';
import { date, pct, plural, today } from '../lib/format.ts';
import { useTitle } from '../lib/hooks.ts';
import { useWorkspace } from '../lib/workspace.tsx';
import { Button, Empty, Load, PageHead, Section, Table, Tag, useRun } from '../ui/index.tsx';
import '../styles/screens.css';

const CELLS = [
  ['good', 'good', 'Earned', 'Sound reasoning, good result'],
  ['good', 'bad', 'Unlucky', 'Sound reasoning, bad result. Keep the method.'],
  ['poor', 'good', 'Lucky', 'Weak reasoning, good result. Do not copy it.'],
  ['poor', 'bad', 'Deserved', 'Weak reasoning, bad result. Fix the method.'],
] as const;

function AdvisorTable({ records }: { records: OutcomeRecord[] }) {
  const advisors = useApi<AdvisorProfile[]>(paths.advisors);
  const [rows, setRows] = useState<AdvisorHistory[] | null>(null);
  const [busy, run] = useRun();
  const reviewed = records.filter((r) => r.reviews.length);
  const load = () =>
    run(async () =>
      setRows(
        advisorHistory(
          await Promise.all(
            reviewed.map(async (record) => ({
              record,
              votes: ballots(fold(await api.events(record.sessionId))).map(
                ({ advisorId, vote }) => ({ advisorId, vote }),
              ),
            })),
          ),
        ),
      ),
    );
  if (!reviewed.length) return null;
  return (
    <Section title="How advisors voted on decisions you reviewed">
      <p className="muted measure">
        A record, not a ranking. One result says little about an advice-giver, and results depend on
        much besides the advice.
      </p>
      {!rows ? (
        <div>
          <Button busy={busy} onClick={load}>
            Look it up
          </Button>
        </div>
      ) : (
        <>
          {rows.some((r) => !r.comparable) && (
            <p className="note warn">
              Too few reviewed decisions to compare advisors with each other. Twenty each is the
              least that would mean anything.
            </p>
          )}
          <Table
            numeric={[1, 2, 3, 4]}
            head={[
              'Advisor',
              'Reviewed decisions',
              'Voted for what you did',
              'Went well',
              'Went badly',
            ]}
            rows={rows.map((r) => [
              advisors.data?.find((a) => a.id === r.advisorId)?.name ?? r.advisorId,
              r.sessions,
              r.votedForChosen,
              r.goodOutcomes,
              r.badOutcomes,
            ])}
          />
        </>
      )}
    </Section>
  );
}

export default function Journal() {
  useTitle('Journal');
  const { current } = useWorkspace();
  const all = useApi<OutcomeRecord[]>(current ? paths.outcomes(current.id) : null);
  return (
    <div className="page stack l">
      <PageHead title="Journal">
        What you decided, what you expected, and what happened. A good decision can end badly, so
        the two are judged apart.
      </PageHead>
      <Load of={all} what="Loading your journal">
        {(records) => {
          if (!records.length)
            return (
              <Empty
                title="No decisions recorded"
                action={
                  <Link className="btn" to="/history">
                    Open a finished decision
                  </Link>
                }
              >
                After a verdict, choose “Record what you decided”. Write down the number you expect
                and when to check it.
              </Empty>
            );
          const due = records.filter((r) => isOverdue(r, today()));
          const rest = records.filter((r) => !due.includes(r));
          const grid = qualityGrid(records);
          const cal = calibration(records);
          const repeated = repeatedAssumptions(records);
          const reviewed = records.filter((r) => r.reviews.length).length;
          const title = (id: string) => records.find((r) => r.sessionId === id)?.title ?? id;
          const row = (r: OutcomeRecord) => {
            const next = reviewDue(r);
            const last = r.reviews.at(-1);
            return (
              <li key={r.sessionId}>
                <Link className="rowlink" to={`/journal/${r.sessionId}`}>
                  <div>
                    <h3>{r.title}</h3>
                    <p className="muted">{last?.summary ?? r.hypothesis.expectedOutcome}</p>
                  </div>
                  <div className="side">
                    <p>
                      {next ? (
                        due.includes(r) ? (
                          <Tag mood="copper">Review due {date(next)}</Tag>
                        ) : (
                          `Review on ${date(next)}`
                        )
                      ) : (
                        'Closed'
                      )}
                    </p>
                    <p>{r.reviews.length ? plural(r.reviews.length, 'review') : 'Not reviewed'}</p>
                  </div>
                </Link>
              </li>
            );
          };
          return (
            <>
              {due.length > 0 && (
                <Section title="Ready to review">
                  <ul className="rows">{due.map(row)}</ul>
                </Section>
              )}
              {rest.length > 0 && (
                <Section title={due.length ? 'Others' : 'Recorded decisions'}>
                  <ul className="rows">{rest.map(row)}</ul>
                </Section>
              )}
              {reviewed > 0 && (
                <Section title="Process and result" aside={plural(reviewed, 'reviewed decision')}>
                  <div className="quality">
                    <span className="ax corner" />
                    <span className="ax top">Went well</span>
                    <span className="ax top">Went badly</span>
                    {CELLS.map(([p, o, name, text], i) => {
                      const c = grid[p][o];
                      return [
                        i % 2 === 0 && (
                          <span key={`${p}ax`} className="ax">
                            {p === 'good' ? 'Sound process' : 'Weak process'}
                          </span>
                        ),
                        <div key={p + o} className="cell">
                          <b>{c.count}</b>
                          <strong>{name}</strong>
                          <span className="muted sm">{text}</span>
                          <span className="sm">
                            {c.sessionIds.map((id, j) => (
                              <span key={id}>
                                {j > 0 && ', '}
                                <Link to={`/journal/${id}`}>{title(id)}</Link>
                              </span>
                            ))}
                          </span>
                        </div>,
                      ];
                    })}
                  </div>
                  <p className="muted sm">
                    Mixed, unclear and too-early results are left out of this grid.
                  </p>
                </Section>
              )}
              <Section title="Your forecasts">
                {cal.ready ? (
                  <>
                    <p>
                      Brier score <b className="num">{cal.brier?.toFixed(3)}</b> across {cal.n}{' '}
                      forecasts. Zero is perfect; always saying 50% scores 0.250.
                    </p>
                    <Table
                      caption="When you said this, how often did it happen?"
                      numeric={[1, 2, 3]}
                      head={['You said', 'Forecasts', 'Average forecast', 'Came true']}
                      rows={cal.bins.map((b) => [
                        `${pct(b.lo)} to ${pct(b.hi)}`,
                        b.n,
                        pct(b.meanForecast),
                        pct(b.hitRate),
                      ])}
                    />
                  </>
                ) : (
                  <p className="muted">
                    {cal.n} of 10 scored forecasts. Below ten, a calibration figure would mostly be
                    noise, so none is shown.
                  </p>
                )}
              </Section>
              {repeated.length > 0 && (
                <Section title="Assumptions that failed more than once">
                  <ul className="rows">
                    {repeated.map((r) => (
                      <li key={r.text} style={{ padding: '12px 0' }}>
                        <b>{r.text}</b>
                        <p className="muted sm">In {r.sessionIds.map(title).join(', ')}</p>
                      </li>
                    ))}
                  </ul>
                </Section>
              )}
              <AdvisorTable records={records} />
            </>
          );
        }}
      </Load>
    </div>
  );
}
