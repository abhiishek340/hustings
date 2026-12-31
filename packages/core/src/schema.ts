import { z } from 'zod';

/* ------------------------------------------------------------------ primitives */

export const Id = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}$/, 'invalid id');
export const Slug = z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/, 'must be lower-kebab-case');
const text = (max = 4000) => z.string().trim().min(1).max(max);
const lines = (max = 24) => z.array(text(1200)).max(max).default([]);
export const Level = z.enum(['low', 'medium', 'high']);
export type Level = z.infer<typeof Level>;

/* ------------------------------------------------------------------ advisors */

export const DOMAINS = {
  entrepreneurship: 'Entrepreneurship',
  'startup-validation': 'Startup validation',
  'product-management': 'Product management',
  'product-design': 'Product design',
  'software-architecture': 'Software architecture',
  'engineering-leadership': 'Engineering leadership',
  'artificial-intelligence': 'Artificial intelligence',
  marketing: 'Marketing',
  growth: 'Growth',
  sales: 'Sales',
  pricing: 'Pricing',
  finance: 'Finance',
  'capital-allocation': 'Capital allocation',
  operations: 'Operations',
  hiring: 'Hiring',
  'organizational-leadership': 'Organizational leadership',
  'behavioral-psychology': 'Behavioral psychology',
  negotiation: 'Negotiation',
  strategy: 'Strategy',
  'decision-science': 'Decision science',
  'customer-experience': 'Customer experience',
  'risk-management': 'Risk management',
  accessibility: 'Accessibility',
  'security-privacy': 'Security and privacy',
  ethics: 'Ethics',
  'scientific-reasoning': 'Scientific reasoning',
  'systems-thinking': 'Systems thinking',
  acquisitions: 'Business acquisitions',
  brand: 'Brand development',
  'crisis-management': 'Crisis management',
} as const;
export type Domain = keyof typeof DOMAINS;
export const DomainSchema = z.enum(Object.keys(DOMAINS) as [Domain, ...Domain[]]);

export const AdvisorSource = z.object({
  id: z.string().regex(/^S\d{1,2}$/),
  title: text(300),
  author: text(200),
  kind: z.enum([
    'book',
    'essay',
    'letter',
    'talk',
    'interview',
    'paper',
    'documentation',
    'user-notes',
  ]),
  year: z.number().int().min(1500).max(2100).nullable(),
  url: z.url().nullable(),
  primary: z.boolean(),
  /** `url-checked`: a maintainer or tool opened the URL and it matched. `cited-not-checked`: bibliographic only. */
  verification: z.enum(['url-checked', 'cited-not-checked', 'user-provided']),
  checkedOn: z.iso.date().nullable(),
});
export type AdvisorSource = z.infer<typeof AdvisorSource>;

/** Every principle says whether it is documented by a source or is our own reading of one. */
export const AdvisorPrinciple = z
  .object({
    text: text(500),
    basis: z.enum(['sourced', 'interpretation']),
    sourceIds: z.array(z.string()).default([]),
  })
  .refine((p) => p.basis !== 'sourced' || p.sourceIds.length > 0, {
    message: 'a sourced principle must cite at least one source',
  });

export const EMBLEMS = [
  'compass',
  'scales',
  'lantern',
  'key',
  'anchor',
  'loom',
  'prism',
  'hourglass',
  'bridge',
  'seed',
  'ledger',
  'bell',
  'sextant',
  'knot',
  'gate',
  'flame',
  'tower',
  'wave',
  'eye',
  'gear',
  'quill',
  'shield',
  'arch',
  'orbit',
  'fork',
  'mirror',
  'mountain',
  'plumb',
  'chain',
  'spiral',
] as const;
export const TONES = ['copper', 'brass', 'sage', 'slate', 'clay', 'plum', 'teal', 'sand'] as const;

