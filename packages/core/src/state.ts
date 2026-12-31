import { summarizePeerReviews, type BlindPacket, type PeerSummary } from './blind.ts';
import type { CouncilGuidance, EventPayload, Phase, Seat, SessionEvent } from './events.ts';
import type {
  AdvisorProfile,
  Criterion,
  EvidenceItem,
  Intake,
  Issue,
  Level,
  Scenario,
  SessionConfig,
  TaskKind,
  TaskOutput,
  TaskSpec,
  Usage,
  Verdict,
} from './schema.ts';
import { computeScoreboard, type Ballot, type Scoreboard } from './scoring.ts';

/** Session state is a pure fold over its event log. The UI, CLI, reports and replay all use this. */

export interface TaskState {
  spec: TaskSpec;
  status: 'pending' | 'running' | 'done' | 'failed';
  attempts: number;
  output: unknown;
  usage: Usage[];
  error: string | null;
  executor: string | null;
  scheduledSeq: number;
  startedAt: string | null;
  finishedAt: string | null;
  finishedSeq: number | null;
}

export interface IssueState extends Issue {
  status: 'pending' | 'resolved' | 'narrowed' | 'open';
  rounds: number;
  conclusion: string | null;
}

export interface SessionState {
  id: string;
  workspaceId: string;
  title: string;
  question: string;
  config: SessionConfig;
  isExample: boolean;
  parentId: string | null;
  createdAt: string;
  updatedAt: string;
  lastSeq: number;
  phase: Phase;
  /** Where to return to after PAUSED or FAILED. */
  resumePhase: Phase | null;
  phaseLog: { phase: Phase; at: string; seq: number; reason: string }[];
  intake: Intake | null;
  intakeConfirmed: 'user' | 'auto' | null;
  council: {
    councilId: string | null;
    name: string;
    why: string;
    seats: Seat[];
    criteria: Criterion[];
    confirmed: 'user' | 'auto' | null;
    guidance: CouncilGuidance | null;
  } | null;
  profiles: Record<string, AdvisorProfile>;
  memory: EventPayload<'memory.selected'>['entries'];
  evidence: EvidenceItem[];
  tasks: Record<string, TaskState>;
  packets: BlindPacket[];
  peer: PeerSummary | null;
  issues: IssueState[] | null;
  commonGround: string[];
  violations: EventPayload<'votes.counted'>['violations'];
  scoreboard: Scoreboard | null;
  verdict: Verdict | null;
  claimedConfidence: Level | null;
  ceilingReasons: string[];
  warnings: { code: string; text: string; seq: number }[];
  budgetHit: { limit: string; detail: string } | null;
  interventions: { text: string; at: string; seq: number }[];
  scenarios: Scenario[];
}

