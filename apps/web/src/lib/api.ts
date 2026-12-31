import type {
  AdvisorProfile,
  CouncilTemplate,
  CreateSession,
  DocumentInfo,
  DoctorCheck,
  EstimateRequest,
  EstimateResponse,
  MemoryEntry,
  MemoryInput,
  Meta,
  OutcomeHypothesis,
  OutcomeRecord,
  OutcomeReview,
  ProviderStatus,
  SessionAction,
  SessionEvent,
  SessionSummary,
  Settings,
  UsageRow,
  Workspace,
} from '@hustings/core';
import { useCallback, useEffect, useState } from 'react';
import type { z } from 'zod';

export class ApiFailure extends Error {
  status: number;
  code: string;
  details: unknown;
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      ...(body === undefined
        ? {}
        : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
    });
  } catch {
    throw new ApiFailure(
      0,
      'offline',
      'The Hustings server is not answering. Check that it is still running in your terminal, then try again.',
    );
  }
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    /* a proxy or crash page; handled below */
  }
  if (!res.ok) {
    const e = (data as { error?: { code?: string; message?: string; details?: unknown } } | null)
      ?.error;
    throw new ApiFailure(
      res.status,
      e?.code ?? 'http',
      e?.message ??
        (res.status >= 500
          ? 'The Hustings server is not answering. Check that it is still running in your terminal, then try again.'
          : `Request failed (${res.status}).`),
      e?.details,
    );
  }
  return data as T;
}

type Ok = { ok: true };
const seg = encodeURIComponent;
const query = (q: Record<string, string | undefined>) => {
  const p = new URLSearchParams(
    Object.entries(q).filter((x): x is [string, string] => Boolean(x[1])),
  );
  return p.size ? `?${p}` : '';
};

/** Read paths, used as cache keys by useApi. */
export const paths = {
  meta: '/meta',
  doctor: '/doctor',
  advisors: '/advisors',
  versions: (id: string) => `/advisors/${seg(id)}/versions`,
  councils: '/councils',
  workspaces: '/workspaces',
  memory: (ws: string, q = '') => `/workspaces/${seg(ws)}/memory${query({ q })}`,
  documents: (ws: string) => `/workspaces/${seg(ws)}/documents`,
  sessions: (workspaceId?: string, q = '') => `/sessions${query({ workspaceId, q })}`,
  outcomes: (workspaceId?: string) => `/outcomes${query({ workspaceId })}`,
  usage: (workspaceId?: string) => `/usage${query({ workspaceId })}`,
  settings: '/settings',
  providers: '/providers',
};
export interface Reads {
  meta: Meta;
  doctor: { checks: DoctorCheck[] };
  advisors: AdvisorProfile[];
  councils: CouncilTemplate[];
  workspaces: Workspace[];
  memory: MemoryEntry[];
  documents: DocumentInfo[];
  sessions: SessionSummary[];
  outcomes: OutcomeRecord[];
  usage: UsageRow[];
  settings: Settings;
  providers: ProviderStatus[];
}