export const AdvisorProfile = z
  .object({
    id: Slug,
    version: z.number().int().positive(),
    kind: z.enum(['archetype', 'inspired', 'custom']),
    name: text(80),
    /** Only for `inspired`: whose published work the simulation draws on. */
    inspiredBy: text(80).nullable().default(null),
    title: text(120),
    domains: z.array(DomainSchema).min(1).max(5),
    summary: text(700),
    principles: z.array(AdvisorPrinciple).min(3).max(10),
    mentalModels: z
      .array(z.object({ name: text(80), use: text(400) }))
      .min(2)
      .max(8),
    heuristics: z.array(text(400)).min(3).max(10),
    diagnosticQuestions: z.array(text(300)).min(3).max(10),
    preferredEvidence: z.array(text(300)).min(1).max(8),
    riskTolerance: z.enum(['very-low', 'low', 'moderate', 'high', 'very-high']),
    timeHorizon: z.enum(['weeks', 'quarters', 'years', 'decades']),
    limitations: z.array(text(400)).min(1).max(8),
    blindSpots: z.array(text(400)).min(1).max(8),
    defaultAssumptions: z.array(text(400)).min(1).max(8),
    /** What this advisor typically disagrees about, and with whom (advisor ids or roles). */
    disagreements: z
      .array(z.object({ with: text(80), about: text(400) }))
      .min(1)
      .max(6),
    useWhen: z.array(text(300)).min(1).max(8),
    avoidWhen: z.array(text(300)).min(1).max(8),
    /** `dissent` seats exist to argue against the emerging view; every council gets at least one. */
    stance: z.enum(['builder', 'operator', 'skeptic', 'dissent', 'advocate', 'analyst']),
    sources: z.array(AdvisorSource).max(12).default([]),
    visual: z.object({
      emblem: z.enum(EMBLEMS),
      tone: z.enum(TONES),
      monogram: z.string().regex(/^[A-Z]{1,3}$/),
    }),
    lastReviewed: z.iso.date(),
    testScenarios: z
      .array(z.object({ decision: text(500), shouldRaise: z.array(text(300)).min(1).max(5) }))
      .min(1)
      .max(5),
    enabled: z.boolean().default(true),
  })
  .superRefine((a, ctx) => {
    const ids = new Set(a.sources.map((s) => s.id));
    if (ids.size !== a.sources.length)
      ctx.addIssue({ code: 'custom', message: 'duplicate source id' });
    a.principles.forEach((p, i) =>
      p.sourceIds.forEach((s) => {
        if (!ids.has(s))
          ctx.addIssue({ code: 'custom', path: ['principles', i], message: `unknown source ${s}` });
      }),
    );
    if (a.kind === 'inspired') {
      if (!a.inspiredBy)
        ctx.addIssue({ code: 'custom', message: 'inspired profiles need inspiredBy' });
      if (!a.sources.some((s) => s.primary))
        ctx.addIssue({ code: 'custom', message: 'inspired profiles need a primary source' });
      if (!a.principles.some((p) => p.basis === 'sourced'))
        ctx.addIssue({ code: 'custom', message: 'inspired profiles need a sourced principle' });
    }
  });
export type AdvisorProfile = z.infer<typeof AdvisorProfile>;

/* ------------------------------------------------------------------ criteria and councils */

export const Criterion = z.object({
  id: Slug,
  label: text(80),
  description: text(300),
  /** `cost` criteria are scored "how much of this bad thing", then inverted by the engine. */
  direction: z.enum(['benefit', 'cost']),
  weight: z.number().min(0).max(100),
});
export type Criterion = z.infer<typeof Criterion>;

export const CouncilTemplate = z.object({
  id: Slug,
  version: z.number().int().positive().default(1),
  name: text(80),
  purpose: text(500),
  domains: z.array(DomainSchema).min(1).max(8),
  keywords: z.array(text(40)).max(40).default([]),
  seats: z
    .array(
      z.object({
        role: text(80),
        /** Preference order; the first enabled advisor not already seated wins. */
        candidates: z.array(Slug).min(1).max(6),
        required: z.boolean().default(false),
      }),
    )
    .min(2)
    .max(12),
  minSeats: z.number().int().min(2).max(12),
  maxSeats: z.number().int().min(2).max(12),
  selectionLogic: text(600),
  evidenceRequirements: z.array(text(300)).min(1).max(8),
  riskPriorities: z.array(text(300)).min(1).max(8),
  criteria: z.array(Criterion).min(3).max(11),
  debateStrategy: text(500),
  deliverables: z.array(text(200)).min(1).max(8),
  custom: z.boolean().default(false),
});
export type CouncilTemplate = z.infer<typeof CouncilTemplate>;

