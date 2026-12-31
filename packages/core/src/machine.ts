import { blindPacket } from './blind.ts';
import type { EventInput, EventPayload, Phase } from './events.ts';
import type { Issue, SessionConfig, TaskSpec, Verdict } from './schema.ts';
import { capConfidence, confidenceCeiling, evidenceStrength } from './scoring.ts';
import {
  analyses,
  ballots,
  debateTurns,
  outputOf,
  scoreState,
  usageTotals,
  type IssueState,
  type SessionState,
  type TaskState,
} from './state.ts';

/**
 * The council workflow as a pure function: state in, next events out.
 * No I/O, no clock, no model calls. An empty result means "waiting" (see `waitingOn`).
 * Claude Code, API providers and recordings all drive this same function.
 */

const LIVE: Phase[] = [
  'CREATED',
  'INTAKE',
  'RESEARCHING',
  'ASSEMBLING',
  'INDEPENDENT_ANALYSIS',
  'PEER_REVIEW',
  'DISAGREEMENT_ANALYSIS',
  'DEBATING',
  'RED_TEAM',
  'VOTING',
  'VERIFYING',
  'SYNTHESIZING',
];
const forward: Partial<Record<Phase, Phase[]>> = {
  CREATED: ['INTAKE'],
  INTAKE: ['RESEARCHING', 'ASSEMBLING'],
  RESEARCHING: ['ASSEMBLING'],
  ASSEMBLING: ['INDEPENDENT_ANALYSIS', 'SYNTHESIZING'],
  INDEPENDENT_ANALYSIS: ['PEER_REVIEW', 'DISAGREEMENT_ANALYSIS', 'RED_TEAM', 'VOTING'],
  PEER_REVIEW: ['DISAGREEMENT_ANALYSIS', 'RED_TEAM', 'VOTING'],
  DISAGREEMENT_ANALYSIS: ['DEBATING', 'RED_TEAM', 'VOTING'],
  DEBATING: ['RED_TEAM', 'VOTING'],
  RED_TEAM: ['VOTING'],
  VOTING: ['VERIFYING', 'SYNTHESIZING'],
  VERIFYING: ['SYNTHESIZING'],
  SYNTHESIZING: ['COMPLETED'],
};

export function canTransition(from: Phase, to: Phase, resumePhase: Phase | null = null): boolean {
  if (LIVE.includes(from))
    return (
      to === 'PAUSED' || to === 'FAILED' || to === 'CANCELLED' || (forward[from] ?? []).includes(to)
    );
  if (from === 'PAUSED' || from === 'FAILED')
    return to === 'CANCELLED' || (resumePhase !== null && to === resumePhase);
  return false;
}

export function transition(s: SessionState, to: Phase, reason = ''): EventInput {
  if (!canTransition(s.phase, to, s.resumePhase))
    throw new Error(`Illegal transition ${s.phase} -> ${to}`);
  return {
    type: 'phase.changed',
    payload: {
      from: s.phase,
      to,
      reason: reason.length > 500 ? `${reason.slice(0, 497)}...` : reason,
    },
    key: `phase:${s.phaseLog.length}`,
  };
}

export interface MachineContext {
  /** Picks advisors. Injected because it needs the advisor library. */
  assemble(s: SessionState): EventPayload<'council.proposed'>;
  now(): number;
}

export type Waiting = 'intake-confirmation' | 'council-confirmation' | 'tasks' | 'nothing';
export function waitingOn(s: SessionState): Waiting {
  if (Object.values(s.tasks).some((t) => t.status === 'pending' || t.status === 'running'))
    return 'tasks';
  if (s.phase === 'INTAKE' && s.intake && !s.intakeConfirmed && s.config.gates.intake)
    return 'intake-confirmation';
  if (s.phase === 'ASSEMBLING' && s.council && !s.council.confirmed && s.config.gates.council)
    return 'council-confirmation';
  return 'nothing';
}

/* ---------------------------------------------------------------- budget */

