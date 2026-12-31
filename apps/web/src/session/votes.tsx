import {
  advisorName,
  ballots,
  computeScoreboard,
  optionLabel,
  OUTCOME_TEXT,
  outputOf,
  positions,
  previewScoreboard,
  REVIEW_CRITERIA,
  type Criterion,
  type Scoreboard,
} from '@hustings/core';
import { useMemo, useState } from 'react';
import { Figure, ScoreBars } from '../charts/index.tsx';
import { cap, n1, pct, plural } from '../lib/format.ts';
import { Button, Empty, Section, Table, Tag } from '../ui/index.tsx';
import { OptionMark } from './pieces.tsx';
import { optionColor, sealedName, useView } from './view.ts';

function Heat({ board, criteria }: { board: Scoreboard; criteria: Criterion[] }) {
  const { s } = useView();
  return (
    <div className="table-wrap" tabIndex={0} role="region" aria-label="Average score by criterion">
      <table className="heat">
        <thead>
          <tr>
            <th scope="col">Criterion</th>
            <th scope="col" className="n">
              Weight
            </th>
            {board.options.map((o) => (
              <th key={o.optionId} scope="col">
                <OptionMark s={s} id={o.optionId} />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {criteria.map((c) => (
            <tr key={c.id}>
              <th scope="row">
                {c.label}
                {c.direction === 'cost' && <span className="muted sm"> (inverted)</span>}
              </th>
              <td className="n">{pct(board.weights[c.id])}</td>
              {board.options.map((o) => {
                const cell = o.byCriterion.find((x) => x.criterionId === c.id);
                const v = cell?.mean ?? null;
                return (
                  <td key={o.optionId} className="cell">
                    <span style={{ '--v': v === null ? 0 : v / 10 } as React.CSSProperties}>
                      {n1(v)}
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Votes() {
  const { s } = useView();
  const official = s.scoreboard ?? previewScoreboard(s);
  const seated = s.council?.criteria;
  const base = useMemo(() => seated ?? [], [seated]);
  const [weights, setWeights] = useState<Record<string, number>>({});
  const changed = base.some((c) => weights[c.id] !== undefined && weights[c.id] !== c.weight);
  const criteria = useMemo(
    () => base.map((c) => ({ ...c, weight: weights[c.id] ?? c.weight })),
    [base, weights],
  );
  const total = criteria.reduce((a, c) => a + c.weight, 0);
  const trial = useMemo(
    () =>
      changed && total > 0 && s.intake
        ? computeScoreboard({
            optionIds: s.intake.options.map((o) => o.id),
            criteria,
            ballots: ballots(s),
            violations: s.violations,
            seed: s.config.seed,
          })
        : null,
    [changed, total, criteria, s],
  );
  if (!official || !s.intake)
    return (
      <div className="page">
        <Empty title="No votes yet">
          Each advisor scores every option when they give their first answer. Scores and votes
          appear here once the first one is in.
        </Empty>
      </div>
    );
  const board = trial ?? official;
  const label = (id: string | null) => optionLabel(s, id);
  const crit = (id: string) => base.find((c) => c.id === id)?.label ?? id;
  const flips = official.sensitivity.perCriterion.filter((c) => c.flipShare !== null);
  const red = outputOf(s, 'red-team', 'red-team');
  return (
    <div className="page stack l">
      <header className="stack s">
        <h2 className="display">
          {s.scoreboard ? OUTCOME_TEXT[official.outcome] : 'Count in progress'}
          {official.leader &&
            (official.outcome === 'clear-leader' || official.outcome === 'narrow-leader') && (
              <>: {label(official.leader)}</>
            )}
        </h2>
        <p className="muted measure">
          {official.outcome === 'no-clear-winner' &&
            official.leader &&
            `${label(official.leader)} is ahead, but not by enough to matter. `}
          {official.outcomeReasons.join(' ')} Scores say what this council prefers, on a scale of 0
          to 10. They are not chances of success.
        </p>
        {official.votesAndScoresDisagree && (
          <p className="note warn measure">
            Votes and scores point to different options. Most advisors voted for{' '}
            {label(official.votes.leader)}, but {label(official.leader)} scores higher across the
            criteria.
          </p>
        )}
      </header>

      <Section
        title="Scores"
        aside={
          trial ? (
            <Button small onClick={() => setWeights({})}>
              Back to the council's weights
            </Button>
          ) : undefined
        }
      >
        {trial && (
          <p className="note copper">
            Showing your weights, not the council's. Leader: <b>{label(trial.leader)}</b>. Nothing
            is saved.
          </p>
        )}
        <Figure
          title="Average score by option"
          caption="Bar: average. Line: lowest to highest advisor. Dots: individual advisors."
          table={
            <Table
              caption="Scores by option"
              numeric={[1, 2, 3, 4, 5, 6]}
              head={['Option', 'Mean', 'Median', 'Lowest', 'Highest', 'Std dev', 'Votes', 'Scored']}
              rows={board.options.map((o) => [
                label(o.optionId),
                n1(o.mean),
                n1(o.median),
                n1(o.min),
                n1(o.max),
                n1(o.stdev),
                String(o.votes),
                pct(o.coverage),
              ])}
            />
          }
        >
          <ScoreBars
            rows={board.options.map((o) => ({
              id: o.optionId,
              label: <OptionMark s={s} id={o.optionId} />,
              value: o.mean,
              lo: o.min,
              hi: o.max,
              color: optionColor(s, o.optionId),
              muted: !o.eligible,
              points: o.byAdvisor
                .filter((a) => a.score !== null)
                .map((a) => ({ label: sealedName(s, a.advisorId), value: a.score as number })),
              note: o.eligible
                ? `${plural(o.votes, 'vote')}${o.coverage < 0.995 ? `, ${pct(o.coverage)} of criteria scored` : ''}`
                : `Ruled out: ${o.violations[0]?.reason ?? 'breaks a hard limit'}`,
            }))}
          />
        </Figure>
      </Section>

      <Section title="By criterion" aside="Move a weight to see whether the answer depends on it">
        <Heat board={board} criteria={criteria} />
        <div className="weights">
          {criteria.map((c) => (
            <label key={c.id}>
              <span>{c.label}</span>
              <input
                type="range"
                min={0}
                max={100}
                value={c.weight}
                onChange={(e) => setWeights({ ...weights, [c.id]: Number(e.target.value) })}
              />
              <output className="num">{total > 0 ? pct(c.weight / total) : '0%'}</output>
            </label>
          ))}
        </div>
        {total <= 0 && <p className="err">At least one weight must be above zero.</p>}
      </Section>

      <Section title="How firm is it?">
        <div className="grid2 loose">
          <div className="stack s">
            <p>
              {official.sensitivity.weightStability === null ? (
                'With one eligible option there is nothing to test.'
              ) : (
                <>
                  The leader stays first in <b>{pct(official.sensitivity.weightStability)}</b> of{' '}
                  {official.sensitivity.trials.toLocaleString()} random variations of the weights.
                </>
              )}
            </p>
            <p>
              {official.sensitivity.pivotalAdvisors.length ? (
                <>
                  Take away{' '}
                  {official.sensitivity.pivotalAdvisors.map((a) => sealedName(s, a)).join(' or ')}{' '}
                  and a different option leads.
                </>
              ) : (
                'No single advisor decides the result.'
              )}
            </p>
          </div>
          <div>
            {flips.length ? (
              <ul className="bullets">
                {flips.map((c) => (
                  <li key={c.criterionId}>
                    A different option leads if <b>{crit(c.criterionId)}</b> goes from{' '}
                    {pct(c.currentShare)} to {pct(c.flipShare)} of the score.
                  </li>
                ))}
              </ul>
            ) : (
              <p>No single weight, however large or small, changes the leader.</p>
            )}
          </div>
        </div>
      </Section>

      <Section title="Who voted for what">
        <ul className="rows">
          {positions(s).map((p) => (
            <li key={p.advisorId} className="voterow">
              <b>{sealedName(s, p.advisorId)}</b>
              <span className="row tight">
                <OptionMark s={s} id={p.initial} />
                {p.changed && (
                  <>
                    <span className="faint">then</span> <OptionMark s={s} id={p.current} />
                  </>
                )}
              </span>
              <span className="muted sm">
                {p.changed ? (p.changeReason ?? 'No reason given') : ''}
              </span>
            </li>
          ))}
        </ul>
        <p className="muted sm">
          {cap(official.consensus.level)} agreement
          {official.votes.abstentions > 0 &&
            `, ${plural(official.votes.abstentions, 'abstention')}`}
          .
        </p>
      </Section>

      {s.peer && (
        <Section
          title="How advisors graded each other"
          aside="Blind: no reviewer knew whose answer they were reading"
        >
          <Table
            caption="Peer review"
            numeric={[1, 2, 3]}
            head={[
              'Advisor',
              'Average rank',
              'Average score',
              'Against each reviewer’s norm',
              'Best at',
              'Weakest at',
            ]}
            rows={s.peer.standings.map((x) => {
              const c = [...REVIEW_CRITERIA].sort((a, b) => x.byCriterion[b] - x.byCriterion[a]);
              const w = (k: string | undefined) =>
                cap((k ?? '').replace(/([A-Z])/g, ' $1').toLowerCase());
              return [
                advisorName(s, x.advisorId),
                n1(x.meanRank),
                n1(x.rawMean),
                `${x.normalized >= 0 ? '+' : ''}${x.normalized.toFixed(2)}`,
                w(c[0]),
                w(c.at(-1)),
              ];
            })}
          />
          <p className="muted sm">
            {s.peer.orderSensitivity.note} Peer grades inform the chairman. They do not change votes
            or scores.
          </p>
        </Section>
      )}
      {red && red.constraintChecks.length > 0 && (
        <Section title="Limits check">
          <Table
            head={['Limit', 'Option', 'Result', 'Why']}
            rows={red.constraintChecks.map((c) => [
              s.intake?.constraints.find((x) => x.id === c.constraintId)?.text ?? c.constraintId,
              label(c.optionId),
              <Tag
                key="t"
                mood={
                  c.verdict === 'violated' ? 'bad' : c.verdict === 'satisfied' ? 'good' : 'warn'
                }
              >
                {c.verdict}
              </Tag>,
              c.reason,
            ])}
          />
        </Section>
      )}
    </div>
  );
}
