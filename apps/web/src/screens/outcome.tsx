import { OutcomeReview, reviewDue, targetMet, type OutcomeRecord } from '@hustings/core';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { api, invalidate, paths, useApi } from '../lib/api.ts';
import { cap, date, pct, today } from '../lib/format.ts';
import { useTitle } from '../lib/hooks.ts';
import {
  Bullets,
  Button,
  Check,
  Empty,
  LinesField,
  Load,
  NumberField,
  Section,
  SelectField,
  Tag,
  TextField,
  useDraft,
  useRun,
  useToast,
} from '../ui/index.tsx';
import '../styles/screens.css';

const CAUSES = [
  ['sound-reasoning', 'The reasoning was sound'],
  ['incorrect-assumption', 'An assumption was wrong'],
  ['execution-failure', 'It was carried out badly'],
  ['external-change', 'The world changed'],
  ['luck', 'Luck, good or bad'],
] as const;

function ReviewForm({ r, onDone }: { r: OutcomeRecord; onDone: () => void }) {
  const [d, patch] = useDraft<OutcomeReview>({
    actual: null,
    summary: '',
    processQuality: 'unclear',
    outcomeQuality: 'too-early',
    causes: [],
    failedAssumptions: [],
    lesson: '',
    nextReviewDate: null,
  });
  const [again, setAgain] = useState(false);
  const [error, setError] = useState('');
  const [busy, run] = useRun();
  const toast = useToast();
  const met = targetMet(r, d);
  const save = () => {
    const parsed = OutcomeReview.safeParse({
      ...d,
      nextReviewDate: again ? (d.nextReviewDate ?? today(90)) : null,
    });
    if (!parsed.success) return setError('Say what happened in a sentence or two.');
    void run(async () => {
      await api.reviewOutcome(r.sessionId, parsed.data);
      invalidate('/outcomes', '/workspaces/');
      toast(
        d.lesson || d.failedAssumptions.length
          ? 'Review saved. The lesson is now in your workspace memory.'
          : 'Review saved.',
      );
      onDone();
    });
  };
  return (
    <form
      className="formbox"
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <NumberField
        label={`${r.hypothesis.metric} now${r.hypothesis.unit ? ` (${r.hypothesis.unit})` : ''}`}
        hint={
          met === null
            ? 'Leave blank if you cannot measure it yet'
            : met
              ? 'Target met'
              : 'Target missed'
        }
        value={d.actual}
        onChange={(v) => patch({ actual: v })}
      />
      <TextField
        area
        label="What happened?"
        value={d.summary}
        error={error || undefined}
        onChange={(v) => {
          patch({ summary: v });
          setError('');
        }}
      />
      <div className="grid2">
        <SelectField
          label="How was the result?"
          value={d.outcomeQuality}
          onChange={(v) => patch({ outcomeQuality: v })}
          options={[
            ['good', 'Good'],
            ['mixed', 'Mixed'],
            ['bad', 'Bad'],
            ['too-early', 'Too early to say'],
          ]}
        />
        <SelectField
          label="Setting the result aside, how was the decision made?"
          value={d.processQuality}
          onChange={(v) => patch({ processQuality: v })}
          options={[
            ['good', 'Well, given what we knew'],
            ['poor', 'Badly'],
            ['unclear', 'Hard to say'],
          ]}
        />
      </div>
      <fieldset>
        <legend className="lab">What explains the result?</legend>
        {CAUSES.map(([k, l]) => (
          <Check
            key={k}
            label={l}
            checked={d.causes.includes(k)}
            onChange={(v) =>
              patch({ causes: v ? [...d.causes, k] : d.causes.filter((x) => x !== k) })
            }
          />
        ))}
      </fieldset>
      <LinesField
        label="Assumptions that turned out wrong"
        hint="One per line. Use the same words each time and the journal can spot repeats."
        value={d.failedAssumptions}
        onChange={(v) => patch({ failedAssumptions: v })}
      />
      <TextField
        area
        label="Lesson"
        hint="Future councils will be shown this"
        value={d.lesson}
        onChange={(v) => patch({ lesson: v })}
      />
      <Check label="Review it again later" checked={again} onChange={setAgain} />
      {again && (
        <TextField
          type="date"
          label="Next review"
          min={today(1)}
          value={d.nextReviewDate ?? today(90)}
          onChange={(v) => patch({ nextReviewDate: v || null })}
        />
      )}
      <div className="row">
        <Button type="submit" look="primary" busy={busy}>
          Save review
        </Button>
        <Button onClick={onDone}>Cancel</Button>
      </div>
    </form>
  );
}

