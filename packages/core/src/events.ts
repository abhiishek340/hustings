import { z } from 'zod';
import {
  AdvisorProfile,
  Criterion,
  EvidenceItem,
  Id,
  Intake,
  Issue,
  MemoryKind,
  Scenario,
  SessionConfig,
  Slug,
  TaskSpec,
  Usage,
  Verdict,
} from './schema.ts';

export const PHASES = [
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
  'COMPLETED',
  'PAUSED',
  'FAILED',
  'CANCELLED',
] as const;
export const Phase = z.enum(PHASES);
export type Phase = z.infer<typeof Phase>;

export const PHASE_LABELS: Record<Phase, string> = {
  CREATED: 'Created',
  INTAKE: 'Understanding the decision',
  RESEARCHING: 'Researching',
  ASSEMBLING: 'Assembling the council',
  INDEPENDENT_ANALYSIS: 'Independent analysis',
  PEER_REVIEW: 'Blind peer review',
  DISAGREEMENT_ANALYSIS: 'Finding disagreements',
  DEBATING: 'Targeted debate',
  RED_TEAM: 'Red team',
  VOTING: 'Counting votes',
  VERIFYING: 'Checking evidence',
  SYNTHESIZING: 'Writing the verdict',
  COMPLETED: 'Complete',
  PAUSED: 'Paused',
  FAILED: 'Failed',
  CANCELLED: 'Cancelled',
};

export const SeatSchema = z.object({
  advisorId: Slug,
  role: z.string().max(80),
  reason: z.string().max(500),
});
export type Seat = z.infer<typeof SeatSchema>;

export const WARNING_CODES = [
  'phantom-citation',
  'unanimous-start',
  'conformity-shift',
  'order-sensitivity',
  'research-failed',
  'advisor-missing',
  'stage-skipped',
  'confidence-capped',
  'overruled-majority',
  'task-failed',
  'quote-mismatch',
  'suspicious-source',
] as const;

export const CouncilGuidance = z.object({
  debateStrategy: z.string(),
  evidenceRequirements: z.array(z.string()),
  riskPriorities: z.array(z.string()),
  chairman: AdvisorProfile.nullable(),
});
export type CouncilGuidance = z.infer<typeof CouncilGuidance>;

const payloads = {
  'session.created': z.object({
    workspaceId: Id,
    title: z.string().min(1).max(200),
    question: z.string().min(1).max(8000),
    config: SessionConfig,
    isExample: z.boolean().default(false),
    parentId: Id.nullable().default(null),
  }),
  'phase.changed': z.object({ from: Phase, to: Phase, reason: z.string().max(500).default('') }),
  'memory.selected': z.object({
    entries: z.array(
      z.object({
        id: Id,
        kind: MemoryKind,
        title: z.string(),
        excerpt: z.string(),
        why: z.string(),
        evidenceId: z.string(),
      }),
    ),
  }),
  'intake.completed': z.object({ intake: Intake }),
  'intake.confirmed': z.object({ intake: Intake, by: z.enum(['user', 'auto']) }),
  'council.proposed': z.object({
    councilId: Slug.nullable(),
    councilName: z.string(),
    why: z.string(),
    seats: z.array(SeatSchema),
    criteria: z.array(Criterion),
    /** Full profile snapshots, so a replay never depends on later edits. */
    profiles: z.array(AdvisorProfile),
    /** What the council template asks its members to do. Absent in sessions recorded before it existed. */
    guidance: CouncilGuidance.nullish(),
  }),
  'council.confirmed': z.object({ by: z.enum(['user', 'auto']) }),
  'evidence.added': z.object({ item: EvidenceItem }),
  'task.scheduled': z.object({ task: TaskSpec }),
  'task.started': z.object({ taskId: Id, attempt: z.number().int(), executor: z.string().max(80) }),
  'task.completed': z.object({ taskId: Id, output: z.unknown(), usage: Usage }),
  'task.failed': z.object({
    taskId: Id,
    attempt: z.number().int(),
    error: z.string().max(2000),
    willRetry: z.boolean(),
    usage: Usage.nullable().default(null),
  }),
  'task.released': z.object({ taskId: Id, reason: z.string().max(300) }),
  'reviews.unblinded': z.object({
    packets: z.array(
      z.object({
        reviewerId: Slug,
        entries: z.array(z.object({ label: z.string(), advisorId: Slug })),
      }),
    ),
  }),
  'issues.identified': z.object({
    issues: z.array(Issue),
    commonGround: z.array(z.string()),
    method: z.enum(['analyst', 'votes']),
  }),
  'issue.concluded': z.object({
    issueId: z.string(),
    status: z.enum(['resolved', 'narrowed', 'open']),
    rounds: z.number().int(),
    reason: z.string(),
  }),
  'votes.counted': z.object({
    ballots: z.number().int(),
    violations: z.array(z.object({ constraintId: Slug, optionId: Slug, reason: z.string() })),
  }),
  'verdict.finalized': z.object({
    verdict: Verdict,
    claimedConfidence: z.enum(['low', 'medium', 'high']),
    ceilingReasons: z.array(z.string()),
  }),
  'warning.raised': z.object({ code: z.enum(WARNING_CODES), text: z.string().max(800) }),
  'budget.reached': z.object({ limit: z.string(), detail: z.string() }),
  'user.intervened': z.object({ text: z.string().min(1).max(3000) }),
  'scenario.saved': z.object({ scenario: Scenario }),
  'scenario.removed': z.object({ scenarioId: Id }),
} as const;

export type EventType = keyof typeof payloads;
export type EventPayload<T extends EventType> = z.infer<(typeof payloads)[T]>;
export type EventInput = {
  [T in EventType]: { type: T; payload: EventPayload<T>; key?: string };
}[EventType];
export type SessionEvent = EventInput & { sessionId: string; seq: number; at: string };

export const EVENT_TYPES = Object.keys(payloads) as EventType[];

const Envelope = z.object({
  sessionId: Id,
  seq: z.number().int().positive(),
  at: z.iso.datetime(),
  type: z.enum(EVENT_TYPES as [EventType, ...EventType[]]),
  payload: z.unknown(),
  key: z.string().max(200).optional(),
});

export function parseEvent(raw: unknown): SessionEvent {
  const env = Envelope.parse(raw);
  return { ...env, payload: payloads[env.type].parse(env.payload) } as SessionEvent;
}
export function parseEventInput(input: EventInput): EventInput {
  return { ...input, payload: payloads[input.type].parse(input.payload) } as EventInput;
}
