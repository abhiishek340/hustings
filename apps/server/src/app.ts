import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import fastifyStatic from '@fastify/static';
import { z, ZodError } from 'zod';
import {
  AdvisorProfile,
  CouncilTemplate,
  DEPTHS,
  EstimateRequest,
  MemoryInput,
  PROVIDER_IDS,
  Settings,
  estimateRequests,
  redactText,
  usageTotals,
  type EstimateResponse,
  type Meta,
  type ProviderId,
  type ProviderStatus,
  type UsageRow,
} from '@hustings/core';
import {
  AppError,
  createProvider,
  doctor,
  exportSession,
  fetchPublicUrl,
  findBrowser,
  invalid,
  loadEnv,
  MAX_DOCUMENT_BYTES,
  notFound,
  parseDocument,
  providerCatalog,
  ProviderError,
  type Env,
  type Service,
  type Worker,
} from '@hustings/engine';

export interface AppOptions {
  service: Service;
  worker: Worker;
  version: string;
  env?: () => Env;
  webRoot?: string | null;
  /** How often to look for events written by other processes (Claude Code's CLI and MCP server). */
  pollMs?: number;
  /** Extra allowed origin, used by the Vite dev server. */
  devOrigin?: string;
}

const CSP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'";
const LOOPBACK = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i;
const MAX_UPLOAD = MAX_DOCUMENT_BYTES;

const params = (req: FastifyRequest) => req.params as { id: string };
const query = (req: FastifyRequest) => req.query as Record<string, string | undefined>;

