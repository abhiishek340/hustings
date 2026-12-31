import {
  waitingOn,
  isTerminal,
  type ProviderId,
  type Route,
  type SessionState,
  type Settings,
  type TaskKind,
  type TaskSpec,
  type Usage,
} from '@hustings/core';
import { createProvider, ProviderError, type Provider } from './providers/index.ts';
import { loadEnv, type Env } from './config.ts';
import { AppError } from './errors.ts';
import type { Service } from './service.ts';

const MAX_OUTPUT: Record<TaskKind, number> = {
  intake: 4000,
  research: 8000,
  analysis: 6000,
  'peer-review': 8000,
  disagreement: 5000,
  debate: 4000,
  'red-team': 8000,
  verify: 6000,
  synthesis: 12000,
  followup: 3000,
};

export function routeFor(
  settings: Settings,
  t: Pick<TaskSpec, 'kind' | 'advisorId'>,
): Route | null {
  return (
    (t.advisorId ? settings.advisorRoutes[t.advisorId] : undefined) ??
    settings.routes[t.kind] ??
    settings.defaultRoute
  );
}

/** Providers often answer with a dated name: a price for "model-x" also covers "model-x-20260101". */
export function priceOf(
  model: string,
  prices: Settings['prices'],
): Settings['prices'][string] | undefined {
  return prices[model] ?? prices[model.replace(/-(?:\d{8}|\d{4}-\d{2}-\d{2})$/, '')];
}

export function withEstimate(usage: Usage, settings: Settings): Usage {
  const price = usage.model ? priceOf(usage.model, settings.prices) : undefined;
  if (!price || usage.inputTokens === null || usage.outputTokens === null) return usage;
  return {
    ...usage,
    estimatedCostUsd: (usage.inputTokens * price.input + usage.outputTokens * price.output) / 1e6,
  };
}

export interface WorkerOptions {
  env?: Env;
  makeProvider?: (id: ProviderId, env: Env) => Provider;
  sleep?: (ms: number, signal: AbortSignal) => Promise<void>;
}

/** Drives API-mode sessions with bounded concurrency. One runner per session; cancellation aborts in-flight requests. */
export class Worker {
  private readonly running = new Map<string, { abort: AbortController; done: Promise<void> }>();
  private readonly svc: Service;
  private readonly opts: WorkerOptions;
  constructor(svc: Service, opts: WorkerOptions = {}) {
    this.svc = svc;
    this.opts = opts;
  }

  isRunning(id: string): boolean {
    return this.running.has(id);
  }
  /** Starts, or does nothing if already running. */
  start(id: string): Promise<void> {
    const existing = this.running.get(id);
    if (existing) return existing.done;
    const abort = new AbortController();
    const done = this.loop(id, abort.signal)
      .catch((e: unknown) => {
        if (!abort.signal.aborted) console.error(`[worker] ${id}: ${(e as Error).message}`);
      })
      .finally(() => {
        this.running.delete(id);
      });
    this.running.set(id, { abort, done });
    return done;
  }
  async stop(id: string): Promise<void> {
    const r = this.running.get(id);
    r?.abort.abort();
    await r?.done;
  }
  async stopAll(): Promise<void> {
    await Promise.all([...this.running.keys()].map((id) => this.stop(id)));
  }

  private async loop(id: string, signal: AbortSignal): Promise<void> {
    const active = new Map<string, Promise<void>>();
    try {
      while (!signal.aborted) {
        const ready = this.svc.ready(id);
        const s = this.svc.store.state(id);
        if (s.phase === 'PAUSED' || s.phase === 'CANCELLED' || s.phase === 'FAILED') break;
        for (const t of ready) {
          if (active.size >= s.config.concurrency) break;
          if (active.has(t.spec.id)) continue;
          active.set(
            t.spec.id,
            this.runTask(id, t.spec, s, signal).finally(() => active.delete(t.spec.id)),
          );
        }
        if (!active.size) {
          if (isTerminal(s.phase) || waitingOn(s) !== 'tasks') break;
          if (!ready.length) break;
        }
        await Promise.race(active.values());
      }
    } finally {
      await Promise.allSettled(active.values());
      if (signal.aborted && this.svc.store.hasSession(id))
        this.svc.releaseRunning(id, 'The worker stopped');
    }
  }