function Record({ r }: { r: OutcomeRecord }) {
  useTitle(r.title);
  const [open, setOpen] = useState(false);
  const h = r.hypothesis;
  const last = r.reviews.findLast((x) => x.actual !== null);
  const next = reviewDue(r);
  const val = (x: number | null | undefined) =>
    x === null || x === undefined
      ? 'Not set'
      : `${x.toLocaleString()}${h.unit && (h.unit === '%' ? '%' : ` ${h.unit}`)}`;
  const met = last ? targetMet(r, last) : null;
  return (
    <div className="page narrow stack l">
      <header className="stack">
        <p>
          <Link to="/journal">Journal</Link>
        </p>
        <h1>{r.title}</h1>
        <p className="muted">
          Recorded {date(r.recordedAt)}.{' '}
          {next ? `Next review ${date(next)}.` : 'No further review planned.'}{' '}
          <Link to={`/s/${r.sessionId}/verdict`}>Read the verdict</Link>
        </p>
      </header>
      <Section title="What you expected">
        <dl className="dl">
          <dt>Recommended</dt>
          <dd>
            {r.recommendation.headline}{' '}
            <span className="muted sm">({r.recommendation.confidence} confidence)</span>
          </dd>
          <dt>You decided</dt>
          <dd>
            {h.actualDecision}{' '}
            <Tag>
              {
                { yes: 'Followed the advice', partly: 'Followed in part', no: 'Went another way' }[
                  h.followedRecommendation
                ]
              }
            </Tag>
          </dd>
          <dt>Expecting</dt>
          <dd>{h.expectedOutcome}</dd>
        </dl>
        <dl className="compare">
          <div>
            <dt>{h.metric}, at the start</dt>
            <dd className="num">{val(h.baseline)}</dd>
          </div>
          <div>
            <dt>Target</dt>
            <dd className="num">{val(h.target)}</dd>
          </div>
          <div>
            <dt>Actual</dt>
            <dd className="num">{last ? val(last.actual) : 'Not yet'}</dd>
          </div>
          <div>
            <dt>Your odds of hitting it</dt>
            <dd className="num">{h.forecast === null ? 'Not given' : pct(h.forecast)}</dd>
          </div>
        </dl>
        {met !== null && (
          <p>
            <Tag mood={met ? 'good' : 'bad'}>{met ? 'Target met' : 'Target missed'}</Tag>
          </p>
        )}
      </Section>
      <Section
        title="Reviews"
        aside={
          !open &&
          next !== null && (
            <Button small look="primary" onClick={() => setOpen(true)}>
              Review now
            </Button>
          )
        }
      >
        {open && <ReviewForm r={r} onDone={() => setOpen(false)} />}
        {r.reviews.length === 0 && !open && <p className="muted">None yet.</p>}
        <ol className="rows">
          {[...r.reviews].reverse().map((x) => (
            <li key={x.at} className="stack s" style={{ padding: '18px 0' }}>
              <h3>
                {date(x.at)}
                {x.actual !== null && <span className="num">: {val(x.actual)}</span>}
              </h3>
              <p>{x.summary}</p>
              <p className="muted sm">
                Result: {cap(x.outcomeQuality).toLowerCase()}. Process: {x.processQuality}.
                {x.causes.length > 0 &&
                  ` ${x.causes.map((c) => CAUSES.find(([k]) => k === c)?.[1]).join('. ')}.`}
              </p>
              {x.failedAssumptions.length > 0 && (
                <div>
                  <b className="sm">Wrong assumptions</b>
                  <Bullets items={x.failedAssumptions} />
                </div>
              )}
              {x.lesson && <p className="lede">{x.lesson}</p>}
            </li>
          ))}
        </ol>
      </Section>
    </div>
  );
}

export default function Outcome() {
  const { id } = useParams();
  const all = useApi<OutcomeRecord[]>(paths.outcomes());
  return (
    <Load of={all}>
      {(list) => {
        const r = list.find((x) => x.sessionId === id);
        return r ? (
          <Record r={r} />
        ) : (
          <div className="page">
            <Empty
              title="Nothing recorded for this decision"
              action={
                <Link className="btn" to={`/s/${id}/verdict`}>
                  Go to the verdict
                </Link>
              }
            >
              Record what you decided first.
            </Empty>
          </div>
        );
      }}
    </Load>
  );
}