/* ------------------------------------------------------------------ intake */

export const Option = z.object({
  id: Slug,
  label: text(140),
  description: z.string().max(1200).default(''),
});
export type Option = z.infer<typeof Option>;

export const Constraint = z.object({
  id: Slug,
  text: text(500),
  /** Hard constraints exclude options. They never trade off against preference scores. */
  hard: z.boolean(),
});

export const Intake = z.object({
  statement: text(600),
  situation: z.string().max(6000).default(''),
  options: z.array(Option).min(2).max(6),
  constraints: z.array(Constraint).max(12).default([]),
  resources: lines(),
  budget: z.string().max(400).nullable().default(null),
  timeline: z.string().max(400).nullable().default(null),
  desiredOutcome: z.string().max(1200).default(''),
  assumptions: lines(),
  successMetrics: lines(),
  riskTolerance: Level.default('medium'),
  /** Withheld from advisors during independent analysis to reduce anchoring. */
  currentPreference: Slug.nullable().default(null),
  reversibility: z.enum(['reversible', 'partly-reversible', 'irreversible']),
  stakes: Level,
  nature: z.enum(['strategic', 'operational', 'technical', 'financial', 'people', 'personal']),
  stakeholders: lines(),
  missingInformation: lines(),
  clarifyingQuestions: z
    .array(
      z.object({
        id: Slug,
        question: text(400),
        why: text(400),
        /** Used, and disclosed in the report, when the user does not answer. */
        fallbackAssumption: text(400),
        answer: z.string().max(2000).nullable().default(null),
      }),
    )
    .max(5)
    .default([]),
  domains: z.array(DomainSchema).max(6).default([]),
});
export type Intake = z.infer<typeof Intake>;

/* ------------------------------------------------------------------ evidence */

export const EvidenceLabel = z.enum([
  'verified-fact',
  'user-provided',
  'inference',
  'estimate',
  'assumption',
  'opinion',
  'unverified',
]);
export type EvidenceLabel = z.infer<typeof EvidenceLabel>;

export const VerificationStatus = z.enum([
  /** Excerpt was found word-for-word in text this app actually retrieved. */
  'quote-matched',
  /** Came from the user or their workspace; taken as given. */
  'user-attested',
  /** Reported by a research agent whose source text this app never saw. */
  'reported',
  /** Excerpt was NOT found in the retrieved text. */
  'mismatch',
  'unavailable',
]);
export type VerificationStatus = z.infer<typeof VerificationStatus>;

export const EvidenceDraft = z.object({
  claim: text(800),
  label: EvidenceLabel,
  sourceTitle: text(300),
  source: z.object({
    kind: z.enum(['url', 'document', 'user', 'memory', 'example']),
    ref: z.string().max(2000).default(''),
  }),
  published: z.string().max(40).nullable().default(null),
  excerpt: z.string().max(1500).default(''),
  limitations: z.string().max(800).default(''),
  supportsOptions: z.array(Slug).default([]),
  contradicts: z.array(z.string()).default([]),
});
export type EvidenceDraft = z.infer<typeof EvidenceDraft>;

export const EvidenceItem = EvidenceDraft.extend({
  id: z.string().regex(/^E\d{1,3}$/),
  retrieved: z.string(),
  verification: VerificationStatus,
  verificationNote: z.string().max(600).default(''),
  addedBy: z.enum(['research', 'user', 'memory', 'example']),
});
export type EvidenceItem = z.infer<typeof EvidenceItem>;

/* ------------------------------------------------------------------ agent outputs */

const EvidenceRefs = z.array(z.string().max(12)).max(20).default([]);

export const Argument = z.object({
  claim: text(700),
  stance: z.enum(['supports', 'opposes']),
  optionId: Slug,
  evidenceIds: EvidenceRefs,
  label: EvidenceLabel,
});