export const api = {
  events: (id: string, after = 0) =>
    call<SessionEvent[]>('GET', `/sessions/${seg(id)}/events?after=${after}`),
  createSession: (b: CreateSession) => call<SessionSummary>('POST', '/sessions', b),
  deleteSession: (id: string) => call<Ok>('DELETE', `/sessions/${seg(id)}`),
  act: (id: string, a: SessionAction) =>
    call<{ ok: true; sessionId: string }>('POST', `/sessions/${seg(id)}/actions`, a),
  estimate: (b: z.input<typeof EstimateRequest>) => call<EstimateResponse>('POST', '/estimate', b),
  createAdvisor: (a: AdvisorProfile) => call<AdvisorProfile>('POST', '/advisors', a),
  saveAdvisor: (a: AdvisorProfile) => call<AdvisorProfile>('PUT', `/advisors/${seg(a.id)}`, a),
  enableAdvisor: (id: string, enabled: boolean) =>
    call<AdvisorProfile>('PATCH', `/advisors/${seg(id)}`, { enabled }),
  deleteAdvisor: (id: string) => call<Ok>('DELETE', `/advisors/${seg(id)}`),
  saveCouncil: (c: CouncilTemplate) => call<CouncilTemplate>('PUT', `/councils/${seg(c.id)}`, c),
  deleteCouncil: (id: string) => call<Ok>('DELETE', `/councils/${seg(id)}`),
  createWorkspace: (b: { name: string; description: string }) =>
    call<Workspace>('POST', '/workspaces', b),
  updateWorkspace: (id: string, b: { name?: string; description?: string }) =>
    call<Workspace>('PATCH', `/workspaces/${seg(id)}`, b),
  deleteWorkspace: (id: string) => call<Ok>('DELETE', `/workspaces/${seg(id)}`),
  addMemory: (ws: string, b: z.infer<typeof MemoryInput>) =>
    call<MemoryEntry>('POST', `/workspaces/${seg(ws)}/memory`, b),
  saveMemory: (id: string, b: z.infer<typeof MemoryInput>) =>
    call<MemoryEntry>('PUT', `/memory/${seg(id)}`, b),
  deleteMemory: (id: string) => call<Ok>('DELETE', `/memory/${seg(id)}`),
  addDocument: (ws: string, b: { name: string; contentBase64: string } | { url: string }) =>
    call<DocumentInfo>('POST', `/workspaces/${seg(ws)}/documents`, b),
  deleteDocument: (id: string) => call<Ok>('DELETE', `/documents/${seg(id)}`),
  recordOutcome: (id: string, h: OutcomeHypothesis) =>
    call<OutcomeRecord>('PUT', `/sessions/${seg(id)}/outcome`, h),
  reviewOutcome: (id: string, r: OutcomeReview) =>
    call<OutcomeRecord>('POST', `/sessions/${seg(id)}/outcome/reviews`, r),
  saveSettings: (s: Settings) => call<Settings>('PUT', '/settings', s),
  testProvider: (id: string) =>
    call<{ ok: boolean; message: string; models: string[] }>('POST', `/providers/${seg(id)}/test`),
  exportUrl: (
    id: string,
    format: 'md' | 'html' | 'json' | 'pdf',
    o: { redact?: boolean; money?: boolean; terms?: string } = {},
  ) =>
    `/api/sessions/${seg(id)}/export${query({ format, ...(o.redact ? { redact: '1' } : {}), ...(o.money ? { money: '1' } : {}), ...(o.terms ? { terms: o.terms } : {}) })}`,
};

/* A tiny read cache: enough to share advisors and workspaces between screens, nothing more. */
const cache = new Map<string, unknown>();
const listeners = new Set<(prefix: string) => void>();
export function invalidate(...prefixes: string[]): void {
  for (const p of prefixes) {
    for (const k of cache.keys()) if (k.startsWith(p)) cache.delete(k);
    listeners.forEach((l) => l(p));
  }
}

export interface Loaded<T> {
  data: T | null;
  error: ApiFailure | null;
  loading: boolean;
  reload: () => void;
}
/** `path` null skips the request. */
export function useApi<T>(path: string | null): Loaded<T> {
  const [tick, setTick] = useState(0);
  const [result, setResult] = useState<{
    path: string | null;
    data: T | null;
    error: ApiFailure | null;
  }>({ path: null, data: null, error: null });
  const reload = useCallback(() => {
    if (path) cache.delete(path);
    setTick((t) => t + 1);
  }, [path]);
  useEffect(() => {
    if (!path) return;
    let live = true;
    call<T>('GET', path).then(
      (data) => {
        cache.set(path, data);
        if (live) setResult({ path, data, error: null });
      },
      (error: ApiFailure) => live && setResult({ path, data: null, error }),
    );
    const onInvalidate = (p: string) => path.startsWith(p) && setTick((t) => t + 1);
    listeners.add(onInvalidate);
    return () => {
      live = false;
      listeners.delete(onInvalidate);
    };
  }, [path, tick]);
  const mine = result.path === path;
  const data = path ? (mine ? result.data : ((cache.get(path) as T | undefined) ?? null)) : null;
  const error = mine ? result.error : null;
  return { data, error, loading: Boolean(path) && !data && !error, reload };
}
