import {
  addDays,
  advisorName,
  isTerminal,
  outputOf,
  PHASE_LABELS,
  PLAN_WINDOWS,
  VERDICT_LABELS,
  type Level,
  type OutcomeRecord,
  type PlanAction,
  type Verdict as VerdictT,
} from '@hustings/core';
import { useState } from 'react';
import { Link } from 'react-router';
import { Portrait } from '../art/portrait.tsx';
import { paths, useApi } from '../lib/api.ts';
import { cap, date } from '../lib/format.ts';
import { Bullets, Button, Empty, Section, Table, Tag } from '../ui/index.tsx';
import { BranchDialog, ExportDialog } from './layout.tsx';
import { OutcomeForm } from './outcome-form.tsx';
import { Cites, LabelTag, OptionMark, Prose, strengthOf } from './pieces.tsx';
import { useView } from './view.ts';

const LV: Level[] = ['low', 'medium', 'high'];

function RiskGrid({ risks }: { risks: VerdictT['risks'] }) {
  return (
    <div
      className="riskgrid"
      role="img"
      aria-label={`Risks by likelihood and impact. ${risks.map((r, i) => `${i + 1}: ${r.likelihood} likelihood, ${r.impact} impact`).join('. ')}`}
    >
      <span className="rg-y" aria-hidden="true">
        Impact
      </span>
      {[...LV].reverse().map((impact) =>
        LV.map((likelihood) => (
          <div
            key={impact + likelihood}
            aria-hidden="true"
            data-heat={LV.indexOf(impact) + LV.indexOf(likelihood)}
          >
            {risks.map((r, i) =>
              r.impact === impact && r.likelihood === likelihood ? <b key={i}>{i + 1}</b> : null,
            )}
          </div>
        )),
      )}
      <span className="rg-x" aria-hidden="true">
        <span>Unlikely</span>
        <span>Likelihood</span>
        <span>Likely</span>
      </span>
    </div>
  );
}

function Plan({ v, start }: { v: VerdictT; start: string }) {
  const row = (a: PlanAction, i: number) => (
    <li key={i}>
      <p className="act">{a.action}</p>
      <p className="muted sm">
        {a.owner}, {a.effort}
        {a.dueDay !== null && <>, due {date(addDays(start, a.dueDay))}</>}
      </p>
      <p className="sm">Finished: {a.doneWhen}</p>
      {a.dependsOn && <p className="muted sm">After: {a.dependsOn}</p>}
      {a.priority !== 'must' && <Tag>{a.priority} do</Tag>}
    </li>
  );
  return (
    <ol className="plan">
      {PLAN_WINDOWS.map(
        ([k, label]) =>
          v.plan[k].length > 0 && (
            <li key={k}>
              <h3>{label}</h3>
              <ol>{v.plan[k].map(row)}</ol>
            </li>
          ),
      )}
    </ol>
  );
}