export const OptionScore = z.object({
  optionId: Slug,
  /** 0-10 per criterion; null means "I cannot judge this", which is not the same as zero. */
  scores: z.record(z.string(), z.number().min(0).max(10).nullable()),
});
export type OptionScore = z.infer<typeof OptionScore>;

export const AnalysisOutput = z.object({
  /** Option id, or null to abstain because the evidence is inadequate. */
  recommendation: Slug.nullable(),
  headline: text(240),
  summary: text(1800),
  arguments: z.array(Argument).min(1).max(8),
  assumptions: z.array(text(500)).max(8).default([]),
  risks: z.array(text(500)).max(8).default([]),
  objections: z.array(text(500)).max(6).default([]),
  alternatives: z.array(text(500)).max(5).default([]),
  missingEvidence: z.array(text(500)).max(8).default([]),
  wouldChangeMyMind: z.array(text(500)).min(1).max(6),
  optionScores: z.array(OptionScore).min(1).max(6),
  confidence: Level,
  confidenceWhy: text(600),
});
export type AnalysisOutput = z.infer<typeof AnalysisOutput>;

export const REVIEW_CRITERIA = [
  'logic',
  'evidence',
  'relevance',
  'completeness',
  'feasibility',
  'riskAwareness',
  'originality',
  'assumptionQuality',
  'usefulness',
] as const;
export type ReviewCriterion = (typeof REVIEW_CRITERIA)[number];

export const PeerReviewOutput = z.object({
  reviews: z
    .array(
      z.object({
        label: z.string().max(4),
        scores: z.object(
          Object.fromEntries(REVIEW_CRITERIA.map((c) => [c, z.number().min(1).max(10)])) as Record<
            ReviewCriterion,
            z.ZodNumber
          >,
        ),
        strongestPoint: text(500),
        biggestGap: text(500),
        factualConcern: z.string().max(500).nullable().default(null),
      }),
    )
    .min(1)
    .max(11),
  ranking: z.array(z.string().max(4)).min(1).max(11),
});
export type PeerReviewOutput = z.infer<typeof PeerReviewOutput>;

export const IssueKind = z.enum([
  'fact',
  'assumption',
  'forecast',
  'risk-tolerance',
  'priority',
  'time-horizon',
  'resources',
  'ethics',
  'feasibility',
]);
export const Issue = z.object({
  id: z.string().regex(/^D\d{1,2}$/),
  kind: IssueKind,
  question: text(400),
  materiality: Level,
  whyItMatters: text(500),
  sides: z
    .array(z.object({ position: text(500), advisorIds: z.array(Slug).min(1) }))
    .min(2)
    .max(4),
});
export type Issue = z.infer<typeof Issue>;
export const DisagreementOutput = z.object({
  issues: z.array(Issue).max(8),
  commonGround: lines(8),
});
export type DisagreementOutput = z.infer<typeof DisagreementOutput>;

export const DebateMove = z.enum([
  'defend',
  'revise',
  'withdraw',
  'request-evidence',
  'admit-uncertainty',
  'maintain',
]);
export const DebateTurnOutput = z.object({
  move: DebateMove,
  /** The specific opposing claim being answered. */
  respondsTo: text(700),
  statement: text(1500),
  concedes: z.array(text(400)).max(4).default([]),
  evidenceIds: EvidenceRefs,
  /** Required to change position. A shift without a reason is recorded as a conformity warning. */
  changedBecause: z
    .object({
      reason: z.enum(['new-evidence', 'logical-flaw', 'missed-constraint', 'better-option']),
      detail: text(500),
    })
    .nullable()
    .default(null),
  position: Slug.nullable(),
  optionScores: z.array(OptionScore).max(6).default([]),
  evidenceNeeded: z.string().max(500).nullable().default(null),
});
export type DebateTurnOutput = z.infer<typeof DebateTurnOutput>;