/** `upcoming` is how many requests the next step would add, so a stage never starts if it cannot fit. */
export function budgetExceeded(
  s: SessionState,
  now: number,
  upcoming = 1,
): { limit: string; detail: string } | null {
  const u = usageTotals(s);
  const b = s.config.budget;
  // One request is always held back so the chairman can still write a verdict.
  const reserved = Object.values(s.tasks).filter(
    (t) => t.status === 'pending' || t.status === 'running',
  ).length;
  if (u.requests + reserved + upcoming > b.maxRequests - 1)
    return {
      limit: 'requests',
      detail: `${u.requests} of ${b.maxRequests} requests used, and the next step needs ${upcoming}`,
    };
  const tokens = (u.inputTokens ?? 0) + (u.outputTokens ?? 0);
  if (b.maxTokens !== null && tokens >= b.maxTokens)
    return { limit: 'tokens', detail: `${tokens} of ${b.maxTokens} tokens used` };
  const cost = u.reportedCostUsd ?? u.estimatedCostUsd ?? 0;
  if (b.maxCostUsd !== null && cost >= b.maxCostUsd && cost > 0)
    return { limit: 'cost', detail: `$${cost.toFixed(4)} of $${b.maxCostUsd} used` };
  if (b.maxMinutes !== null && s.config.executor !== 'recorded') {
    const minutes = activeMs(s, now) / 60_000;
    if (minutes >= b.maxMinutes)
      return { limit: 'time', detail: `${minutes.toFixed(1)} of ${b.maxMinutes} minutes used` };
  }
  return null;
}

/** Working time, excluding pauses and time spent waiting for the user at a gate. */
export function activeMs(s: SessionState, now: number): number {
  let total = 0;
  const log = s.phaseLog;
  log.forEach((p, i) => {
    if (
      ['CREATED', 'INTAKE', 'ASSEMBLING', 'PAUSED', 'FAILED', 'COMPLETED', 'CANCELLED'].includes(
        p.phase,
      )
    )
      return;
    const end = log[i + 1] ? Date.parse((log[i + 1] as { at: string }).at) : now;
    total += Math.max(0, end - Date.parse(p.at));
  });
  return total;
}

/* ---------------------------------------------------------------- estimate */

export interface Estimate {
  min: number;
  max: number;
  breakdown: { stage: string; min: number; max: number }[];
}
export function estimateRequests(
  c: Pick<SessionConfig, 'seats' | 'stages' | 'budget' | 'strategy'>,
  hasIntake = false,
): Estimate {
  const rows: Estimate['breakdown'] = [];
  const add = (stage: string, min: number, max: number) =>
    max > 0 && rows.push({ stage, min, max });
  add('Intake', hasIntake ? 0 : 1, hasIntake ? 0 : 1);
  if (c.stages.research) add('Research', 1, 1);
  if (c.strategy !== 'single') {
    add('Independent analysis', c.seats, c.seats);
    if (c.stages.peerReview) add('Blind peer review', c.seats, c.seats);
    if (c.stages.debate !== 'off') {
      const turns = c.budget.maxDebateRounds * c.budget.maxIssues * Math.min(MAX_SIDES, c.seats);
      if (c.stages.debate === 'on') add('Finding disagreements', 1, 1);
      add('Debate turns', 0, turns);
    }
    if (c.stages.redTeam) add('Red team', 1, 1);
  }
  if (c.stages.verify) add('Evidence check', 0, 1);
  add('Verdict', 1, 1);
  const total = (k: 'min' | 'max') => rows.reduce((a, r) => a + r[k], 0);
  return {
    min: Math.min(total('min'), c.budget.maxRequests),
    max: Math.min(total('max'), c.budget.maxRequests),
    breakdown: rows,
  };
}

/* ---------------------------------------------------------------- the step function */

const task = (spec: Partial<TaskSpec> & Pick<TaskSpec, 'id' | 'kind'>): EventInput => ({
  type: 'task.scheduled',
  payload: { task: { advisorId: null, issueId: null, round: 0, question: null, ...spec } },
  key: `sched:${spec.id}`,
});
const warn = (
  code: EventPayload<'warning.raised'>['code'],
  text: string,
  key: string,
): EventInput => ({
  type: 'warning.raised',
  payload: { code, text },
  key: `warn:${key}`,
});
const settled = (t: TaskState | undefined) => t?.status === 'done' || t?.status === 'failed';

