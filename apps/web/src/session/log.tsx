import { advisorName, optionLabel, REVIEW_CRITERIA, type TaskOutput } from '@hustings/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Portrait } from '../art/portrait.tsx';
import { cap, plural, time } from '../lib/format.ts';
import { Bullets, Button, Tag, useRun } from '../ui/index.tsx';
import { Cites, OptionMark, Prose } from './pieces.tsx';
import { transcript, type Entry } from './transcript.ts';
import { isBlind, sealedName, useView } from './view.ts';

type A = TaskOutput<'analysis'>;
const MOVES: Record<TaskOutput<'debate'>['move'], string> = {
  defend: 'defends',
  revise: 'revises their position',
  withdraw: 'withdraws the claim',
  'request-evidence': 'asks for evidence',
  'admit-uncertainty': 'admits uncertainty',
  maintain: 'holds their position',
};

export function AnalysisDetail({ o }: { o: A }) {
  const { s } = useView();
  return (
    <div className="stack" style={{ gap: 16 }}>
      <ul className="args">
        {o.arguments.map((a, i) => (
          <li key={i} data-stance={a.stance}>
            <span className="stance">
              {a.stance === 'supports' ? 'For' : 'Against'} {optionLabel(s, a.optionId)}
            </span>
            <span>
              {a.claim}
              <Cites ids={a.evidenceIds} />
            </span>
          </li>
        ))}
      </ul>
      {(
        [
          ['Assumes', o.assumptions],
          ['Risks', o.risks],
          ['Missing evidence', o.missingEvidence],
          ['Would change their mind', o.wouldChangeMyMind],
        ] as const
      ).map(
        ([t, xs]) =>
          xs.length > 0 && (
            <div key={t}>
              <h4>{t}</h4>
              <Bullets
                items={xs.map((x, i) => (
                  <Prose key={i} text={x} />
                ))}
              />
            </div>
          ),
      )}
      <p className="muted sm">
        Confidence {o.confidence}. {o.confidenceWhy}
      </p>
    </div>
  );
}

function Speaker({ id, children }: { id: string | null; children?: React.ReactNode }) {
  const { s } = useView();
  const p = id && !isBlind(s) ? s.profiles[id] : undefined;
  return (
    <header className="who">
      {p && <Portrait advisor={p} size={30} />}
      <span>
        <b>{sealedName(s, id)}</b> {children}
      </span>
    </header>
  );
}