  private async runTask(
    id: string,
    spec: TaskSpec,
    s: SessionState,
    signal: AbortSignal,
  ): Promise<void> {
    const settings = this.svc.store.settings();
    const env = this.opts.env ?? loadEnv();
    const make = this.opts.makeProvider ?? ((p: ProviderId, e: Env) => createProvider(p, e));
    const route = routeFor(settings, spec);
    const claimed = this.svc.claim(id, spec.id, route ? `${route.provider}/${route.model}` : 'api');
    if (!claimed) return;
    const attempt = this.svc.store.state(id).tasks[spec.id]?.attempts ?? 1;
    const timeout = AbortSignal.timeout(s.config.taskTimeoutMs);
    const both = AbortSignal.any([signal, timeout]);
    try {
      if (!route)
        throw new ProviderError(
          'config',
          'No model is configured. Choose a provider and model in Settings.',
        );
      const provider = make(route.provider, env);
      if (spec.kind === 'research' && !(await this.gather(id, provider, route, both))) {
        await this.svc.submit(id, spec.id, {
          findings: [],
          unanswered: [],
          searchNotes: `No web search was run: ${provider.search ? 'the search returned nothing usable' : `${route.provider} has no search tool in this app`}, and no readable documents or links were attached.`,
        });
        return;
      }
      const brief = this.svc.brief(id, spec.id);
      const last = this.svc.store.state(id).tasks[spec.id]?.error;
      const { TASK_OUTPUTS } = await import('@hustings/core');
      const r = await provider.complete({
        model: route.model,
        system: brief.system,
        schema: TASK_OUTPUTS[spec.kind],
        schemaName: spec.kind.replaceAll('-', '_'),
        maxOutputTokens: MAX_OUTPUT[spec.kind],
        signal: both,
        prompt:
          attempt > 1 && last
            ? `${brief.prompt}\n\n# Your previous answer was rejected\n${last}\nFix these problems and answer again in full.`
            : brief.prompt,
      });
      await this.svc.submit(id, spec.id, r.data, withEstimate(r.usage, settings), both);
    } catch (e) {
      if (signal.aborted) return; // released by the loop
      if (e instanceof AppError && e.status === 409) return;
      const p =
        e instanceof ProviderError
          ? e
          : timeout.aborted
            ? new ProviderError(
                'timeout',
                `No answer within ${Math.round(s.config.taskTimeoutMs / 1000)} seconds`,
              )
            : null;
      const retry = (p?.retryable ?? false) && attempt < s.config.maxAttempts;
      if (retry)
        await (this.opts.sleep ?? sleep)(
          p?.retryAfterMs ?? Math.min(30_000, 1500 * 2 ** attempt),
          signal,
        );
      this.svc.fail(
        id,
        spec.id,
        (e as Error).message,
        retry,
        p?.usage ? withEstimate(p.usage, settings) : null,
      );
    }
  }

  /** Searches with the configured provider only, then reads the pages locally so quotes can be checked. */
  private async gather(
    id: string,
    provider: Provider,
    route: Route,
    signal: AbortSignal,
  ): Promise<boolean> {
    const s = this.svc.store.state(id);
    const urls: string[] = [];
    if (provider.search && s.intake) {
      const queries = [
        s.intake.statement,
        ...s.intake.missingInformation.slice(0, s.config.depth === 'deep' ? 3 : 1),
      ];
      for (const query of queries) {
        try {
          const r = await provider.search({ model: route.model, query, signal });
          urls.push(...r.hits.map((h) => h.url));
        } catch (e) {
          if (signal.aborted) throw e;
          if (e instanceof ProviderError && (e.kind === 'auth' || e.kind === 'config')) throw e;
          this.svc.store.putSource(id, {
            ref: `search:${query.slice(0, 80)}`,
            title: 'Web search',
            text: null,
            note: (e as Error).message,
          });
        }
      }
    }
    await this.svc.prepareSources(
      id,
      signal,
      [...new Set(urls)].slice(0, s.config.depth === 'deep' ? 12 : 6),
    );
    return this.svc.store.sources(id).some((x) => x.text !== null);
  }
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const t = setTimeout(done, ms);
    function done() {
      clearTimeout(t);
      signal.removeEventListener('abort', done);
      resolve();
    }
    signal.addEventListener('abort', done, { once: true });
  });
}