export function step(s: SessionState, ctx: MachineContext): EventInput[] {
  const { stages } = s.config;
  const go = (to: Phase, reason = '') => [transition(s, to, reason)];
  const single = s.config.strategy === 'single';

  /** Optional stages are skipped, openly, once the budget is spent. */
  const spent = (upcoming = 1) => s.budgetHit ?? budgetExceeded(s, ctx.now(), upcoming);
  const skipForBudget = (to: Phase, upcoming = 1): EventInput[] | null => {
    const hit = spent(upcoming);
    if (!hit) return null;
    const out: EventInput[] = s.budgetHit
      ? []
      : [{ type: 'budget.reached', payload: hit, key: 'budget' }];
    return [
      ...out,
      warn(
        'stage-skipped',
        `${s.phase.toLowerCase().replaceAll('_', ' ')} was cut short: ${hit.detail}.`,
        `skip:${s.phase}`,
      ),
      transition(s, to, `Budget reached (${hit.limit})`),
    ];
  };
  const afterDebate: Phase = stages.redTeam ? 'RED_TEAM' : 'VOTING';

  switch (s.phase) {
    case 'CREATED':
      return go('INTAKE');

    case 'INTAKE': {
      if (!s.intake) {
        const t = s.tasks['intake'];
        if (!t) return [task({ id: 'intake', kind: 'intake' })];
        if (t.status === 'failed')
          return go('FAILED', `Could not structure the decision: ${t.error ?? 'unknown error'}`);
        const intake = outputOf(s, 'intake', 'intake');
        return intake ? [{ type: 'intake.completed', payload: { intake }, key: 'intake' }] : [];
      }
      if (!s.intakeConfirmed)
        return s.config.gates.intake
          ? []
          : [
              {
                type: 'intake.confirmed',
                payload: { intake: s.intake, by: 'auto' },
                key: 'intake-ok',
              },
            ];
      return go(stages.research ? 'RESEARCHING' : 'ASSEMBLING');
    }

    case 'RESEARCHING': {
      const t = s.tasks['research'];
      if (!t) return skipForBudget('ASSEMBLING') ?? [task({ id: 'research', kind: 'research' })];
      if (!settled(t)) return [];
      return [
        ...(t.status === 'failed'
          ? [
              warn(
                'research-failed',
                `Research did not complete (${(t.error ?? 'unknown error').slice(0, 400)}). The council worked without it.`,
                'research',
              ),
            ]
          : []),
        ...go('ASSEMBLING'),
      ];
    }

    case 'ASSEMBLING': {
      if (!s.council)
        return [
          { type: 'council.proposed', payload: ctx.assemble(s), key: `council:${s.lastSeq}` },
        ];
      if (!s.council.confirmed)
        return s.config.gates.council && !single
          ? []
          : [
              {
                type: 'council.confirmed',
                payload: { by: 'auto' },
                key: `council-ok:${s.lastSeq}`,
              },
            ];
      return go(single ? 'SYNTHESIZING' : 'INDEPENDENT_ANALYSIS');
    }

    case 'INDEPENDENT_ANALYSIS': {
      const seats = s.council?.seats ?? [];
      const missing = seats.filter((x) => !s.tasks[`analysis:${x.advisorId}`]);
      if (missing.length)
        return missing.map((x) =>
          task({ id: `analysis:${x.advisorId}`, kind: 'analysis', advisorId: x.advisorId }),
        );
      if (!seats.every((x) => settled(s.tasks[`analysis:${x.advisorId}`]))) return [];
      const done = analyses(s);
      const need = Math.max(2, Math.ceil(seats.length / 2));
      if (done.length < need)
        return go(
          'FAILED',
          `Only ${done.length} of ${seats.length} advisors answered; at least ${need} are needed.`,
        );
      const lost = seats.filter((x) => s.tasks[`analysis:${x.advisorId}`]?.status === 'failed');
      const votes = new Set(done.map((d) => d.output.recommendation));
      return [
        ...lost.map((x) =>
          warn(
            'advisor-missing',
            `${s.profiles[x.advisorId]?.name ?? x.advisorId} did not answer and holds no vote.`,
            `lost:${x.advisorId}`,
          ),
        ),
        ...(votes.size === 1 && done.length > 2 && !votes.has(null)
          ? [
              warn(
                'unanimous-start',
                'Every advisor started from the same recommendation. Agreement between simulated advisors is weak evidence; look hard at the red-team section.',
                'unanimous',
              ),
            ]
          : []),
        transition(
          s,
          stages.peerReview && done.length >= 3
            ? 'PEER_REVIEW'
            : stages.debate !== 'off'
              ? 'DISAGREEMENT_ANALYSIS'
              : afterDebate,
        ),
      ];
    }

    case 'PEER_REVIEW': {
      const next: Phase = stages.debate !== 'off' ? 'DISAGREEMENT_ANALYSIS' : afterDebate;
      const ids = analyses(s).map((a) => a.advisorId);
      const missing = ids.filter((id) => !s.tasks[`peer-review:${id}`]);
      if (missing.length === ids.length) {
        const skip = skipForBudget(next, ids.length);
        if (skip) return skip;
      }
      if (missing.length)
        return missing.map((id) =>
          task({ id: `peer-review:${id}`, kind: 'peer-review', advisorId: id }),
        );
      if (!ids.every((id) => settled(s.tasks[`peer-review:${id}`]))) return [];
      if (!s.peer)
        return [
          {
            type: 'reviews.unblinded',
            payload: { packets: ids.map((id) => blindPacket(s.config.seed, id, ids)) },
            key: 'unblind',
          },
        ];
      return [
        ...(s.peer.orderSensitivity.flag
          ? [warn('order-sensitivity', s.peer.orderSensitivity.note, 'order')]
          : []),
        ...go(next),
      ];
    }

    case 'DISAGREEMENT_ANALYSIS': {
      if (s.issues) {
        const debatable = selectIssues(s);
        if (!debatable.length) return go(afterDebate, 'No material disagreement to debate');
        return skipForBudget(afterDebate) ?? go('DEBATING');
      }
      const byVotes = issueFromVotes(s);
      if (stages.debate === 'if-split')
        return byVotes
          ? [
              {
                type: 'issues.identified',
                payload: { issues: [byVotes], commonGround: [], method: 'votes' },
                key: 'issues',
              },
            ]
          : go(
              afterDebate,
              'The council is not split, so a debate would add cost without information',
            );
      const t = s.tasks['disagreement'];
      if (!t)
        return skipForBudget(afterDebate) ?? [task({ id: 'disagreement', kind: 'disagreement' })];
      if (!settled(t)) return [];
      const out = outputOf(s, 'disagreement', 'disagreement');
      const seated = new Set(analyses(s).map((a) => a.advisorId));
      const issues = (out?.issues ?? (byVotes ? [byVotes] : []))
        .map((i) => ({
          ...i,
          sides: i.sides
            .map((x) => ({ ...x, advisorIds: x.advisorIds.filter((id) => seated.has(id)) }))
            .filter((x) => x.advisorIds.length),
        }))
        .filter((i) => i.sides.length >= 2);
      return [
        {
          type: 'issues.identified',
          payload: {
            issues,
            commonGround: out?.commonGround ?? [],
            method: out ? 'analyst' : 'votes',
          },
          key: 'issues',
        },
      ];
    }

    case 'DEBATING': {
      const issues = selectIssues(s);
      const out: EventInput[] = [];
      let waiting = false;
      let queued = 0;
      for (const issue of issues) {
        if (issue.status !== 'pending') continue;
        const turns = Object.values(s.tasks).filter(
          (t) => t.spec.kind === 'debate' && t.spec.issueId === issue.id,
        );
        const round = Math.max(0, ...turns.map((t) => t.spec.round));
        if (turns.some((t) => !settled(t))) {
          waiting = true;
          continue;
        }
        const end = round === 0 ? null : debateConclusion(s, issue, round);
        const next = speakers(issue, round + 1);
        const exhausted = end ? null : spent(queued + next.length);
        if (end)
          out.push({
            type: 'issue.concluded',
            payload: { issueId: issue.id, rounds: round, ...end },
            key: `concluded:${issue.id}`,
          });
        else if (exhausted)
          out.push({
            type: 'issue.concluded',
            payload: {
              issueId: issue.id,
              rounds: round,
              status: 'open',
              reason: `Stopped: ${exhausted.detail}.`,
            },
            key: `concluded:${issue.id}`,
          });
        else {
          queued += next.length;
          out.push(
            ...next.map((a) =>
              task({
                id: `debate:${issue.id}:r${round + 1}:${a}`,
                kind: 'debate',
                advisorId: a,
                issueId: issue.id,
                round: round + 1,
              }),
            ),
          );
        }
      }
      if (out.length || waiting) return out;
      return [...conformityWarnings(s), ...go(afterDebate)];
    }

    case 'RED_TEAM': {
      const t = s.tasks['red-team'];
      // Red-teaming is the last stage to be dropped: it runs even when the budget is spent, if a request remains.
      if (!t)
        return usageTotals(s).requests + 2 > s.config.budget.maxRequests
          ? (skipForBudget('VOTING') ?? go('VOTING'))
          : [task({ id: 'red-team', kind: 'red-team' })];
      if (!settled(t)) return [];
      return [
        ...(t.status === 'failed'
          ? [
              warn(
                'task-failed',
                'The red-team review failed, so this verdict was not adversarially tested.',
                'redteam',
              ),
            ]
          : []),
        ...go('VOTING'),
      ];
    }

    case 'VOTING': {
      if (!s.scoreboard) {
        const hard = new Set(s.intake?.constraints.filter((c) => c.hard).map((c) => c.id));
        const violations = (outputOf(s, 'red-team', 'red-team')?.constraintChecks ?? [])
          .filter((c) => c.verdict === 'violated' && hard.has(c.constraintId))
          .map(({ constraintId, optionId, reason }) => ({ constraintId, optionId, reason }));
        return [
          {
            type: 'votes.counted',
            payload: { ballots: ballots(s).length, violations },
            key: 'votes',
          },
        ];
      }
      return go(stages.verify && s.evidence.length ? 'VERIFYING' : 'SYNTHESIZING');
    }

    case 'VERIFYING': {
      const t = s.tasks['verify'];
      if (!t) return skipForBudget('SYNTHESIZING') ?? [task({ id: 'verify', kind: 'verify' })];
      if (!settled(t)) return [];
      return go(
        'SYNTHESIZING',
        t.status === 'failed' ? 'Evidence check failed; continuing without it' : '',
      );
    }

    case 'SYNTHESIZING': {
      if (s.verdict) return go('COMPLETED');
      const t = s.tasks['synthesis'];
      if (!t) return [task({ id: 'synthesis', kind: 'synthesis' })];
      if (t.status === 'failed')
        return go(
          'FAILED',
          `The chairman could not produce a verdict: ${t.error ?? 'unknown error'}`,
        );
      const raw = outputOf(s, 'synthesis', 'synthesis');
      return raw ? finalize(s, raw) : [];
    }

    default:
      return [];
  }
}