export const RedTeamOutput = z.object({
  target: Slug.nullable(),
  summary: text(1500),
  failureScenarios: z
    .array(
      z.object({
        title: text(160),
        story: text(1000),
        likelihood: Level,
        impact: Level,
        earlyWarning: text(400),
        mitigation: text(500),
      }),
    )
    .min(1)
    .max(8),
  fragileAssumptions: z
    .array(z.object({ assumption: text(500), cheapTest: text(500) }))
    .max(8)
    .default([]),
  contraryEvidenceIds: EvidenceRefs,
  incentiveDistortions: z.array(text(500)).max(6).default([]),
  missingStakeholders: z.array(text(300)).max(8).default([]),
  hiddenDependencies: z.array(text(500)).max(8).default([]),
  opportunityCost: text(800),
  ifCostsDouble: text(600),
  ifRevenueFalls: text(600),
  worstCredibleOutcome: text(800),
  canBeReversed: text(600),
  stopConditions: z.array(text(400)).max(8).default([]),
  contingencyPlan: z.array(text(500)).max(8).default([]),
  unresolvedConcerns: z.array(text(500)).max(8).default([]),
  constraintChecks: z
    .array(
      z.object({
        constraintId: Slug,
        optionId: Slug,
        verdict: z.enum(['satisfied', 'violated', 'unknown']),
        reason: text(400),
      }),
    )
    .max(72)
    .default([]),
});
export type RedTeamOutput = z.infer<typeof RedTeamOutput>;

export const VerifyOutput = z.object({
  checks: z
    .array(
      z.object({
        evidenceId: z.string().max(12),
        verdict: z.enum(['supported', 'overstated', 'unsupported', 'cannot-tell']),
        note: text(500),
      }),
    )
    .max(40),
  unsupportedClaims: z.array(text(500)).max(12).default([]),
});
export type VerifyOutput = z.infer<typeof VerifyOutput>;

export const PlanAction = z.object({
  action: text(500),
  owner: text(120),
  priority: z.enum(['must', 'should', 'could']),
  dependsOn: z.string().max(300).nullable().default(null),
  effort: text(80),
  doneWhen: text(400),
  dueDay: z.number().int().min(0).max(365).nullable().default(null),
});
export type PlanAction = z.infer<typeof PlanAction>;

export const Verdict = z.object({
  kind: z.enum(['recommend', 'experiment-first', 'no-clear-winner', 'insufficient-evidence']),
  optionId: Slug.nullable(),
  headline: text(240),
  executiveSummary: text(2500),
  reasons: z
    .array(z.object({ text: text(700), evidenceIds: EvidenceRefs, label: EvidenceLabel }))
    .min(1)
    .max(8),
  otherOptions: z
    .array(z.object({ optionId: Slug, why: text(700) }))
    .max(6)
    .default([]),
  strongestCounterargument: z.object({ text: text(1000), response: text(1000) }),
  minorityOpinions: z
    .array(z.object({ advisorId: Slug, view: text(800) }))
    .max(9)
    .default([]),
  assumptions: z
    .array(z.object({ text: text(500), fragility: Level, test: text(400) }))
    .max(10)
    .default([]),
  missingInformation: z.array(text(400)).max(10).default([]),
  risks: z
    .array(
      z.object({
        risk: text(500),
        likelihood: Level,
        impact: Level,
        mitigation: text(500),
        earlyWarning: text(400),
      }),
    )
    .max(10)
    .default([]),
  financialImplications: z.string().max(1500).default(''),
  reversalConditions: z.array(text(400)).max(8).default([]),
  stopConditions: z.array(text(400)).max(8).default([]),
  experiment: z
    .object({
      description: text(800),
      cost: text(200),
      duration: text(200),
      passIf: text(400),
      failIf: text(400),
    })
    .nullable()
    .default(null),
  plan: z.object({
    day7: z.array(PlanAction).max(8).default([]),
    day30: z.array(PlanAction).max(8).default([]),
    day60: z.array(PlanAction).max(8).default([]),
    day90: z.array(PlanAction).max(8).default([]),
  }),
  successMetrics: z
    .array(
      z.object({
        metric: text(200),
        baseline: text(200),
        target: text(200),
        checkDay: z.number().int().min(1).max(730),
      }),
    )
    .max(8)
    .default([]),
  reviewInDays: z.number().int().min(1).max(730),
  confidence: Level,
  confidenceWhy: text(700),
  /** Must be filled when the chairman recommends against the most-voted option. */
  overrulesMajorityBecause: z.string().max(900).nullable().default(null),
});
export type Verdict = z.infer<typeof Verdict>;

