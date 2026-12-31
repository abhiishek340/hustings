import { redactText, type ProviderId, type Usage } from '@hustings/core';
import { ProviderError, type ProviderErrorKind } from './types.ts';

export interface HttpClient {
  /** Parsed JSON body of a 2xx response. */
  json(path: string, init: HttpInit): Promise<Json>;
  /** Raw body of a 2xx response, for newline-delimited JSON. */
  text(path: string, init: HttpInit): Promise<string>;
  /** Builds an error from a failure reported inside a 200 response. */
  failure(status: number, body: unknown, usage?: Usage | null): ProviderError;
}
export interface HttpInit {
  body?: unknown;
  signal: AbortSignal;
}
/** Provider payloads are untrusted; read them through the accessors below. */
export type Json = unknown;

export interface HttpOptions {
  label: string;
  baseUrl: string;
  headers: Record<string, string>;
  secrets: readonly string[];
  fetchImpl: typeof fetch;
  /** Shown when nothing answers at the address. */
  unreachableHint?: string;
}

export const at = (v: unknown, ...path: (string | number)[]): unknown => {
  let cur = v;
  for (const key of path) {
    if (typeof cur !== 'object' || cur === null || !Object.hasOwn(cur, key)) return undefined;
    cur = (cur as Record<string | number, unknown>)[key];
  }
  return cur;
};
export const list = (v: unknown, ...path: (string | number)[]): unknown[] => {
  const found = at(v, ...path);
  return Array.isArray(found) ? found : [];
};
export const str = (v: unknown, ...path: (string | number)[]): string => {
  const found = at(v, ...path);
  return typeof found === 'string' ? found : '';
};
export const count = (v: unknown, ...path: (string | number)[]): number | null => {
  const found = at(v, ...path);
  return typeof found === 'number' && Number.isInteger(found) && found >= 0 ? found : null;
};
/** Sum of the reported parts, or null when the provider reported none of them. */
export const sum = (...parts: (number | null)[]): number | null =>
  parts.every((p) => p === null) ? null : parts.reduce<number>((a, b) => a + (b ?? 0), 0);

export function makeUsage(
  provider: ProviderId,
  model: string,
  reported: Partial<Pick<Usage, 'inputTokens' | 'outputTokens' | 'durationMs' | 'reportedCostUsd'>>,
): Usage {
  return {
    provider,
    model: model.slice(0, 120) || null,
    inputTokens: null,
    outputTokens: null,
    durationMs: null,
    estimatedCostUsd: null,
    reportedCostUsd: null,
    ...reported,
  };
}

/** A 429 that waiting a few seconds will not fix. */
const SPENT =
  /insufficient_quota|credit_balance_exhausted|spend_limit_exceeded|usage_limit_exceeded/;

function classify(status: number, body: unknown): ProviderErrorKind {
  const code = `${str(body, 'error', 'code')} ${str(body, 'error', 'type')}`;
  // Gemini reports a bad key as 400 with this reason.
  if (list(body, 'error', 'details').some((d) => str(d, 'reason') === 'API_KEY_INVALID'))
    return 'auth';
  if (status === 401 || status === 403) return 'auth';
  if (status === 429) return SPENT.test(code) ? 'config' : 'rate-limit';
  if (status === 408 || status === 504) return 'timeout';
  if (status === 409 || status === 499 || status >= 500) return 'unavailable';
  return 'config';
}

function delay(headers: Headers | undefined, body: unknown): number | null {
  const ms = Number(headers?.get('retry-after-ms') || NaN);
  if (Number.isFinite(ms) && ms >= 0) return ms;
  const after = headers?.get('retry-after');
  if (after) {
    const seconds = Number(after);
    if (Number.isFinite(seconds) && seconds >= 0) return Math.round(seconds * 1000);
    const date = Date.parse(after);
    if (Number.isFinite(date)) return Math.max(0, date - Date.now());
  }
  // Gemini puts it in the body: google.rpc.RetryInfo { retryDelay: "12s" }.
  for (const d of list(body, 'error', 'details')) {
    const m = /^(\d+(?:\.\d+)?)s$/.exec(str(d, 'retryDelay'));
    if (m) return Math.round(Number(m[1]) * 1000);
  }
  const reset = Number(headers?.get('x-ratelimit-reset') || NaN);
  // OpenRouter: epoch milliseconds.
  return reset > 1e12 ? Math.max(0, reset - Date.now()) : null;
}