export function reduce(state: SessionState | null, e: SessionEvent): SessionState {
  if (e.type === 'session.created') {
    const p = e.payload;
    return {
      id: e.sessionId,
      workspaceId: p.workspaceId,
      title: p.title,
      question: p.question,
      config: p.config,
      isExample: p.isExample,
      parentId: p.parentId,
      createdAt: e.at,
      updatedAt: e.at,
      lastSeq: e.seq,
      phase: 'CREATED',
      resumePhase: null,
      phaseLog: [{ phase: 'CREATED', at: e.at, seq: e.seq, reason: '' }],
      intake: null,
      intakeConfirmed: null,
      council: null,
      profiles: {},
      memory: [],
      evidence: [],
      tasks: {},
      packets: [],
      peer: null,
      issues: null,
      commonGround: [],
      violations: [],
      scoreboard: null,
      verdict: null,
      claimedConfidence: null,
      ceilingReasons: [],
      warnings: [],
      budgetHit: null,
      interventions: [],
      scenarios: [],
    };
  }
  if (!state) throw new Error('Event log must begin with session.created');
  if (e.seq <= state.lastSeq) return state; // duplicate delivery
  const s: SessionState = { ...state, lastSeq: e.seq, updatedAt: e.at };
  const patch = (id: string, change: (t: TaskState) => Partial<TaskState>) => {
    const t = s.tasks[id];
    if (t) s.tasks = { ...s.tasks, [id]: { ...t, ...change(t) } };
  };
  switch (e.type) {
    case 'phase.changed':
      s.phase = e.payload.to;
      s.resumePhase =
        e.payload.to === 'PAUSED' || e.payload.to === 'FAILED' ? e.payload.from : null;
      s.phaseLog = [
        ...s.phaseLog,
        { phase: e.payload.to, at: e.at, seq: e.seq, reason: e.payload.reason },
      ];
      break;
    case 'memory.selected':
      s.memory = [...s.memory, ...e.payload.entries];
      break;
    case 'intake.completed':
      s.intake = e.payload.intake;
      break;
    case 'intake.confirmed':
      s.intake = e.payload.intake;
      s.intakeConfirmed = e.payload.by;
      break;
    case 'council.proposed':
      s.council = {
        councilId: e.payload.councilId,
        name: e.payload.councilName,
        why: e.payload.why,
        seats: e.payload.seats,
        criteria: e.payload.criteria,
        confirmed: null,
        guidance: e.payload.guidance ?? null,
      };
      s.profiles = Object.fromEntries(e.payload.profiles.map((p) => [p.id, p]));
      break;
    case 'council.confirmed':
      if (s.council) s.council = { ...s.council, confirmed: e.payload.by };
      break;
    case 'evidence.added':
      if (!s.evidence.some((x) => x.id === e.payload.item.id))
        s.evidence = [...s.evidence, e.payload.item];
      break;
    case 'task.scheduled':
      if (!s.tasks[e.payload.task.id])
        s.tasks = {
          ...s.tasks,
          [e.payload.task.id]: {
            spec: e.payload.task,
            status: 'pending',
            attempts: 0,
            output: null,
            usage: [],
            error: null,
            executor: null,
            scheduledSeq: e.seq,
            startedAt: null,
            finishedAt: null,
            finishedSeq: null,
          },
        };
      break;
    case 'task.started':
      patch(e.payload.taskId, () => ({
        status: 'running',
        attempts: e.payload.attempt,
        startedAt: e.at,
        executor: e.payload.executor,
      }));
      break;
    case 'task.completed':
      patch(e.payload.taskId, (t) =>
        t.status === 'done'
          ? {}
          : {
              status: 'done',
              output: e.payload.output,
              usage: [...t.usage, e.payload.usage],
              error: null,
              finishedAt: e.at,
              finishedSeq: e.seq,
            },
      );
      break;
    case 'task.failed':
      patch(e.payload.taskId, (t) => ({
        status: e.payload.willRetry ? 'pending' : 'failed',
        error: e.payload.error,
        usage: e.payload.usage ? [...t.usage, e.payload.usage] : t.usage,
        finishedAt: e.payload.willRetry ? null : e.at,
        finishedSeq: e.payload.willRetry ? null : e.seq,
      }));
      break;
    case 'task.released':
      patch(e.payload.taskId, (t) =>
        t.status === 'running' || t.status === 'failed'
          ? { status: 'pending', startedAt: null, finishedAt: null, finishedSeq: null }
          : {},
      );
      break;
    case 'reviews.unblinded':
      s.packets = e.payload.packets;
      s.peer = summarizePeerReviews(
        s.packets.flatMap((packet) => {
          const review = outputOf(s, `peer-review:${packet.reviewerId}`, 'peer-review');
          return review ? [{ packet, review }] : [];
        }),
      );
      break;
    case 'issues.identified':
      s.issues = e.payload.issues.map((i) => ({
        ...i,
        status: 'pending',
        rounds: 0,
        conclusion: null,
      }));
      s.commonGround = e.payload.commonGround;
      break;
    case 'issue.concluded':
      s.issues = (s.issues ?? []).map((i) =>
        i.id === e.payload.issueId
          ? {
              ...i,
              status: e.payload.status,
              rounds: e.payload.rounds,
              conclusion: e.payload.reason,
            }
          : i,
      );
      break;
    case 'votes.counted':
      s.violations = e.payload.violations;
      s.scoreboard = scoreState(s);
      break;
    case 'verdict.finalized':
      s.verdict = e.payload.verdict;
      s.claimedConfidence = e.payload.claimedConfidence;
      s.ceilingReasons = e.payload.ceilingReasons;
      break;
    case 'warning.raised':
      s.warnings = [...s.warnings, { ...e.payload, seq: e.seq }];
      break;
    case 'budget.reached':
      s.budgetHit = e.payload;
      break;
    case 'user.intervened':
      s.interventions = [...s.interventions, { text: e.payload.text, at: e.at, seq: e.seq }];
      break;
    case 'scenario.saved':
      s.scenarios = [
        ...s.scenarios.filter((x) => x.id !== e.payload.scenario.id),
        e.payload.scenario,
      ];
      break;
    case 'scenario.removed':
      s.scenarios = s.scenarios.filter((x) => x.id !== e.payload.scenarioId);
      break;
  }
  return s;
}

export function fold(events: readonly SessionEvent[]): SessionState {
  const s = events.reduce<SessionState | null>(reduce, null);
  if (!s) throw new Error('Cannot fold an empty event log');
  return s;
}

/* ---------------------------------------------------------------- selectors */

export function outputOf<K extends TaskKind>(
  s: SessionState,
  taskId: string,
  _kind: K,
): TaskOutput<K> | null {
  const t = s.tasks[taskId];
  return t?.status === 'done' ? (t.output as TaskOutput<K>) : null;
}

export const tasksOf = (s: SessionState, kind: TaskKind): TaskState[] =>
  Object.values(s.tasks)
    .filter((t) => t.spec.kind === kind)
    .sort((a, b) => a.scheduledSeq - b.scheduledSeq);