/** Applies the confidence ceiling and records it when the chairman overrules the vote. */
function finalize(s: SessionState, raw: Verdict): EventInput[] {
  const board = s.scoreboard;
  const ev = evidenceStrength(s.evidence);
  const open = (s.issues ?? []).filter(
    (i) => i.materiality === 'high' && i.status !== 'resolved',
  ).length;
  const ceiling = board
    ? confidenceCeiling(board, ev, open)
    : {
        level: ev.level === 'strong' ? ('medium' as const) : ('low' as const),
        reasons: ['A single answer has no independent check.'],
      };
  const confidence = capConfidence(raw.confidence, ceiling.level);
  const out: EventInput[] = [];
  if (confidence !== raw.confidence)
    out.push(
      warn(
        'confidence-capped',
        `The chairman claimed ${raw.confidence} confidence; the record supports at most ${ceiling.level}.`,
        'capped',
      ),
    );
  const top = board?.votes.leader;
  if (top && raw.optionId && raw.optionId !== top)
    out.push(
      warn(
        'overruled-majority',
        raw.overrulesMajorityBecause
          ? `The chairman overruled the vote: ${raw.overrulesMajorityBecause}`
          : 'The chairman recommends against the most-voted option and gave no reason.',
        'overruled',
      ),
    );
  out.push({
    type: 'verdict.finalized',
    payload: {
      verdict: { ...raw, confidence },
      claimedConfidence: raw.confidence,
      ceilingReasons: ceiling.reasons,
    },
    key: 'verdict',
  });
  return out;
}

