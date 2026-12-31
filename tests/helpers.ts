import {
  AdvisorProfile,
  DEFAULT_CRITERIA,
  DEPTHS,
  Intake,
  REVIEW_CRITERIA,
  blindPacket,
  analyses,
  runScripted,
  type EventInput,
  type SessionConfig,
  type SessionEvent,
  type SessionState,
  type TaskSpec,
  type MachineContext,
} from '../packages/core/src/index.ts';

export const profile = (id: string, over: Partial<AdvisorProfile> = {}): AdvisorProfile =>
  AdvisorProfile.parse({
    id,
    version: 1,
    kind: 'archetype',
    name: id.replaceAll('-', ' '),
    title: `Title of ${id}`,
    domains: ['strategy'],
    summary: 'A test advisor.',
    principles: ['one', 'two', 'three'].map((text) => ({ text, basis: 'interpretation' })),
    mentalModels: [
      { name: 'a', use: 'b' },
      { name: 'c', use: 'd' },
    ],
    heuristics: ['x', 'y', 'z'],
    diagnosticQuestions: ['q1', 'q2', 'q3'],
    preferredEvidence: ['data'],
    riskTolerance: 'moderate',
    timeHorizon: 'quarters',
    limitations: ['l'],
    blindSpots: ['b'],
    defaultAssumptions: ['d'],
    disagreements: [{ with: 'someone', about: 'something' }],
    useWhen: ['often'],
    avoidWhen: ['rarely'],
    stance: 'analyst',
    visual: { emblem: 'compass', tone: 'copper', monogram: 'T' },
    lastReviewed: '2026-12-01',
    testScenarios: [{ decision: 'd', shouldRaise: ['r'] }],
    ...over,
  });

export const intake = (over: Record<string, unknown> = {}): Intake =>
  Intake.parse({
    statement: 'Should we raise the price?',
    situation: 'A small SaaS.',
    options: [
      { id: 'raise', label: 'Raise it' },
      { id: 'hold', label: 'Hold' },
    ],
    constraints: [{ id: 'cash', text: 'Keep six months of runway', hard: true }],
    reversibility: 'reversible',
    stakes: 'medium',
    nature: 'financial',
    ...over,
  });

export const config = (over: Partial<SessionConfig> = {}): SessionConfig => ({
  ...DEPTHS.standard,
  depth: 'standard',
  executor: 'recorded',
  strategy: 'council',
  concurrency: 3,
  maxAttempts: 2,
  taskTimeoutMs: 60_000,
  gates: { intake: false, council: false },
  councilId: null,
  seed: 'seed',
  ...over,
});

export const row = (optionId: string, n: number | null) => ({
  optionId,
  scores: Object.fromEntries(
    DEFAULT_CRITERIA.map((c) => [c.id, n === null ? null : c.direction === 'cost' ? 10 - n : n]),
  ),
});

export const analysis = (
  vote: string | null,
  scores: Record<string, number | null>,
  over: Record<string, unknown> = {},
) => ({
  recommendation: vote,
  headline: 'View',
  summary: 'Because.',
  arguments: [
    {
      claim: 'c',
      stance: 'supports',
      optionId: vote ?? 'raise',
      evidenceIds: [],
      label: 'opinion',
    },
  ],
  wouldChangeMyMind: ['data'],
  optionScores: Object.entries(scores).map(([k, v]) => row(k, v)),
  confidence: 'medium',
  confidenceWhy: 'ok',
  ...over,
});
export const verdict = (over: Record<string, unknown> = {}) => ({
  kind: 'recommend',
  optionId: 'raise',
  headline: 'Raise it',
  executiveSummary: 'Do it.',
  reasons: [{ text: 'r', evidenceIds: [], label: 'opinion' }],
  strongestCounterargument: { text: 'c', response: 'r' },
  plan: { day7: [], day30: [], day60: [], day90: [] },
  reviewInDays: 30,
  confidence: 'high',
  confidenceWhy: 'sure',
  ...over,
});
export const redTeam = (over: Record<string, unknown> = {}) => ({
  target: 'raise',
  summary: 's',
  failureScenarios: [
    {
      title: 't',
      story: 's',
      likelihood: 'low',
      impact: 'high',
      earlyWarning: 'e',
      mitigation: 'm',
    },
  ],
  opportunityCost: 'o',
  ifCostsDouble: 'c',
  ifRevenueFalls: 'r',
  worstCredibleOutcome: 'w',
  canBeReversed: 'yes',
  ...over,
});
export const reviewFor = (
  s: SessionState,
  reviewer: string,
  score: (advisorId: string, position: number) => number = () => 6,
) => {
  const p = blindPacket(
    s.config.seed,
    reviewer,
    analyses(s).map((a) => a.advisorId),
  );
  const reviews = p.entries.map((e, i) => ({
    label: e.label,
    scores: Object.fromEntries(REVIEW_CRITERIA.map((c) => [c, score(e.advisorId, i)])),
    strongestPoint: 's',
    biggestGap: 'g',
  }));
  return {
    reviews,
    ranking: [...reviews]
      .sort((a, b) => (b.scores['logic'] ?? 0) - (a.scores['logic'] ?? 0))
      .map((r) => r.label),
  };
};
export const debate = (position: string | null, over: Record<string, unknown> = {}) => ({
  move: 'maintain',
  respondsTo: 'x',
  statement: 'y',
  position,
  evidenceIds: [],
  ...over,
});

export const SEATS = ['a1', 'a2', 'a3', 'a4', 'a5'];
export const assemble =
  (seats = SEATS): MachineContext['assemble'] =>
  () => ({
    councilId: null,
    councilName: 'Test',
    why: 'test',
    seats: seats.map((advisorId) => ({ advisorId, role: 'seat', reason: 'r' })),
    criteria: DEFAULT_CRITERIA,
    profiles: seats.map((s) => profile(s)),
  });

/** A sensible default answer for every task kind; override by task id or kind. */
export function answers(
  over: Record<string, unknown | ((t: TaskSpec, s: SessionState) => unknown)> = {},
) {
  return (t: TaskSpec, s: SessionState): unknown => {
    const hit = over[t.id] ?? over[t.kind];
    if (typeof hit === 'function') return (hit as (t: TaskSpec, s: SessionState) => unknown)(t, s);
    if (hit !== undefined) return hit;
    switch (t.kind) {
      case 'intake':
        return intake();
      case 'research':
        return { findings: [], unanswered: [], searchNotes: '' };
      case 'analysis':
        return analysis('raise', { raise: 8, hold: 4 });
      case 'peer-review':
        return reviewFor(s, t.advisorId as string);
      case 'disagreement':
        return { issues: [], commonGround: [] };
      case 'debate':
        return debate('raise');
      case 'red-team':
        return redTeam();
      case 'verify':
        return { checks: [], unsupportedClaims: [] };
      case 'synthesis':
        return verdict();
      case 'followup':
        return { answer: 'a', changesMyRecommendation: false };
    }
  };
}

export const run = (
  o: {
    config?: Partial<SessionConfig>;
    answer?: ReturnType<typeof answers>;
    seats?: string[];
    opening?: EventInput[];
  } = {},
): SessionEvent[] =>
  runScripted({
    sessionId: 'test',
    createdAt: '2026-12-01T09:00:00.000Z',
    created: {
      workspaceId: 'ws',
      title: 'T',
      question: 'Should we?',
      config: config(o.config),
      isExample: false,
      parentId: null,
    },
    answer: o.answer ?? answers(),
    assemble: assemble(o.seats),
    ...(o.opening ? { opening: o.opening } : {}),
  });
