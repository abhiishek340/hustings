import { z } from 'zod';
import type { Estimate } from './machine.ts';
import {
  AdvisorProfile,
  Budget,
  CouncilTemplate,
  Criterion,
  Depth,
  Intake,
  OutcomeHypothesis,
  OutcomeReview,
  Scenario,
  SessionConfig,
  Slug,
  Stages,
  EvidenceLabel,
  Workspace,
  MemoryEntry,
  TaskKindSchema,
  type OutcomeRecord,
} from './schema.ts';
import type { Phase, SessionEvent } from './events.ts';

/**
 * HTTP contract shared by server, CLI and web app. All bodies are JSON.
 * Errors: { error: { code, message, details? } } with a 4xx/5xx status.
 *
 * GET    /api/meta                               -> Meta
 * GET    /api/doctor                             -> { checks: DoctorCheck[] }
 * GET    /api/advisors                           -> AdvisorProfile[] (including disabled)
 * POST   /api/advisors                           AdvisorProfile -> AdvisorProfile   (create or import; 409 if id exists)
 * PUT    /api/advisors/:id                       AdvisorProfile -> AdvisorProfile   (server bumps version)
 * PATCH  /api/advisors/:id                       { enabled } -> AdvisorProfile
 * DELETE /api/advisors/:id                       custom, or revert an edited built-in -> { ok }
 * GET    /api/advisors/:id/versions              -> AdvisorProfile[] newest first
 * GET    /api/councils                           -> CouncilTemplate[]
 * PUT    /api/councils/:id                       CouncilTemplate -> CouncilTemplate
 * DELETE /api/councils/:id                       -> { ok }
 * GET    /api/workspaces                         -> Workspace[]
 * POST   /api/workspaces                         { name, description } -> Workspace
 * PATCH  /api/workspaces/:id                     { name?, description? } -> Workspace
 * DELETE /api/workspaces/:id                     -> { ok }   (removes everything in it; the last workspace cannot be deleted)
 * GET    /api/workspaces/:id/memory?q=           -> MemoryEntry[]
 * POST   /api/workspaces/:id/memory              MemoryInput -> MemoryEntry
 * PUT    /api/memory/:id                         MemoryInput -> MemoryEntry
 * DELETE /api/memory/:id                         -> { ok }
 * GET    /api/workspaces/:id/documents           -> DocumentInfo[]
 * POST   /api/workspaces/:id/documents           { name, contentBase64 } or { url } -> DocumentInfo
 * DELETE /api/documents/:id                      -> { ok }
 * GET    /api/sessions?workspaceId=&q=           -> SessionSummary[]   (examples included, flagged)
 * POST   /api/sessions                           CreateSession -> SessionSummary
 * POST   /api/estimate                           EstimateRequest -> Estimate
 * GET    /api/sessions/:id/events?after=0        -> SessionEvent[]     (client folds these with fold()/reduce())
 * GET    /api/sessions/:id/stream?after=N        SSE. event: "session", id: seq, data: SessionEvent. Honours Last-Event-ID.
 * POST   /api/sessions/:id/actions               SessionAction -> { ok, sessionId }  (branch returns the new id)
 * DELETE /api/sessions/:id                       -> { ok }
 * GET    /api/sessions/:id/export?format=md|html|json|pdf&redact=1&money=1&terms=a,b   -> file download
 * GET    /api/outcomes?workspaceId=              -> OutcomeRecord[]
 * PUT    /api/sessions/:id/outcome               OutcomeHypothesis -> OutcomeRecord  (409 once recorded)
 * POST   /api/sessions/:id/outcome/reviews       OutcomeReview -> OutcomeRecord
 * GET    /api/usage?workspaceId=                 -> UsageRow[]
 * GET    /api/settings                           -> Settings
 * PUT    /api/settings                           Settings -> Settings
 * GET    /api/providers                          -> ProviderStatus[]   (never contains key material)
 * POST   /api/providers/:id/test                 -> { ok, message, models: string[] }  (contacts the provider; user-initiated only)
 */

export interface Meta {
  version: string;
  dataDir: string;
  /** Provider ids with credentials and a model configured. Empty means API mode is unavailable. */
  readyProviders: string[];
  pdf: { available: boolean; reason: string };
}

export interface DoctorCheck {
  id: string;
  label: string;
  status: 'ok' | 'warn' | 'fail' | 'info';
  detail: string;
  fix?: string;
}

export interface DocumentInfo {
  id: string;
  workspaceId: string;
  name: string;
  kind: 'markdown' | 'text' | 'csv' | 'json' | 'pdf' | 'html';
  sourceUrl: string | null;
  bytes: number;
  characters: number;
  addedAt: string;
  preview: string;
}

export interface SessionSummary {
  id: string;
  workspaceId: string;
  title: string;
  question: string;
  depth: Depth;
  executor: SessionConfig['executor'];
  phase: Phase;
  isExample: boolean;
  parentId: string | null;
  createdAt: string;
  updatedAt: string;
  advisorIds: string[];
  verdict: { headline: string; confidence: string; kind: string } | null;
  hasOutcome: boolean;
}