export const FollowupOutput = z.object({
  answer: text(3000),
  evidenceIds: EvidenceRefs,
  changesMyRecommendation: z.boolean(),
  uncertainty: z.string().max(600).default(''),
});
export type FollowupOutput = z.infer<typeof FollowupOutput>;

export const ResearchOutput = z.object({
  findings: z.array(EvidenceDraft).max(20),
  unanswered: lines(12),
  /** Honest account of what was attempted, including searches that failed. */
  searchNotes: z.string().max(1500).default(''),
});
export type ResearchOutput = z.infer<typeof ResearchOutput>;

/* ------------------------------------------------------------------ tasks */

export const TASK_OUTPUTS = {
  intake: Intake,
  research: ResearchOutput,
  analysis: AnalysisOutput,
  'peer-review': PeerReviewOutput,
  disagreement: DisagreementOutput,
  debate: DebateTurnOutput,
  'red-team': RedTeamOutput,
  verify: VerifyOutput,
  synthesis: Verdict,
  followup: FollowupOutput,
} as const;
export type TaskKind = keyof typeof TASK_OUTPUTS;
export const TaskKindSchema = z.enum(Object.keys(TASK_OUTPUTS) as [TaskKind, ...TaskKind[]]);
export type TaskOutput<K extends TaskKind> = z.infer<(typeof TASK_OUTPUTS)[K]>;

export const TaskSpec = z.object({
  /** Deterministic, so scheduling or submitting twice is harmless. */
  id: Id,
  kind: TaskKindSchema,
  advisorId: Slug.nullable().default(null),
  issueId: z.string().nullable().default(null),
  round: z.number().int().min(0).default(0),
  question: z.string().max(3000).nullable().default(null),
});
export type TaskSpec = z.infer<typeof TaskSpec>;

/** Unknown metrics stay null. They are never estimated into this record. */
export const Usage = z.object({
  provider: z.string().max(60).nullable().default(null),
  model: z.string().max(120).nullable().default(null),
  inputTokens: z.number().int().min(0).nullable().default(null),
  outputTokens: z.number().int().min(0).nullable().default(null),
  durationMs: z.number().min(0).nullable().default(null),
  estimatedCostUsd: z.number().min(0).nullable().default(null),
  reportedCostUsd: z.number().min(0).nullable().default(null),
});
export type Usage = z.infer<typeof Usage>;

/* ------------------------------------------------------------------ session configuration */

export const Depth = z.enum(['quick', 'standard', 'deep', 'custom']);
export type Depth = z.infer<typeof Depth>;

export const Stages = z.object({
  research: z.boolean(),
  peerReview: z.boolean(),
  debate: z.enum(['off', 'if-split', 'on']),
  redTeam: z.boolean(),
  verify: z.boolean(),
});
export type Stages = z.infer<typeof Stages>;

export const Budget = z.object({
  maxRequests: z.number().int().min(1).max(500),
  maxTokens: z.number().int().min(1000).nullable(),
  maxCostUsd: z.number().min(0).nullable(),
  maxMinutes: z.number().min(1).max(600).nullable(),
  maxDebateRounds: z.number().int().min(0).max(5),
  maxIssues: z.number().int().min(0).max(5),
});
export type Budget = z.infer<typeof Budget>;

export const SessionConfig = z.object({
  depth: Depth,
  /** Who executes tasks: a Claude Code session, configured API providers, or a recording. */
  executor: z.enum(['claude-code', 'api', 'recorded']),
  strategy: z.enum(['council', 'single', 'vote']).default('council'),
  seats: z.number().int().min(0).max(9),
  stages: Stages,
  budget: Budget,
  concurrency: z.number().int().min(1).max(8).default(3),
  maxAttempts: z.number().int().min(1).max(5).default(2),
  taskTimeoutMs: z.number().int().min(1000).max(1_800_000).default(240_000),
  gates: z.object({ intake: z.boolean(), council: z.boolean() }),
  councilId: Slug.nullable().default(null),
  seed: z.string().min(1).max(80),
});
export type SessionConfig = z.infer<typeof SessionConfig>;

/* ------------------------------------------------------------------ scenario model */

