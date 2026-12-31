import {
  activeMs,
  isTerminal,
  optionLabel,
  PHASE_LABELS,
  usageTotals,
  waitingOn,
  type Criterion,
  type Intake,
} from '@hustings/core';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { duration, int, plural, time, stop } from '../lib/format.ts';
import { useKeys, useMedia, useStored } from '../lib/hooks.ts';
import { Button, Command, useRun } from '../ui/index.tsx';
import { Composer } from './composer.tsx';
import { CouncilPicker } from './council-picker.tsx';
import { IntakeForm } from './intake-form.tsx';
import { Transcript } from './log.tsx';
import { Roster } from './roster.tsx';
import { Stage } from './stage.tsx';
import { isBlind, lastSpeech, sealedName, speechText, useView } from './view.ts';

/** Says exactly what the session is waiting for, and what to do about it. */
function Waiting() {
  const { s, readOnly, feed } = useView();
  const [busy, run] = useRun();
  if (readOnly || isTerminal(s.phase)) return null;
  const resume = (
    <Button small busy={busy} onClick={() => run(() => feed.act({ type: 'resume' }))}>
      {s.phase === 'FAILED' ? 'Try again' : 'Resume'}
    </Button>
  );
  if (s.phase === 'PAUSED')
    return (
      <div className="note row apart">
        <span>Paused. Nothing runs until you resume.</span>
        {resume}
      </div>
    );
  if (s.phase === 'FAILED')
    return (
      <div className="note bad row apart" role="alert">
        <span>Stopped. {s.phaseLog.at(-1)?.reason}</span>
        {resume}
      </div>
    );
  const tasks = Object.values(s.tasks);
  const running = tasks.filter((t) => t.status === 'running');
  const pending = tasks.filter((t) => t.status === 'pending');
  if (s.config.executor === 'claude-code') {
    const since = running
      .map((t) => t.startedAt)
      .filter(Boolean)
      .sort()[0];
    return (
      <div className="note copper waiting">
        <p>
          {running.length ? (
            <>
              Claude Code took {plural(running.length, 'task')} at {time(since as string)}. If it
              has stopped, run this in Claude Code to carry on:
            </>
          ) : pending.length ? (
            <>
              <b>Waiting for Claude Code.</b> {plural(pending.length, 'task')} ready. This page
              cannot start it. Run this in Claude Code:
            </>
          ) : (
            <>This session is driven from Claude Code. To carry on, run:</>
          )}
        </p>
        <Command text={`/hustings resume ${s.id}`} />
      </div>
    );
  }
  if (!running.length && pending.length)
    return (
      <div className="note warn row apart">
        <span>
          {plural(pending.length, 'task')} queued, none running. If this does not change, check your
          provider in <Link to="/settings">Settings</Link>.
        </span>
        {resume}
      </div>
    );
  return null;
}

function Floor() {
  const { s } = useView();
  const speech = isBlind(s) ? null : lastSpeech(s);
  if (s.verdict)
    return (
      <div className="floor">
        <b>The chairman</b>
        <p>{s.verdict.headline}</p>
        <Link to="verdict" relative="path">
          Read the verdict
        </Link>
      </div>
    );
  if (isBlind(s))
    return (
      <div className="floor">
        <b>Names are sealed</b>
        <p>Each advisor is grading the others by letter, without knowing whose answer is whose.</p>
      </div>
    );
  if (!speech)
    return (
      <div className="floor">
        <b>{PHASE_LABELS[s.phase]}</b>
        <p>
          {s.council
            ? 'Nobody has spoken yet. Each advisor answers alone first.'
            : (s.intake?.statement ?? s.question)}
        </p>
      </div>
    );
  const text = speechText(speech);
  return (
    <div className="floor" key={speech.spec.id}>
      <b>{sealedName(s, speech.spec.advisorId)}</b>
      <p>{text.length > 230 ? `${text.slice(0, text.lastIndexOf(' ', 220))}...` : text}</p>
    </div>
  );
}

export default function Boardroom() {
  const view = useView();
  const { s, readOnly, feed, now, cursor } = view;
  const [busy, run] = useRun();
  const small = useMedia('(max-width: 768px)');
  const [mode, setMode] = useStored('room', 'table');
  const [to, setTo] = useState('note');
  const waiting = readOnly ? 'nothing' : waitingOn(s);
  useKeys({
    v: () => setMode(mode === 'table' ? 'text' : 'table'),
    m: () => document.querySelector<HTMLElement>('[data-composer]')?.focus(),
  });
  useEffect(() => {
    const on = (e: Event) => {
      setTo((e as CustomEvent<string>).detail);
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-composer]')?.focus());
    };
    addEventListener('hustings:ask', on);
    return () => removeEventListener('hustings:ask', on);
  }, []);

  if (waiting === 'intake-confirmation')
    return (
      <div className="page narrow">
        <p className="lede" style={{ marginBottom: 32 }}>
          This is what the council will be told. Correct anything that is wrong, then confirm.
        </p>
        <IntakeForm
          initial={s.intake as Intake}
          submitLabel="Confirm the decision"
          busy={busy}
          onSubmit={(intake) => run(() => feed.act({ type: 'confirm-intake', intake }))}
        />
      </div>
    );
  if (waiting === 'council-confirmation')
    return (
      <div className="page">
        <CouncilPicker
          key={s.lastSeq}
          s={s}
          busy={busy}
          onConfirm={(advisorIds: string[], criteria?: Criterion[]) =>
            run(() =>
              feed.act({ type: 'confirm-council', advisorIds, ...(criteria ? { criteria } : {}) }),
            )
          }
        />
      </div>
    );

  const text = small || mode === 'text';
  const usage = usageTotals(s);
  const ms = activeMs(s, now);
  const moved =
    s.verdict && s.scoreboard?.votes.leader && s.verdict.optionId !== s.scoreboard.votes.leader;
  return (
    <div className="room" data-text={text || undefined} data-replay={cursor !== null || undefined}>
      <div className="room-main">
        <Waiting />
        {text ? (
          <Roster />
        ) : (
          <div className="theatre">
            <Stage />
          </div>
        )}
        {!small && <Floor />}
        <div className="room-foot">
          {moved && (
            <p className="sm warn-text">
              The chairman recommends against the most-voted option,{' '}
              {stop(optionLabel(s, s.scoreboard?.votes.leader ?? null))} The verdict says why.
            </p>
          )}
          <div className="row apart">
            <p className="muted sm num">
              {ms > 0 && <>{duration(ms)} working. </>}
              {s.isExample ? (
                'Prepared answers; no model was called.'
              ) : (
                <>
                  {plural(usage.requests, 'request')}
                  {usage.retries > 0 && `, ${plural(usage.retries, 'retry', 'retries')}`}
                  {usage.inputTokens !== null &&
                    `, ${int(usage.inputTokens + (usage.outputTokens ?? 0))} tokens`}
                  {usage.requests > 0 && usage.inputTokens === null && ', tokens not reported'}
                  .{' '}
                </>
              )}
              {s.budgetHit && <> Budget reached: {stop(s.budgetHit.detail)}</>}
            </p>
            {!small && (
              <Button
                small
                look="quiet"
                onClick={() => setMode(mode === 'table' ? 'text' : 'table')}
              >
                {mode === 'table' ? 'Show as text' : 'Show the table'}
              </Button>
            )}
          </div>
        </div>
      </div>
      <aside className="room-side" aria-label="Discussion">
        <Transcript />
        <Composer to={to} setTo={setTo} />
      </aside>
    </div>
  );
}
