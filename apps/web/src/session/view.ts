import {
  advisorName,
  analyses,
  ballots,
  debateTurns,
  positions,
  type AdvisorProfile,
  type SessionEvent,
  type SessionState,
  type TaskKind,
  type TaskOutput,
  type TaskState,
} from '@hustings/core';
import { createContext, use } from 'react';
import type { SessionFeed } from '../lib/session.ts';

/** Presentation helpers over core state. Nothing here computes a result; it only decides what to show. */

export interface SessionView {
  s: SessionState;
  events: SessionEvent[];
  feed: SessionFeed;
  /** Non-null while replaying: the position in the log. */
  cursor: number | null;
  readOnly: boolean;
  /** Reference time for elapsed displays: the clock when live, the recorded moment otherwise. */
  now: number;
  cite: (id: string) => void;
  openAdvisor: (id: string) => void;
}
export const SessionCtx = createContext<SessionView | null>(null);
export function useView(): SessionView {
  const v = use(SessionCtx);
  if (!v) throw new Error('useView needs a session');
  return v;
}

export const optionIndex = (s: SessionState, id: string | null): number =>
  s.intake?.options.findIndex((o) => o.id === id) ?? -1;
export const optionColor = (s: SessionState, id: string | null): string => {
  const i = optionIndex(s, id);
  return i < 0 ? 'var(--ink-3)' : `var(--cat-${(i % 6) + 1})`;
};

/** Identities stay sealed from the first review task until the labels are opened. */
export const isBlind = (s: SessionState): boolean => s.phase === 'PEER_REVIEW' && !s.peer;
export const sealedName = (s: SessionState, id: string | null): string => {
  if (id && isBlind(s))
    return `Seat ${(s.council?.seats.findIndex((x) => x.advisorId === id) ?? 0) + 1}`;
  return advisorName(s, id);
};

export type SeatState = 'waiting' | 'thinking' | 'speaking' | 'spoken' | 'voted' | 'failed';
export const SEAT_TEXT: Record<SeatState, string> = {
  waiting: 'Waiting',
  thinking: 'Thinking',
  speaking: 'Has the floor',
  spoken: 'Has spoken',
  voted: 'Voted',
  failed: 'No answer',
};

export const TASK_TEXT: Record<TaskKind, string> = {
  intake: 'Structuring the decision',
  research: 'Researching',
  analysis: 'Thinking alone',
  'peer-review': 'Reviewing blind',
  disagreement: 'Finding disagreements',
  debate: 'Preparing a reply',
  'red-team': 'Attacking the leading option',
  verify: 'Checking evidence',
  synthesis: 'Writing the verdict',
  followup: 'Answering a question',
};

const SPEECH: TaskKind[] = ['analysis', 'debate', 'followup'];
export function lastSpeech(s: SessionState): TaskState | null {
  return Object.values(s.tasks)
    .filter((t) => t.status === 'done' && SPEECH.includes(t.spec.kind))
    .reduce<TaskState | null>(
      (a, t) => (!a || (t.finishedSeq ?? 0) > (a.finishedSeq ?? 0) ? t : a),
      null,
    );
}
export function speechText(t: TaskState): string {
  if (t.spec.kind === 'analysis') return (t.output as TaskOutput<'analysis'>).headline;
  if (t.spec.kind === 'debate') return (t.output as TaskOutput<'debate'>).statement;
  return (t.output as TaskOutput<'followup'>).answer;
}

export interface SeatView {
  advisorId: string;
  profile: AdvisorProfile | null;
  name: string;
  role: string;
  reason: string;
  state: SeatState;
  /** What the seat is actually doing, from its running task. */
  detail: string;
  initial: string | null;
  vote: string | null;
  hasBallot: boolean;
  changed: boolean;
  changeReason: string | null;
}
export function seatViews(s: SessionState): SeatView[] {
  const pos = positions(s);
  const speech = lastSpeech(s);
  const speakingPhase =
    ['INDEPENDENT_ANALYSIS', 'DEBATING'].includes(s.phase) ||
    (s.phase === 'COMPLETED' && speech?.spec.kind === 'followup');
  return (s.council?.seats ?? []).map((seat) => {
    const mine = Object.values(s.tasks).filter((t) => t.spec.advisorId === seat.advisorId);
    const running = mine.find((t) => t.status === 'running');
    const p = pos.find((x) => x.advisorId === seat.advisorId);
    const failed = s.tasks[`analysis:${seat.advisorId}`]?.status === 'failed';
    const state: SeatState = running
      ? 'thinking'
      : failed
        ? 'failed'
        : speakingPhase && speech?.spec.advisorId === seat.advisorId
          ? 'speaking'
          : s.scoreboard && p
            ? 'voted'
            : p
              ? 'spoken'
              : 'waiting';
    return {
      advisorId: seat.advisorId,
      profile: s.profiles[seat.advisorId] ?? null,
      name: sealedName(s, seat.advisorId),
      role: seat.role,
      reason: seat.reason,
      state,
      detail: running ? TASK_TEXT[running.spec.kind] : SEAT_TEXT[state],
      initial: p?.initial ?? null,
      vote: p?.current ?? null,
      hasBallot: Boolean(p),
      changed: p?.changed ?? false,
      changeReason: p?.changeReason ?? null,
    };
  });
}

/** Work that belongs to nobody at the table: intake, research, synthesis and so on. */
export const councilTask = (s: SessionState): TaskState | null =>
  Object.values(s.tasks).find((t) => t.status === 'running' && t.spec.advisorId === null) ?? null;

/** The issue on the table: the one being debated now, or the last one touched. */
export function activeIssue(s: SessionState): string | null {
  const debates = Object.values(s.tasks).filter((t) => t.spec.kind === 'debate');
  const open = debates.find((t) => t.status === 'pending' || t.status === 'running');
  return (open ?? debates.at(-1))?.spec.issueId ?? null;
}

export const hasArguments = (s: SessionState): boolean => analyses(s).length > 0;
export const currentBallots = ballots;
export const turnsFor = debateTurns;
