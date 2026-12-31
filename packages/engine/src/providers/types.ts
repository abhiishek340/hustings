import type { z } from 'zod';
import type { ProviderId, Usage } from '@hustings/core';

export interface CompletionRequest {
  model: string;
  system: string;
  prompt: string;
  schema: z.ZodType;
  schemaName: string;
  maxOutputTokens: number;
  signal: AbortSignal;
}
export interface CompletionResult {
  /** Parsed JSON. Not validated: the core accept gate does that. */
  data: unknown;
  usage: Usage;
}
export interface SearchHit {
  title: string;
  url: string;
  /**
   * What the provider's search returned about the page. Anthropic returns cited page text; OpenAI and
   * Gemini return the model's own sentence about it. Never treat this as a quotation: fetch the page.
   */
  snippet: string;
  published: string | null;
}
export interface SearchRequest {
  model: string;
  query: string;
  signal: AbortSignal;
}
export interface SearchResult {
  hits: SearchHit[];
  usage: Usage;
}

export interface Provider {
  id: ProviderId;
  complete(r: CompletionRequest): Promise<CompletionResult>;
  listModels(signal: AbortSignal): Promise<string[]>;
  search?(q: SearchRequest): Promise<SearchResult>;
}

export type ProviderErrorKind =
  | 'auth'
  | 'rate-limit'
  | 'timeout'
  | 'cancelled'
  | 'invalid-output'
  | 'refused'
  | 'unavailable'
  | 'config';

const RETRYABLE: ReadonlySet<ProviderErrorKind> = new Set([
  'rate-limit',
  'timeout',
  'invalid-output',
  'unavailable',
]);

export interface ProviderErrorOptions {
  retryAfterMs?: number | null;
  usage?: Usage | null;
  /** Overrides the default for this kind, e.g. output cut off by the token limit. */
  retryable?: boolean;
}

export class ProviderError extends Error {
  readonly kind: ProviderErrorKind;
  readonly retryAfterMs: number | null;
  /** Tokens the provider billed for the failed call, when it said so. */
  readonly usage: Usage | null;
  readonly #retryable: boolean;

  constructor(kind: ProviderErrorKind, message: string, opts: ProviderErrorOptions = {}) {
    super(message);
    this.name = 'ProviderError';
    this.kind = kind;
    this.retryAfterMs = opts.retryAfterMs ?? null;
    this.usage = opts.usage ?? null;
    this.#retryable = opts.retryable ?? RETRYABLE.has(kind);
  }

  get retryable(): boolean {
    return this.#retryable;
  }
}

export type Env = Record<string, string | undefined>;