export const ScenarioInputs = z.object({
  startingCustomers: z.number().min(0).nullable().default(null),
  pricePerMonth: z.number().min(0).nullable().default(null),
  leadsPerMonth: z.number().min(0).nullable().default(null),
  conversionRate: z.number().min(0).max(1).nullable().default(null),
  monthlyChurn: z.number().min(0).max(1).nullable().default(null),
  leadGrowthPerMonth: z.number().min(-1).max(1).nullable().default(null),
  acquisitionCost: z.number().min(0).nullable().default(null),
  grossMargin: z.number().min(0).max(1).nullable().default(null),
  payrollPerMonth: z.number().min(0).nullable().default(null),
  opexPerMonth: z.number().min(0).nullable().default(null),
  infrastructurePerMonth: z.number().min(0).nullable().default(null),
  oneTimeCost: z.number().min(0).nullable().default(null),
  startingCash: z.number().nullable().default(null),
  months: z.number().int().min(1).max(60).default(12),
});
export type ScenarioInputs = z.infer<typeof ScenarioInputs>;
export type ScenarioField = Exclude<keyof ScenarioInputs, 'months'>;

export const Scenario = z.object({
  id: Id,
  name: text(80),
  case: z.enum(['base', 'optimistic', 'pessimistic', 'custom']),
  optionId: Slug.nullable().default(null),
  inputs: ScenarioInputs,
  note: z.string().max(600).default(''),
});
export type Scenario = z.infer<typeof Scenario>;

/* ------------------------------------------------------------------ memory and outcomes */

export const MemoryKind = z.enum([
  'company',
  'business-model',
  'product',
  'customers',
  'revenue',
  'team',
  'goal',
  'constraint',
  'competitor',
  'decision',
  'preference',
  'lesson',
  'note',
]);
export const MemoryEntry = z.object({
  id: Id,
  workspaceId: Id,
  kind: MemoryKind,
  title: text(160),
  body: text(8000),
  createdAt: z.string(),
  updatedAt: z.string(),
  sourceSessionId: Id.nullable().default(null),
});
export type MemoryEntry = z.infer<typeof MemoryEntry>;
export const MemoryInput = MemoryEntry.pick({ kind: true, title: true, body: true });

export const Workspace = z.object({
  id: Id,
  name: text(80),
  description: z.string().max(1000).default(''),
  createdAt: z.string(),
});
export type Workspace = z.infer<typeof Workspace>;

export const OutcomeHypothesis = z.object({
  actualDecision: text(600),
  followedRecommendation: z.enum(['yes', 'partly', 'no']),
  expectedOutcome: text(1000),
  metric: text(160),
  unit: z.string().max(40).default(''),
  baseline: z.number().nullable(),
  target: z.number().nullable(),
  higherIsBetter: z.boolean().default(true),
  /** The user's own forecast that the target will be met, 0-1. Never produced by a model. */
  forecast: z.number().min(0).max(1).nullable().default(null),
  reviewDate: z.iso.date(),
});
export type OutcomeHypothesis = z.infer<typeof OutcomeHypothesis>;

export const OutcomeReview = z.object({
  actual: z.number().nullable(),
  summary: text(2000),
  processQuality: z.enum(['good', 'poor', 'unclear']),
  outcomeQuality: z.enum(['good', 'bad', 'mixed', 'too-early']),
  causes: z
    .array(
      z.enum([
        'sound-reasoning',
        'incorrect-assumption',
        'execution-failure',
        'external-change',
        'luck',
      ]),
    )
    .default([]),
  failedAssumptions: z.array(text(500)).max(10).default([]),
  lesson: z.string().max(1500).default(''),
  nextReviewDate: z.iso.date().nullable().default(null),
});
export type OutcomeReview = z.infer<typeof OutcomeReview>;

export interface OutcomeRecord {
  sessionId: string;
  workspaceId: string;
  title: string;
  /** Snapshot taken when the hypothesis was recorded; never rewritten. */
  recommendation: { optionId: string | null; headline: string; confidence: Level };
  hypothesis: OutcomeHypothesis;
  recordedAt: string;
  reviews: (OutcomeReview & { at: string })[];
}