export default function Verdict() {
  const { s, readOnly } = useView();
  const outcomes = useApi<OutcomeRecord[]>(
    s.verdict && !s.isExample ? paths.outcomes(s.workspaceId) : null,
  );
  const [dialog, setDialog] = useState<'record' | 'export' | 'branch' | null>(null);
  const v = s.verdict;
  if (!v)
    return (
      <div className="page">
        <Empty
          title="No verdict yet"
          action={
            <Link className="btn" to={`/s/${s.id}`}>
              Go to the boardroom
            </Link>
          }
        >
          {isTerminal(s.phase)
            ? 'This session ended before the chairman gave one.'
            : `The chairman writes last, after the votes are counted. Current stage: ${PHASE_LABELS[s.phase].toLowerCase()}.`}
        </Empty>
      </div>
    );
  const strength = strengthOf(s);
  const recorded = outcomes.data?.some((o) => o.sessionId === s.id);
  const red = outputOf(s, 'red-team', 'red-team');
  const others = v.otherOptions.filter((o) => o.optionId !== v.optionId);
  const contents = [
    ['why', 'Why'],
    ['against', 'The best case against'],
    ...(v.experiment ? [['test', 'Test it first']] : []),
    ['plan', 'The plan'],
    ...(v.risks.length ? [['risks', 'What could go wrong']] : []),
    ['sure', 'How sure is this?'],
  ] as [string, string][];
  return (
    <article className="page verdict">
      <header className="v-head">
        <p className="v-kind">
          {VERDICT_LABELS[v.kind]}
          {v.optionId && (
            <>
              : <OptionMark s={s} id={v.optionId} />
            </>
          )}
        </p>
        <h2>{v.headline}</h2>
      </header>
      <aside className="v-side">
        <dl className="v-facts">
          <div>
            <dt>Confidence</dt>
            <dd>{cap(v.confidence)}</dd>
          </div>
          <div>
            <dt>Evidence</dt>
            <dd>{cap(strength.level)}</dd>
          </div>
          <div>
            <dt>Council</dt>
            <dd>{s.scoreboard ? cap(s.scoreboard.consensus.level) : 'Not polled'}</dd>
          </div>
          <div>
            <dt>Review on</dt>
            <dd>{date(addDays(s.createdAt, v.reviewInDays))}</dd>
          </div>
        </dl>
        <div className="v-actions">
          {!readOnly &&
            (recorded ? (
              <Link className="btn primary" to={`/journal/${s.id}`}>
                See the outcome record
              </Link>
            ) : (
              <Button look="primary" onClick={() => setDialog('record')}>
                Record what you decided
              </Button>
            ))}
          <Button onClick={() => setDialog('export')}>Export</Button>
          <Button onClick={() => setDialog('branch')}>What if?</Button>
        </div>
        <nav aria-label="In this verdict">
          <ul>
            {contents.map(([id, t]) => (
              <li key={id}>
                <a href={`#${id}`}>{t}</a>
              </li>
            ))}
          </ul>
        </nav>
      </aside>

      <div className="v-body">
        <section className="v-summary">
          <p className="lede">
            <Prose text={v.executiveSummary} />
          </p>
        </section>

        <Section title="Why" id="why">
          <ol className="reasons">
            {v.reasons.map((r, i) => (
              <li key={i}>
                <p>
                  <Prose text={r.text} />
                  <Cites ids={r.evidenceIds} />
                </p>
                <LabelTag label={r.label} />
              </li>
            ))}
          </ol>
        </Section>

        <section className="counter" id="against">
          <h2>The best case against</h2>
          <blockquote>
            <Prose text={v.strongestCounterargument.text} />
          </blockquote>
          <p>
            <b>The chairman answers:</b> <Prose text={v.strongestCounterargument.response} />
          </p>
        </section>

        {v.overrulesMajorityBecause && (
          <p className="note warn">
            <b>Against the vote.</b> {v.overrulesMajorityBecause}
          </p>
        )}

        {v.minorityOpinions.length > 0 && (
          <Section title="Those who disagree">
            <ul className="stack">
              {v.minorityOpinions.map((m) => (
                <li key={m.advisorId} className="minority">
                  {s.profiles[m.advisorId] && (
                    <Portrait advisor={s.profiles[m.advisorId] as never} size={44} />
                  )}
                  <div>
                    <b>{advisorName(s, m.advisorId)}</b>
                    <p>
                      <Prose text={m.view} />
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </Section>
        )}
        {others.length > 0 && (
          <Section title="Why not the others">
            <dl className="stack">
              {others.map((o) => (
                <div key={o.optionId}>
                  <dt style={{ marginBottom: 4 }}>
                    <OptionMark s={s} id={o.optionId} />
                  </dt>
                  <dd>
                    <Prose text={o.why} />
                  </dd>
                </div>
              ))}
            </dl>
          </Section>
        )}

        {v.experiment && (
          <Section
            id="test"
            title="Test it first"
            aside={`${v.experiment.duration}, ${v.experiment.cost}`}
          >
            <p>{v.experiment.description}</p>
            <div className="grid2 loose">
              <div className="note good">
                <b>Go ahead if</b>
                <p>{v.experiment.passIf}</p>
              </div>
              <div className="note bad">
                <b>Stop if</b>
                <p>{v.experiment.failIf}</p>
              </div>
            </div>
          </Section>
        )}

        <Section
          title="The plan"
          id="plan"
          aside={v.successMetrics.length > 0 ? `Dates run from ${date(s.createdAt)}` : undefined}
        >
          <Plan v={v} start={s.createdAt} />
        </Section>
        {v.successMetrics.length > 0 && (
          <Section title="How you will know">
            <Table
              head={['Measure', 'Today', 'Target', 'Check on']}
              rows={v.successMetrics.map((m) => [
                m.metric,
                m.baseline,
                m.target,
                date(addDays(s.createdAt, m.checkDay)),
              ])}
            />
          </Section>
        )}

        {v.risks.length > 0 && (
          <Section title="What could go wrong" id="risks">
            <div className="risks">
              <RiskGrid risks={v.risks} />
              <ol>
                {v.risks.map((r, i) => (
                  <li key={i}>
                    <b>{r.risk}</b>
                    <p className="muted sm">
                      {cap(r.likelihood)} likelihood, {r.impact} impact
                    </p>
                    <p className="sm">Early sign: {r.earlyWarning}</p>
                    <p className="sm">Response: {r.mitigation}</p>
                  </li>
                ))}
              </ol>
            </div>
          </Section>
        )}
        {red && (
          <Section title="Under stress">
            <dl className="dl roomy">
              {(
                [
                  ['If costs double', red.ifCostsDouble],
                  ['If revenue falls', red.ifRevenueFalls],
                  ['Worst credible outcome', red.worstCredibleOutcome],
                  ['Can it be undone?', red.canBeReversed],
                  ['What you give up', red.opportunityCost],
                ] as const
              ).map(([k, t]) => (
                <div key={k} style={{ display: 'contents' }}>
                  <dt>{k}</dt>
                  <dd>
                    <Prose text={t} />
                  </dd>
                </div>
              ))}
            </dl>
          </Section>
        )}
        <div className="grid2 loose">
          {v.reversalConditions.length > 0 && (
            <Section title="Change course if">
              <Bullets items={v.reversalConditions} />
            </Section>
          )}
          {v.stopConditions.length > 0 && (
            <Section title="Stop at once if">
              <Bullets items={v.stopConditions} />
            </Section>
          )}
          {v.financialImplications && (
            <Section title="Money">
              <p>
                <Prose text={v.financialImplications} />
              </p>
            </Section>
          )}
          {v.missingInformation.length > 0 && (
            <Section title="Still unknown">
              <Bullets items={v.missingInformation} />
            </Section>
          )}
        </div>
        {v.assumptions.length > 0 && (
          <Section title="What this rests on">
            <Table
              head={['Assumption', 'Fragility', 'How to test it']}
              rows={v.assumptions.map((a) => [
                a.text,
                <Tag
                  key="f"
                  mood={
                    a.fragility === 'high' ? 'bad' : a.fragility === 'medium' ? 'warn' : undefined
                  }
                >
                  {a.fragility}
                </Tag>,
                a.test,
              ])}
            />
          </Section>
        )}

        <Section title="How sure is this?" id="sure">
          <p className="measure">
            {cap(v.confidence)} confidence. {v.confidenceWhy}
          </p>
          {s.ceilingReasons.length > 0 && (
            <div className="measure">
              <p className="muted">
                {s.claimedConfidence !== v.confidence
                  ? `The chairman claimed ${s.claimedConfidence}. The record does not support that, because:`
                  : 'Limits set by the record:'}
              </p>
              <Bullets items={s.ceilingReasons} />
            </div>
          )}
          {s.warnings.length > 0 && (
            <details className="more">
              <summary>Notes on the process ({s.warnings.length})</summary>
              <div style={{ paddingTop: 12 }}>
                <Bullets items={s.warnings.map((w) => w.text)} />
              </div>
            </details>
          )}
          <p className="muted sm measure">
            Written by simulated advisors{s.isExample && ' for a fictional company'}. Decision
            support, not legal, financial or professional advice.
          </p>
        </Section>
      </div>
      {dialog === 'record' && (
        <OutcomeForm s={s} onClose={() => setDialog(null)} onSaved={outcomes.reload} />
      )}
      {dialog === 'export' && <ExportDialog id={s.id} onClose={() => setDialog(null)} />}
      {dialog === 'branch' && <BranchDialog onClose={() => setDialog(null)} />}
    </article>
  );
}