function Output({ e }: { e: Extract<Entry, { kind: 'output' }> }) {
  const { s } = useView();
  switch (e.taskKind) {
    case 'analysis': {
      const o = e.output as A;
      return (
        <article className="turn">
          <Speaker id={e.task.advisorId}>
            <span className="muted">{o.recommendation ? 'favours' : 'abstains'}</span>{' '}
            {o.recommendation && <OptionMark s={s} id={o.recommendation} />}
          </Speaker>
          <p className="headline">{o.headline}</p>
          <p>
            <Prose text={o.summary} />
          </p>
          <details>
            <summary>{plural(o.arguments.length, 'argument')}, assumptions and risks</summary>
            <AnalysisDetail o={o} />
          </details>
        </article>
      );
    }
    case 'peer-review': {
      const o = e.output as TaskOutput<'peer-review'>;
      // Labels stay labels until the packets are opened; then each can be resolved for this reviewer.
      const packet = s.packets.find((p) => p.reviewerId === e.task.advisorId);
      const name = (l: string) => {
        const id = packet?.entries.find((x) => x.label === l)?.advisorId;
        return id ? `${advisorName(s, id)} (${l})` : l;
      };
      return (
        <article className="turn">
          <Speaker id={e.task.advisorId}>
            <span className="muted">
              reviewed {plural(o.reviews.length, 'answer')} without names
            </span>
          </Speaker>
          <p>Ranked {o.ranking.map(name).join(', then ')}.</p>
          <details>
            <summary>Strengths and gaps</summary>
            <ul className="stack s">
              {o.reviews.map((r) => (
                <li key={r.label}>
                  <b>{name(r.label)}</b>{' '}
                  <span className="muted sm num">
                    average{' '}
                    {(
                      REVIEW_CRITERIA.reduce((a, c) => a + r.scores[c], 0) / REVIEW_CRITERIA.length
                    ).toFixed(1)}{' '}
                    of 10
                  </span>
                  <br />
                  Strongest: {r.strongestPoint}
                  <br />
                  Gap: {r.biggestGap}
                  {r.factualConcern && (
                    <>
                      <br />
                      Factual concern: {r.factualConcern}
                    </>
                  )}
                </li>
              ))}
            </ul>
          </details>
        </article>
      );
    }
    case 'debate': {
      const o = e.output as TaskOutput<'debate'>;
      return (
        <article className="turn">
          <Speaker id={e.task.advisorId}>
            <span className="muted">
              {MOVES[o.move]}, round {e.task.round}
            </span>
          </Speaker>
          <blockquote className="answering">{o.respondsTo}</blockquote>
          <p>
            <Prose text={o.statement} />
            <Cites ids={o.evidenceIds} />
          </p>
          {o.concedes.length > 0 && <p className="muted sm">Concedes: {o.concedes.join(' ')}</p>}
          {o.changedBecause && (
            <p className="note copper">
              Changed position to <b>{optionLabel(s, o.position)}</b>.{' '}
              {cap(o.changedBecause.reason)}: {o.changedBecause.detail}
            </p>
          )}
          {o.evidenceNeeded && <p className="muted sm">Needs: {o.evidenceNeeded}</p>}
        </article>
      );
    }
    case 'red-team': {
      const o = e.output as TaskOutput<'red-team'>;
      return (
        <article className="turn">
          <header className="who">
            <span>
              <b>Red team</b>{' '}
              <span className="muted">
                attacks {o.target ? optionLabel(s, o.target) : 'the leading view'}
              </span>
            </span>
          </header>
          <p>
            <Prose text={o.summary} />
          </p>
          <details>
            <summary>{plural(o.failureScenarios.length, 'failure scenario')}</summary>
            <ul className="stack">
              {o.failureScenarios.map((f, i) => (
                <li key={i}>
                  <b>{f.title}</b>{' '}
                  <span className="muted sm">
                    {f.likelihood} likelihood, {f.impact} impact
                  </span>
                  <p>{f.story}</p>
                  <p className="muted sm">Watch for: {f.earlyWarning}</p>
                </li>
              ))}
            </ul>
          </details>
        </article>
      );
    }
    case 'research': {
      const o = e.output as TaskOutput<'research'>;
      return (
        <article className="turn">
          <header className="who">
            <span>
              <b>Research</b>{' '}
              <span className="muted">found {plural(o.findings.length, 'item')}</span>
            </span>
          </header>
          {o.searchNotes && <p>{o.searchNotes}</p>}
          {o.unanswered.length > 0 && (
            <details>
              <summary>{plural(o.unanswered.length, 'question')} left unanswered</summary>
              <Bullets items={o.unanswered} />
            </details>
          )}
        </article>
      );
    }
    case 'verify': {
      const o = e.output as TaskOutput<'verify'>;
      return (
        <article className="turn">
          <header className="who">
            <span>
              <b>Evidence check</b>{' '}
              <span className="muted">reviewed {plural(o.checks.length, 'item')}</span>
            </span>
          </header>
          <ul className="stack s">
            {o.checks
              .filter((c) => c.verdict !== 'supported')
              .map((c) => (
                <li key={c.evidenceId}>
                  <Cites ids={[c.evidenceId]} /> {cap(c.verdict)}: {c.note}
                </li>
              ))}
          </ul>
          {o.checks.every((c) => c.verdict === 'supported') && (
            <p>Every checked item supports the claim it is attached to.</p>
          )}
          {o.unsupportedClaims.length > 0 && (
            <details>
              <summary>{plural(o.unsupportedClaims.length, 'unsupported claim')}</summary>
              <Bullets items={o.unsupportedClaims} />
            </details>
          )}
        </article>
      );
    }
    case 'followup': {
      const o = e.output as TaskOutput<'followup'>;
      return (
        <article className="turn">
          <Speaker id={e.task.advisorId}>
            <span className="muted">answers</span>
          </Speaker>
          <p>
            <Prose text={o.answer} />
            <Cites ids={o.evidenceIds} />
          </p>
          {o.changesMyRecommendation && (
            <p className="note copper">Says this changes their recommendation.</p>
          )}
          {o.uncertainty && <p className="muted sm">Unsure about: {o.uncertainty}</p>}
        </article>
      );
    }
    default:
      return null;
  }
}