const HEADLINE: Record<ProviderErrorKind, string> = {
  auth: 'rejected the API key or its permissions',
  'rate-limit': 'is rate limiting this key',
  timeout: 'timed out',
  cancelled: 'request was cancelled',
  'invalid-output': 'returned unusable output',
  refused: 'declined the request',
  unavailable: 'is unavailable',
  config: 'rejected the request',
};

export function createHttp(o: HttpOptions): HttpClient {
  const clean = (text: string) => {
    let out = text;
    for (const s of o.secrets) if (s) out = out.replaceAll(s, '[api key]');
    return redactText(out)
      .replace(/\b(?:sk|pk|rk)-\S+/g, '[api key]')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 300);
  };

  const failure = (
    status: number,
    body: unknown,
    usage: Usage | null = null,
    headers?: Headers,
  ): ProviderError => {
    const kind = classify(status, body);
    const said = str(body, 'error', 'message') || str(body, 'error');
    // Bad-key errors can echo part of the key, so that text is never repeated.
    const echoesKey = kind === 'auth' && status !== 403;
    const detail = said && !echoesKey ? `: ${clean(said)}` : '.';
    const giveUp = ['x-should-retry', 'should-retry'].some((h) => headers?.get(h) === 'false');
    return new ProviderError(kind, `${o.label} ${HEADLINE[kind]} (HTTP ${status})${detail}`, {
      retryAfterMs: delay(headers, body),
      usage,
      ...(giveUp ? { retryable: false } : {}),
    });
  };

  const broken = (error: unknown, signal: AbortSignal): ProviderError => {
    if (signal.aborted) {
      const timedOut = (signal.reason as Error | undefined)?.name === 'TimeoutError';
      return timedOut
        ? new ProviderError('timeout', `${o.label} did not answer in time.`)
        : new ProviderError('cancelled', `The ${o.label} request was cancelled.`);
    }
    const code = str(error, 'cause', 'code') || str(error, 'code');
    if (/TIMEOUT|ETIMEDOUT/.test(code))
      return new ProviderError('timeout', `${o.label} did not answer in time (${code}).`);
    // The raw message is dropped: it can quote request headers.
    const hint = o.unreachableHint ? ` ${o.unreachableHint}` : '';
    return new ProviderError(
      'unavailable',
      `Could not reach ${o.label}${code ? ` (${code})` : ''}.${hint}`,
    );
  };

  const text = async (path: string, init: HttpInit): Promise<string> => {
    let res: Response;
    let body: string;
    try {
      init.signal.throwIfAborted();
      res = await o.fetchImpl(o.baseUrl + path, {
        method: init.body === undefined ? 'GET' : 'POST',
        headers: {
          accept: 'application/json',
          ...(init.body === undefined ? {} : { 'content-type': 'application/json' }),
          ...o.headers,
        },
        ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
        signal: init.signal,
        // Key headers would follow a redirect to another host.
        redirect: 'error',
      });
      body = await res.text();
    } catch (error) {
      throw broken(error, init.signal);
    }
    if (res.ok) return body;
    let parsed: unknown;
    try {
      parsed = JSON.parse(body);
    } catch {
      parsed = undefined;
    }
    throw failure(res.status, parsed, null, res.headers);
  };

  return {
    text,
    failure: (status, body, usage) => failure(status, body, usage),
    json: async (path, init) => {
      const body = await text(path, init);
      try {
        return JSON.parse(body) as unknown;
      } catch {
        throw new ProviderError(
          'unavailable',
          `${o.label} answered with something other than JSON. A proxy may be in the way, or the base URL may be wrong.`,
        );
      }
    },
  };
}