export const CreateSession = z.object({
  workspaceId: z.string().optional(),
  question: z.string().trim().min(8, 'Describe the decision in a sentence or two').max(8000),
  title: z.string().trim().max(200).optional(),
  depth: Depth.default('standard'),
  executor: z.enum(['claude-code', 'api']),
  councilId: Slug.nullable().optional(),
  /** A complete intake skips the intake request. */
  intake: Intake.optional(),
  seats: z.number().int().min(2).max(9).optional(),
  stages: Stages.partial().optional(),
  budget: Budget.partial().optional(),
  gates: z.object({ intake: z.boolean(), council: z.boolean() }).partial().optional(),
  memoryIds: z.array(z.string()).max(30).optional(),
  documentIds: z.array(z.string()).max(20).optional(),
  strategy: z.enum(['council', 'single', 'vote']).optional(),
});
export type CreateSession = z.input<typeof CreateSession>;

export const EstimateRequest = z.object({
  depth: Depth,
  seats: z.number().int().min(0).max(9).optional(),
  stages: Stages.partial().optional(),
  budget: Budget.partial().optional(),
  hasIntake: z.boolean().default(false),
});
export type EstimateResponse = Estimate & {
  costUsd: { min: number; max: number } | null;
  costNote: string;
};

export const SessionAction = z.discriminatedUnion('type', [
  z.object({ type: z.literal('pause') }),
  z.object({ type: z.literal('resume') }),
  z.object({ type: z.literal('cancel') }),
  z.object({ type: z.literal('retry'), taskId: z.string() }),
  z.object({ type: z.literal('confirm-intake'), intake: Intake }),
  z.object({
    type: z.literal('confirm-council'),
    advisorIds: z.array(Slug).min(2).max(9),
    criteria: z.array(Criterion).min(1).optional(),
  }),
  z.object({ type: z.literal('intervene'), text: z.string().trim().min(1).max(3000) }),
  z.object({
    type: z.literal('add-evidence'),
    claim: z.string().trim().min(3).max(800),
    sourceTitle: z.string().trim().max(300).default('Provided by you'),
    url: z.string().max(2000).default(''),
    excerpt: z.string().max(1500).default(''),
    label: EvidenceLabel.default('user-provided'),
  }),
  z.object({
    type: z.literal('ask'),
    advisorId: Slug,
    question: z.string().trim().min(3).max(3000),
  }),
  z.object({ type: z.literal('challenge'), question: z.string().trim().max(3000).default('') }),
  z.object({ type: z.literal('save-scenario'), scenario: Scenario }),
  z.object({ type: z.literal('remove-scenario'), scenarioId: z.string() }),
  z.object({
    type: z.literal('branch'),
    changes: z.string().trim().min(3).max(3000),
    intake: Intake.optional(),
  }),
]);
export type SessionAction = z.input<typeof SessionAction>;

export const PROVIDER_IDS = [
  'anthropic',
  'openai',
  'gemini',
  'openrouter',
  'ollama',
  'openai-compatible',
] as const;
export const ProviderId = z.enum(PROVIDER_IDS);
export type ProviderId = z.infer<typeof ProviderId>;
export const Route = z.object({ provider: ProviderId, model: z.string().trim().min(1).max(120) });
export type Route = z.infer<typeof Route>;

export const Settings = z.object({
  /** Used for every task kind without its own route. null = API mode off. */
  defaultRoute: Route.nullable().default(null),
  routes: z.partialRecord(TaskKindSchema, Route).default({}),
  advisorRoutes: z.record(Slug, Route).default({}),
  concurrency: z.number().int().min(1).max(8).default(3),
  /** USD per million tokens, entered by the user. Used only for estimates, labelled as such. */
  prices: z
    .record(z.string().max(200), z.object({ input: z.number().min(0), output: z.number().min(0) }))
    .default({}),
  /** Hosts research may fetch from. Empty = any public host the user explicitly supplies. */
  allowedHosts: z.array(z.string().max(253)).default([]),
  reviewIntervals: z.array(z.number().int().min(1).max(730)).default([30, 90]),
});
export type Settings = z.infer<typeof Settings>;

export interface ProviderStatus {
  id: ProviderId;
  label: string;
  keyEnv: string | null;
  hasKey: boolean;
  baseUrl: string;
  local: boolean;
  /** Whether a live call has succeeded on this machine. */
  lastVerifiedAt: string | null;
}

export interface UsageRow {
  sessionId: string;
  title: string;
  at: string;
  provider: string | null;
  model: string | null;
  requests: number;
  inputTokens: number | null;
  outputTokens: number | null;
  estimatedCostUsd: number | null;
  reportedCostUsd: number | null;
  durationMs: number | null;
  retries: number;
}

export {
  AdvisorProfile,
  CouncilTemplate,
  OutcomeHypothesis,
  OutcomeReview,
  Workspace,
  MemoryEntry,
};
export type { OutcomeRecord, SessionEvent };