/* ---------------------------------------------------------------- debate rules */

const RANK = { high: 0, medium: 1, low: 2 } as const;

/** Only material issues are worth the tokens. */
export function selectIssues(s: SessionState): IssueState[] {
  return [...(s.issues ?? [])]
    .filter((i) => i.materiality !== 'low')
    .sort((a, b) => RANK[a.materiality] - RANK[b.materiality])
    .slice(0, s.config.budget.maxDebateRounds > 0 ? s.config.budget.maxIssues : 0);
}

/** More voices than this per round stop being a debate. The largest sides speak; the rest keep their votes. */
const MAX_SIDES = 3;
/** One voice per side per round; sides with several members rotate. */
export function speakers(issue: Issue, round: number): string[] {
  const picked = new Set<string>();
  const sides = [...issue.sides].sort((a, b) => b.advisorIds.length - a.advisorIds.length);
  for (const side of sides.slice(0, MAX_SIDES)) {
    const pool = side.advisorIds.filter((a) => !picked.has(a));
    const a = pool[(round - 1) % Math.max(1, pool.length)];
    if (a) picked.add(a);
  }
  return [...picked];
}

export function debateConclusion(
  s: SessionState,
  issue: IssueState,
  round: number,
): { status: 'resolved' | 'narrowed' | 'open'; reason: string } | null {
  const all = debateTurns(s, issue.id);
  const now = all.filter((t) => t.round === round);
  if (!now.length) return { status: 'open', reason: 'No advisor could answer this round.' };
  const latest = new Map(all.map((t) => [t.advisorId, t.output.position]));
  const yielded = now.some((t) => t.output.move === 'withdraw' || t.output.move === 'revise');
  if (yielded && new Set(latest.values()).size === 1) {
    // Agreement between two speakers does not settle the matter for someone who never spoke.
    const agreed = [...latest.values()][0] ?? null;
    const members = new Set(issue.sides.flatMap((x) => x.advisorIds));
    const silent = ballots(s).filter(
      (b) =>
        members.has(b.advisorId) &&
        !latest.has(b.advisorId) &&
        b.vote !== null &&
        b.vote !== agreed,
    );
    if (!silent.length)
      return { status: 'resolved', reason: 'Everyone on both sides now holds the same position.' };
    return {
      status: 'narrowed',
      reason: `The speakers agree, but ${silent.map((b) => s.profiles[b.advisorId]?.name ?? b.advisorId).join(' and ')} still ${silent.length === 1 ? 'holds' : 'hold'} the other view.`,
    };
  }
  if (now.some((t) => t.output.move === 'withdraw'))
    return { status: 'resolved', reason: 'One side withdrew the contested claim.' };
  const narrowed = all.some((t) => t.output.concedes.length || t.output.move === 'revise');
  const status = narrowed ? 'narrowed' : 'open';
  if (round >= s.config.budget.maxDebateRounds)
    return { status, reason: 'Reached the round limit.' };
  const before = new Set([
    ...analyses(s).flatMap((a) => a.output.arguments.flatMap((x) => x.evidenceIds)),
    ...all.filter((t) => t.round < round).flatMap((t) => t.output.evidenceIds),
  ]);
  const fresh = now.some((t) => t.output.evidenceIds.some((e) => !before.has(e)));
  const moved = now.some((t) => t.output.move === 'revise' || t.output.concedes.length > 0);
  if (!fresh && !moved)
    return {
      status,
      reason: 'No new evidence and no movement; another round would repeat itself.',
    };
  return null;
}