function Item({ e }: { e: Entry }) {
  const { s, readOnly, feed } = useView();
  const [busy, run] = useRun();
  switch (e.kind) {
    case 'phase':
      return (
        <h3 className="phase">
          <span>{e.text}</span>
          <time dateTime={e.at}>{time(e.at)}</time>
          {e.reason && <small>{e.reason}</small>}
        </h3>
      );
    case 'output':
      return <Output e={e} />;
    case 'user':
      return (
        <article className="turn mine">
          <header className="who">
            <b>You</b>
          </header>
          <p>{e.text}</p>
        </article>
      );
    case 'asked':
      return (
        <article className="turn mine">
          <header className="who">
            <span>
              <b>You</b> <span className="muted">to {advisorName(s, e.advisorId)}</span>
            </span>
          </header>
          <p>{e.text}</p>
        </article>
      );
    case 'evidence':
      return (
        <p className="aside">
          Added to evidence: <Cites ids={e.items.map((x) => x.id)} />
        </p>
      );
    case 'memory':
      return (
        <p className="aside">
          From your workspace memory: {e.entries.map((m) => m.title).join(', ')}.
        </p>
      );
    case 'issues':
      return e.issues.length ? (
        <article className="turn">
          <header className="who">
            <b>Where they disagree</b>
          </header>
          <ul className="stack">
            {e.issues.map((i) => (
              <li key={i.id}>
                <b>{i.question}</b>{' '}
                <Tag mood={i.materiality === 'high' ? 'copper' : undefined}>
                  {i.materiality} stakes
                </Tag>
                <Bullets
                  items={i.sides.map(
                    (x) =>
                      `${x.advisorIds.map((a) => advisorName(s, a)).join(', ')}: ${x.position}`,
                  )}
                />
              </li>
            ))}
          </ul>
        </article>
      ) : (
        <p className="aside">No disagreement worth debating was found.</p>
      );
    case 'concluded':
      return (
        <p className="aside">
          Debate on {e.issueId} ended <b>{e.status}</b>. {e.reason}
        </p>
      );
    case 'note':
      return <p className="note warn">{e.text}</p>;
    case 'failed': {
      const canRetry = !readOnly && !e.willRetry && s.tasks[e.task.id]?.status === 'failed';
      return (
        <div className="note bad">
          <p>
            <b>{e.task.advisorId ? sealedName(s, e.task.advisorId) : cap(e.task.kind)}</b> could not
            finish. {e.error}
            {e.willRetry ? ' It will be tried again.' : ''}
          </p>
          {canRetry && (
            <Button
              small
              busy={busy}
              onClick={() => run(() => feed.act({ type: 'retry', taskId: e.task.id }))}
            >
              Try again
            </Button>
          )}
        </div>
      );
    }
    case 'verdict':
      return (
        <article className="turn">
          <header className="who">
            <b>The chairman</b>
          </header>
          <p className="headline">{e.verdict.headline}</p>
        </article>
      );
  }
}

export function Transcript() {
  const { s, events } = useView();
  const entries = useMemo(() => transcript(events, s), [events, s]);
  const box = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const [behind, setBehind] = useState(false);
  const top = useRef(0);
  const last = entries.at(-1)?.seq;
  // Earlier entries can grow too, for example when the names are unsealed, so this runs on every event.
  useEffect(() => {
    const el = box.current;
    if (el && pinned.current) el.scrollTop = el.scrollHeight;
  }, [events.length]);
  useEffect(() => {
    if (!pinned.current) setBehind(true);
  }, [last]);
  const toEnd = () => {
    const el = box.current;
    if (el) el.scrollTop = el.scrollHeight;
  };
  return (
    <div className="log-wrap">
      <div
        className="log"
        ref={box}
        tabIndex={0}
        role="region"
        aria-label="Transcript"
        onScroll={(ev) => {
          const el = ev.currentTarget;
          // The browser moves the view down when text above it grows. Only scrolling up means "stay here".
          if (el.scrollHeight - el.scrollTop - el.clientHeight < 60) pinned.current = true;
          else if (el.scrollTop < top.current) pinned.current = false;
          top.current = el.scrollTop;
          if (pinned.current) setBehind(false);
        }}
      >
        {entries.map((e) => (
          <Item key={e.seq} e={e} />
        ))}
        {entries.length === 0 && (
          <p className="muted">The transcript starts when the first step runs.</p>
        )}
      </div>
      {behind && (
        <button type="button" className="btn small primary jump" onClick={toEnd}>
          New entries below
        </button>
      )}
    </div>
  );
}