export interface AnalysisRow {
  advisorId: string;
  output: TaskOutput<'analysis'>;
  seq: number;
}
export const analyses = (s: SessionState): AnalysisRow[] =>
  tasksOf(s, 'analysis')
    .filter((t) => t.status === 'done')
    .map((t) => ({
      advisorId: t.spec.advisorId as string,
      output: t.output as TaskOutput<'analysis'>,
      seq: t.finishedSeq ?? 0,
    }));

export interface DebateRow {
  advisorId: string;
  issueId: string;
  round: number;
  output: TaskOutput<'debate'>;
  seq: number;
}
export const debateTurns = (s: SessionState, issueId?: string): DebateRow[] =>
  tasksOf(s, 'debate')
    .filter((t) => t.status === 'done' && (!issueId || t.spec.issueId === issueId))
    .map((t) => ({
      advisorId: t.spec.advisorId as string,
      issueId: t.spec.issueId as string,
      round: t.spec.round,
      output: t.output as TaskOutput<'debate'>,
      seq: t.finishedSeq ?? 0,
    }))
    .sort((a, b) => a.round - b.round || a.seq - b.seq);

export interface Position {
  advisorId: string;
  initial: string | null;
  current: string | null;
  changed: boolean;
  changeReason: string | null;
}

/** Initial ballots come from independent analysis; the debate may revise them, visibly. */
export function ballots(s: SessionState, when: 'initial' | 'final' = 'final'): Ballot[] {
  return analyses(s).map(({ advisorId, output }) => {
    let vote = output.recommendation;
    let scores = output.optionScores;
    if (when === 'final')
      for (const t of debateTurns(s).filter((t) => t.advisorId === advisorId)) {
        vote = t.output.position;
        if (t.output.optionScores.length)
          scores = scores.map((row) => {
            const next = t.output.optionScores.find((x) => x.optionId === row.optionId);
            return next ? { ...row, scores: { ...row.scores, ...next.scores } } : row;
          });
      }
    return { advisorId, vote, scores };
  });
}

export function positions(s: SessionState): Position[] {
  const final = ballots(s);
  return ballots(s, 'initial').map((b) => {
    const current = final.find((f) => f.advisorId === b.advisorId)?.vote ?? null;
    const change = debateTurns(s)
      .filter((t) => t.advisorId === b.advisorId && t.output.changedBecause)
      .at(-1);
    return {
      advisorId: b.advisorId,
      initial: b.vote,
      current,
      changed: current !== b.vote,
      changeReason: change?.output.changedBecause?.detail ?? null,
    };
  });
}

export function scoreState(s: SessionState): Scoreboard | null {
  if (!s.intake || !s.council || !s.council.criteria.length) return null;
  const b = ballots(s);
  if (!b.length) return null;
  return computeScoreboard({
    optionIds: s.intake.options.map((o) => o.id),
    criteria: s.council.criteria,
    ballots: b,
    violations: s.violations,
    seed: s.config.seed,
  });
}

export interface UsageTotals {
  requests: number;
  retries: number;
  inputTokens: number | null;
  outputTokens: number | null;
  estimatedCostUsd: number | null;
  reportedCostUsd: number | null;
  durationMs: number | null;
  /** Requests whose executor did not report token counts. */
  unmetered: number;
  byModel: Record<string, { requests: number; inputTokens: number; outputTokens: number }>;
}
export function usageTotals(s: SessionState): UsageTotals {
  const all = Object.values(s.tasks).flatMap((t) => t.usage);
  const sum = (
    k: 'inputTokens' | 'outputTokens' | 'estimatedCostUsd' | 'reportedCostUsd' | 'durationMs',
  ) => {
    const xs = all.map((u) => u[k]).filter((x): x is number => x !== null);
    return xs.length ? xs.reduce((a, b) => a + b, 0) : null;
  };
  const byModel: UsageTotals['byModel'] = {};
  for (const u of all) {
    const key = [u.provider ?? 'unknown', u.model ?? 'unknown model'].join(' / ');
    const m = (byModel[key] ??= { requests: 0, inputTokens: 0, outputTokens: 0 });
    m.requests++;
    m.inputTokens += u.inputTokens ?? 0;
    m.outputTokens += u.outputTokens ?? 0;
  }
  return {
    requests: all.length,
    retries: Object.values(s.tasks).reduce((a, t) => a + Math.max(0, t.attempts - 1), 0),
    inputTokens: sum('inputTokens'),
    outputTokens: sum('outputTokens'),
    estimatedCostUsd: sum('estimatedCostUsd'),
    reportedCostUsd: sum('reportedCostUsd'),
    durationMs: sum('durationMs'),
    unmetered: all.filter((u) => u.inputTokens === null).length,
    byModel,
  };
}

export const optionLabel = (s: SessionState, id: string | null): string =>
  id === null ? 'Abstained' : (s.intake?.options.find((o) => o.id === id)?.label ?? id);
export const advisorName = (s: SessionState, id: string | null): string =>
  id === null ? 'Council' : (s.profiles[id]?.name ?? id);
export const isTerminal = (p: Phase): boolean => p === 'COMPLETED' || p === 'CANCELLED';