export function buildApp(o: AppOptions): FastifyInstance {
  const { service: svc, worker } = o;
  const store = svc.store;
  const env = o.env ?? (() => loadEnv());
  const app = fastify({
    logger: false,
    bodyLimit: Math.ceil(MAX_UPLOAD * 1.4),
    forceCloseConnections: true,
  });

  /* ---- security: loopback only, no cross-origin writes, no DNS rebinding */
  app.addHook('onRequest', async (req, reply) => {
    reply
      .header('X-Content-Type-Options', 'nosniff')
      .header('Referrer-Policy', 'no-referrer')
      .header('Content-Security-Policy', CSP)
      .header('Cross-Origin-Resource-Policy', 'same-origin');
    const host = req.headers.host ?? '';
    if (!LOOPBACK.test(host))
      throw new AppError(403, 'bad-host', 'This server only answers on localhost');
    const origin = req.headers.origin;
    if (origin && origin !== `http://${host}` && origin !== o.devOrigin)
      throw new AppError(403, 'bad-origin', 'Requests from other sites are not allowed');
    if (req.headers['sec-fetch-site'] === 'cross-site')
      throw new AppError(403, 'bad-origin', 'Requests from other sites are not allowed');
    if (req.url.startsWith('/api/')) reply.header('Cache-Control', 'no-store');
    if (
      !['GET', 'HEAD', 'DELETE'].includes(req.method) &&
      !(req.headers['content-type'] ?? '').startsWith('application/json')
    )
      throw new AppError(415, 'json-only', 'Send JSON with Content-Type: application/json');
  });

  app.setErrorHandler((err: unknown, _req, reply) => {
    if (err instanceof ZodError)
      return reply.status(400).send({
        error: {
          code: 'invalid',
          message: err.issues[0]
            ? `${err.issues[0].path.join('.') || 'Request'}: ${err.issues[0].message}`
            : 'Invalid request',
          details: err.issues.slice(0, 20),
        },
      });
    if (err instanceof AppError)
      return reply
        .status(err.status)
        .send({ error: { code: err.code, message: err.message, details: err.details } });
    const status = (err as { statusCode?: number }).statusCode;
    if (status && status < 500)
      return reply
        .status(status)
        .send({ error: { code: 'invalid', message: (err as Error).message } });
    console.error('[server]', redactText((err as Error).stack ?? String(err)));
    return reply.status(500).send({
      error: {
        code: 'internal',
        message: 'Something went wrong in the local server. The terminal shows the details.',
      },
    });
  });

  const kick = (id: string) => {
    const s = store.summary(id);
    if (s.executor === 'api' && !s.isExample) void worker.start(id);
  };
  const readyProviders = () => {
    const s = store.settings();
    const has = new Set(
      providerCatalog(env())
        .filter((p) => p.hasKey)
        .map((p) => p.id),
    );
    const used = [
      s.defaultRoute,
      ...Object.values(s.routes),
      ...Object.values(s.advisorRoutes),
    ].flatMap((r) => (r ? [r.provider] : []));
    return [...new Set(used)].filter((p) => has.has(p));
  };

  app.get('/api/meta', async (): Promise<Meta> => {
    const browser = findBrowser(env());
    return {
      version: o.version,
      dataDir: store.path,
      readyProviders: readyProviders(),
      pdf: {
        available: !!browser,
        reason: browser ? '' : 'PDF export needs Chrome, Edge or Chromium on this computer.',
      },
    };
  });
  app.get('/api/doctor', async (req) => ({
    checks: await doctor(env(), svc, req.socket.localPort),
  }));

  /* ---- advisors and councils */
  const lib = svc.library;
  app.get('/api/advisors', async () => lib.advisors());
  app.post('/api/advisors', async (req, reply) =>
    reply.status(201).send(lib.create(AdvisorProfile.parse(req.body))),
  );
  app.put('/api/advisors/:id', async (req) =>
    lib.update(params(req).id, AdvisorProfile.parse(req.body)),
  );
  app.patch('/api/advisors/:id', async (req) =>
    lib.setEnabled(params(req).id, z.object({ enabled: z.boolean() }).parse(req.body).enabled),
  );
  app.delete('/api/advisors/:id', async (req) => (lib.remove(params(req).id), { ok: true }));
  app.get('/api/advisors/:id/versions', async (req) => lib.versions(params(req).id));
  app.get('/api/councils', async () => lib.councils());
  app.put('/api/councils/:id', async (req) => {
    const c = CouncilTemplate.parse(req.body);
    if (c.id !== params(req).id) throw invalid('The id in the body and the address must match');
    if (lib.builtInCouncils.has(c.id))
      throw new AppError(
        409,
        'conflict',
        'Built-in councils cannot be overwritten. Save yours under another id.',
      );
    return lib.saveCouncil(c);
  });
  app.delete('/api/councils/:id', async (req) => (lib.removeCouncil(params(req).id), { ok: true }));

  /* ---- workspaces, memory, documents */
  const Ws = z.object({
    name: z.string().trim().min(1).max(80),
    description: z.string().max(1000).default(''),
  });
  app.get('/api/workspaces', async () => store.workspaces());
  app.post('/api/workspaces', async (req, reply) => {
    const w = Ws.parse(req.body);
    return reply.status(201).send(store.createWorkspace(w.name, w.description));
  });
  app.patch('/api/workspaces/:id', async (req) =>
    store.updateWorkspace(
      params(req).id,
      z
        .object({
          name: z.string().trim().min(1).max(80).optional(),
          description: z.string().max(1000).optional(),
        })
        .parse(req.body),
    ),
  );
  app.delete('/api/workspaces/:id', async (req) => {
    const { id } = params(req);
    await Promise.all(store.sessions({ workspaceId: id }).map((s) => worker.stop(s.id)));
    store.deleteWorkspace(id);
    return { ok: true };
  });
  app.get(
    '/api/workspaces/:id/memory',
    async (req) => (store.workspace(params(req).id), store.memory(params(req).id, query(req)['q'])),
  );
  app.post('/api/workspaces/:id/memory', async (req, reply) =>
    reply.status(201).send(store.addMemory(params(req).id, MemoryInput.parse(req.body))),
  );
  app.put(
    '/api/memory/:id',
    async (req) => (
      store.memoryEntry(params(req).id),
      store.updateMemory(params(req).id, MemoryInput.parse(req.body))
    ),
  );
  app.delete('/api/memory/:id', async (req) => (store.deleteMemory(params(req).id), { ok: true }));
  app.get(
    '/api/workspaces/:id/documents',
    async (req) => (store.workspace(params(req).id), store.documents(params(req).id)),
  );
  app.post('/api/workspaces/:id/documents', async (req, reply) => {
    const body = z
      .union([
        z.object({ url: z.url() }),
        z.object({ name: z.string().trim().min(1).max(200), contentBase64: z.base64() }),
      ])
      .parse(req.body);
    const { id } = params(req);
    store.workspace(id);
    try {
      if ('url' in body) {
        const hosts = store.settings().allowedHosts;
        const page = await fetchPublicUrl(body.url, {
          signal: AbortSignal.timeout(30_000),
          ...(hosts.length ? { allowedHosts: hosts } : {}),
        });
        return reply.status(201).send(
          store.addDocument(id, {
            name: page.title || body.url,
            kind: page.kind,
            sourceUrl: body.url,
            bytes: page.bytes,
            text: page.text,
          }),
        );
      }
      const bytes = Buffer.from(body.contentBase64, 'base64');
      if (bytes.length > MAX_UPLOAD)
        throw new AppError(413, 'too-large', 'Files can be up to 10 MB');
      const name = body.name.replace(/[\\/]/g, '_');
      const doc = await parseDocument(name, bytes);
      return reply.status(201).send(
        store.addDocument(id, {
          name,
          kind: doc.kind,
          sourceUrl: null,
          bytes: bytes.length,
          text: doc.text,
        }),
      );
    } catch (e) {
      if (e instanceof AppError || e instanceof ZodError) throw e;
      throw new AppError(422, 'unreadable', (e as Error).message);
    }
  });
  app.delete(
    '/api/documents/:id',
    async (req) => (store.deleteDocument(params(req).id), { ok: true }),
  );

  /* ---- sessions */
  app.get('/api/sessions', async (req) => {
    const q = query(req);
    return store.sessions({
      ...(q['workspaceId'] ? { workspaceId: q['workspaceId'] } : {}),
      ...(q['q'] ? { q: q['q'] } : {}),
    });
  });
  app.post('/api/sessions', async (req, reply) => {
    if ((req.body as { executor?: string } | null)?.executor === 'api' && !readyProviders().length)
      throw new AppError(
        409,
        'no-provider',
        'API mode needs a provider key and a default model. Set them in Settings, or run this session from Claude Code.',
      );
    const s = svc.create(req.body);
    kick(s.id);
    return reply.status(201).send(s);
  });
  app.post('/api/estimate', async (req): Promise<EstimateResponse> => {
    const e = EstimateRequest.parse(req.body);
    const p = DEPTHS[e.depth === 'custom' ? 'standard' : e.depth];
    const clean = (x: object | undefined) =>
      Object.fromEntries(Object.entries(x ?? {}).filter(([, v]) => v !== undefined));
    const est = estimateRequests(
      {
        strategy: 'council',
        seats: e.seats ?? p.seats,
        stages: { ...p.stages, ...clean(e.stages) },
        budget: { ...p.budget, ...clean(e.budget) },
      },
      e.hasIntake,
    );
    // Cost is only shown when this machine has history to base it on.
    const s = store.settings();
    const price = s.defaultRoute ? s.prices[s.defaultRoute.model] : undefined;
    const past = usageRows(undefined).filter(
      (r) => r.model === s.defaultRoute?.model && r.inputTokens !== null && r.requests > 0,
    );
    const n = past.reduce((a, r) => a + r.requests, 0);
    if (!price || n < 5)
      return {
        ...est,
        costUsd: null,
        costNote: price
          ? 'Cost estimates appear after a few API requests on this model.'
          : 'Enter prices in Settings to see cost estimates. Claude Code sessions count toward your Claude plan limits.',
      };
    const per =
      past.reduce(
        (a, r) =>
          a + ((r.inputTokens ?? 0) * price.input + (r.outputTokens ?? 0) * price.output) / 1e6,
        0,
      ) / n;
    return {
      ...est,
      costUsd: { min: est.min * per, max: est.max * per },
      costNote: `Based on your average of $${per.toFixed(4)} per request over ${n} requests.`,
    };
  });
  app.get('/api/sessions/:id/events', async (req) => {
    const { id } = params(req);
    if (!store.hasSession(id)) throw notFound('That session');
    return store.events(id, Number(query(req)['after'] ?? 0) || 0);
  });
  app.get('/api/sessions/:id/stream', (req, reply) => stream(req, reply));
  app.post('/api/sessions/:id/actions', async (req) => {
    const { id } = params(req);
    const type = (req.body as { type?: string } | null)?.type;
    const r = svc.act(id, req.body);
    if (type === 'pause' || type === 'cancel') await worker.stop(id);
    else kick(r.sessionId);
    return r;
  });
  app.delete('/api/sessions/:id', async (req) => {
    await worker.stop(params(req).id);
    store.deleteSession(params(req).id);
    return { ok: true };
  });
  app.get('/api/sessions/:id/export', async (req, reply) => {
    const q = query(req);
    const events = store.events(params(req).id);
    if (!events.length) throw notFound('That session');
    const redact =
      q['redact'] === '1' || q['terms'] || q['money'] === '1'
        ? { money: q['money'] === '1', terms: (q['terms'] ?? '').split(',').filter(Boolean) }
        : null;
    const f = await exportSession(events, q['format'] ?? 'md', redact);
    return reply
      .header('Content-Type', f.type)
      .header('Content-Disposition', `attachment; filename="${f.name}"`)
      .send(f.body);
  });

  const clients = new Set<() => void>();
  function stream(req: FastifyRequest, reply: FastifyReply) {
    const { id } = params(req);
    if (!store.hasSession(id)) throw notFound('That session');
    let last = Number(req.headers['last-event-id'] ?? query(req)['after'] ?? 0) || 0;
    reply.hijack();
    const res = reply.raw;
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-store',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      'X-Content-Type-Options': 'nosniff',
    });
    res.write('retry: 1500\n\n');
    const flush = () => {
      try {
        if (!store.hasSession(id)) {
          res.write('event: gone\ndata: {}\n\n');
          return close();
        }
        if (store.lastSeq(id) <= last) return;
        for (const e of store.events(id, last)) {
          res.write(`event: session\nid: ${e.seq}\ndata: ${JSON.stringify(e)}\n\n`);
          last = e.seq;
        }
      } catch (e) {
        console.error('[stream]', (e as Error).message);
        close();
      }
    };
    const poll = setInterval(flush, o.pollMs ?? 350);
    const beat = setInterval(() => res.write(': keep-alive\n\n'), 20_000);
    function close() {
      clearInterval(poll);
      clearInterval(beat);
      clients.delete(close);
      res.end();
    }
    clients.add(close);
    req.raw.on('close', close);
    flush();
  }
  app.addHook('preClose', async () => clients.forEach((c) => c()));

  /* ---- outcomes, usage, settings */
  app.get('/api/outcomes', async (req) => store.outcomes(query(req)['workspaceId']));
  app.put('/api/sessions/:id/outcome', async (req) => svc.recordOutcome(params(req).id, req.body));
  app.post('/api/sessions/:id/outcome/reviews', async (req) =>
    svc.reviewOutcome(params(req).id, req.body),
  );

  function usageRows(workspaceId: string | undefined): UsageRow[] {
    return store
      .sessions(workspaceId ? { workspaceId } : {})
      .filter((s) => !s.isExample)
      .flatMap((sum) => {
        const s = store.state(sum.id);
        const total = usageTotals(s);
        const groups = new Map<string, UsageRow>();
        for (const u of Object.values(s.tasks).flatMap((t) => t.usage)) {
          const key = `${u.provider}|${u.model}`;
          const g = groups.get(key) ?? {
            sessionId: s.id,
            title: s.title,
            at: s.createdAt,
            provider: u.provider,
            model: u.model,
            requests: 0,
            inputTokens: null,
            outputTokens: null,
            estimatedCostUsd: null,
            reportedCostUsd: null,
            durationMs: null,
            retries: groups.size ? 0 : total.retries,
          };
          g.requests++;
          for (const k of [
            'inputTokens',
            'outputTokens',
            'estimatedCostUsd',
            'reportedCostUsd',
            'durationMs',
          ] as const)
            if (u[k] !== null) g[k] = (g[k] ?? 0) + u[k];
          groups.set(key, g);
        }
        return [...groups.values()];
      });
  }
  app.get('/api/usage', async (req) => usageRows(query(req)['workspaceId']));
  app.get('/api/settings', async () => store.settings());
  app.put('/api/settings', async (req) => store.saveSettings(Settings.parse(req.body)));

  const checked = () => store.get<Partial<Record<ProviderId, string>>>('provider-checks', {});
  app.get('/api/providers', async (): Promise<ProviderStatus[]> =>
    providerCatalog(env()).map((p) => ({ ...p, lastVerifiedAt: checked()[p.id] ?? null })),
  );
  app.post('/api/providers/:id/test', async (req) => {
    const id = z.enum(PROVIDER_IDS).parse(params(req).id);
    try {
      const models = await createProvider(id, env()).listModels(AbortSignal.timeout(15_000));
      store.set('provider-checks', { ...checked(), [id]: new Date().toISOString() });
      return {
        ok: true,
        message: `Connected. ${models.length} model${models.length === 1 ? '' : 's'} available.`,
        models,
      };
    } catch (e) {
      return {
        ok: false,
        message: e instanceof ProviderError ? e.message : redactText((e as Error).message),
        models: [],
      };
    }
  });

  app.all('/api/*', async () => {
    throw notFound('That API route');
  });

  /* ---- the web app */
  if (o.webRoot && existsSync(join(o.webRoot, 'index.html'))) {
    const index = readFileSync(join(o.webRoot, 'index.html'), 'utf8');
    void app.register(fastifyStatic, {
      root: o.webRoot,
      index: false,
      wildcard: true,
      setHeaders: (res, path) => {
        res.header(
          'Cache-Control',
          path.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
        );
      },
    });
    app.get('/', async (_req, reply) =>
      reply.type('text/html').header('Cache-Control', 'no-cache').send(index),
    );
    app.setNotFoundHandler((req, reply) => {
      if (req.method === 'GET' && (req.headers.accept ?? '').includes('text/html'))
        return reply.type('text/html').header('Cache-Control', 'no-cache').send(index);
      return reply.status(404).send({ error: { code: 'not-found', message: 'Not found' } });
    });
  } else {
    app.get('/', async (_req, reply) =>
      reply
        .type('text/plain')
        .send(
          'The web app is not built yet. Run "pnpm build", or use "pnpm start", which builds it for you.\n',
        ),
    );
  }
  return app;
}