/** With no analyst call, a split vote is itself the issue. */
export function issueFromVotes(s: SessionState): Issue | null {
  const groups = new Map<string, string[]>();
  for (const b of ballots(s, 'initial'))
    if (b.vote) groups.set(b.vote, [...(groups.get(b.vote) ?? []), b.advisorId]);
  if (groups.size < 2) return null;
  const label = (id: string) => s.intake?.options.find((o) => o.id === id)?.label ?? id;
  const top = [...groups.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 2);
  return {
    id: 'D1',
    kind: 'priority',
    materiality: 'high',
    question: `Which is the better choice: ${top.map(([id]) => label(id)).join(' or ')}?`,
    whyItMatters: 'The council split on the recommendation itself.',
    sides: top.map(([id, advisorIds]) => ({ position: `Choose "${label(id)}"`, advisorIds })),
  };
}

/** Flags advisors who moved to the leading view without naming what changed their mind. */
export function conformityWarnings(s: SessionState): EventInput[] {
  const initial = ballots(s, 'initial');
  const counts = new Map<string, number>();
  initial.forEach((b) => b.vote && counts.set(b.vote, (counts.get(b.vote) ?? 0) + 1));
  const max = Math.max(0, ...counts.values());
  return ballots(s).flatMap((b) => {
    const was = initial.find((x) => x.advisorId === b.advisorId)?.vote ?? null;
    if (b.vote === was || b.vote === null || counts.get(b.vote) !== max) return [];
    if (debateTurns(s).some((t) => t.advisorId === b.advisorId && t.output.changedBecause))
      return [];
    return [
      warn(
        'conformity-shift',
        `${s.profiles[b.advisorId]?.name ?? b.advisorId} moved to the leading view without naming a new fact or flaw.`,
        `conform:${b.advisorId}`,
      ),
    ];
  });
}

/** Convenience for previews: what the board would look like right now. */
export const previewScoreboard = scoreState;
