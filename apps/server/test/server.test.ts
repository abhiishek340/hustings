import { mkdtempSync, rmSync } from 'node:fs';
import { request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { Service, Worker } from '@hustings/engine';
import { buildApp } from '../src/app.ts';
import { intake } from '../../../tests/helpers.ts';

let dir: string;
let svc: Service;
let app: FastifyInstance;
const SECRET = 'sk-test-abcdefghijklmnopqrstuvwxyz';
const LOCAL = { host: 'localhost:4317' };

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'hustings-server-'));
  svc = new Service({ dbPath: join(dir, 'db.sqlite') });
  app = buildApp({
    service: svc,
    worker: new Worker(svc, { env: {} }),
    version: '0',
    env: () => ({ OPENAI_API_KEY: SECRET }),
    webRoot: null,
    pollMs: 15,
  });
});
afterEach(async () => {
  await app.close();
  svc.close();
  rmSync(dir, { recursive: true, force: true });
});
const call = (
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  url: string,
  body?: unknown,
  headers: Record<string, string> = {},
) =>
  app.inject({
    method,
    url,
    headers: {
      ...LOCAL,
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      ...headers,
    },
    ...(body === undefined ? {} : { payload: JSON.stringify(body) }),
  });
const make = async (over: object = {}) =>
  (
    await call('POST', '/api/sessions', {
      question: 'Should we raise the price?',
      executor: 'claude-code',
      intake: intake(),
      ...over,
    })
  ).json<{ id: string }>().id;

describe('request safety', () => {
  it.each(['evil.example', 'localhost.evil.example', '169.254.169.254', '127.0.0.1.nip.io:4317'])(
    'refuses host %s (DNS rebinding)',
    async (host) =>
      expect((await call('GET', '/api/meta', undefined, { host })).statusCode).toBe(403),
  );
  it.each(['localhost:4317', '127.0.0.1:4317', '[::1]:4317'])('accepts host %s', async (host) =>
    expect((await call('GET', '/api/meta', undefined, { host })).statusCode).toBe(200),
  );
  it('refuses other origins, including other local ports', async () => {
    for (const origin of ['https://evil.example', 'http://localhost:9999', 'null'])
      expect(
        (await call('POST', '/api/workspaces', { name: 'x' }, { origin })).statusCode,
        origin,
      ).toBe(403);
    expect(
      (await call('POST', '/api/workspaces', { name: 'x' }, { origin: 'http://localhost:4317' }))
        .statusCode,
    ).toBe(201);
    expect(
      (await call('GET', '/api/sessions', undefined, { 'sec-fetch-site': 'cross-site' }))
        .statusCode,
    ).toBe(403);
  });
  it('refuses form posts, which browsers send cross-site without a preflight', async () => {
    const r = await app.inject({
      method: 'POST',
      url: '/api/workspaces',
      headers: { ...LOCAL, 'content-type': 'text/plain' },
      payload: '{"name":"x"}',
    });
    expect(r.statusCode).toBe(415);
  });
  it('never returns key material', async () => {
    for (const url of ['/api/providers', '/api/settings', '/api/meta', '/api/doctor'])
      expect((await call('GET', url)).body, url).not.toContain(SECRET);
    expect((await call('GET', '/api/providers')).json()).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: 'openai', hasKey: true })]),
    );
  });
  it('sends hardening headers', async () => {
    const r = await call('GET', '/api/meta');
    expect(r.headers).toMatchObject({
      'x-content-type-options': 'nosniff',
      'content-security-policy': expect.stringContaining("frame-ancestors 'none'"),
    });
  });
  it('explains invalid input without a stack trace', async () => {
    const r = await call('POST', '/api/sessions', { question: 'hi', executor: 'claude-code' });
    expect(r.statusCode).toBe(400);
    expect(r.json().error.message).toMatch(/sentence/);
    expect((await call('GET', '/api/nope')).statusCode).toBe(404);
    expect((await call('GET', '/api/sessions/none/events')).statusCode).toBe(404);
  });
});

describe('sessions over HTTP', () => {
  it('creates, confirms, exports and deletes', async () => {
    const written = await make();
    expect((await call('GET', '/api/sessions')).json()).toHaveLength(1);
    const act = (id: string, payload: object) =>
      call('POST', `/api/sessions/${id}/actions`, payload);
    const confirm = { type: 'confirm-intake', intake: intake() };
    // A brief the user wrote is already confirmed. A branch copies one, so it waits for them.
    expect((await act(written, confirm)).statusCode).toBe(409);
    const id = (await act(written, { type: 'branch', changes: 'More runway' })).json().sessionId;
    expect((await act(id, confirm)).json()).toEqual({ ok: true, sessionId: id });
    expect((await act(id, confirm)).statusCode).toBe(409);
    await call('DELETE', `/api/sessions/${written}`);
    for (const f of ['md', 'html', 'json']) {
      const r = await call('GET', `/api/sessions/${id}/export?format=${f}`);
      expect(r.statusCode).toBe(200);
      expect(r.headers['content-disposition']).toMatch(new RegExp(`filename="[a-z0-9.-]+\\.${f}"`));
    }
    expect((await call('GET', `/api/sessions/${id}/export?format=exe`)).statusCode).toBe(400);
    await call('DELETE', `/api/sessions/${id}`);
    expect((await call('GET', '/api/sessions')).json()).toEqual([]);
  });
  it('refuses API mode when it is not configured', async () => {
    const r = await call('POST', '/api/sessions', {
      question: 'Should we raise it?',
      executor: 'api',
    });
    expect(r.statusCode).toBe(409);
    expect(r.json().error.message).toMatch(/Settings/);
  });
  it('redacts exports on request', async () => {
    const id = await make({
      intake: intake({ situation: 'Acme pays $4,000. Write to jo@acme.io' }),
    });
    const plain = (await call('GET', `/api/sessions/${id}/export?format=md`)).body;
    const clean = (
      await call('GET', `/api/sessions/${id}/export?format=json&redact=1&money=1&terms=Acme`)
    ).body;
    expect(plain).toContain('jo@acme.io');
    expect(clean).not.toMatch(/acme|4,000/i);
  });
  it('streams new events, including those written by another process, and resumes from the last id', async () => {
    const id = await make();
    await app.listen({ host: '127.0.0.1', port: 0 });
    const { port } = app.server.address() as AddressInfo;
    const collect = (after: number, want: number) =>
      new Promise<number[]>((resolve, reject) => {
        const req = request(
          {
            port,
            path: `/api/sessions/${id}/stream`,
            headers: { host: `localhost:${port}`, 'last-event-id': String(after) },
          },
          (res) => {
            let buf = '';
            res.on('data', (d: Buffer) => {
              buf += d.toString();
              const ids = [...buf.matchAll(/^id: (\d+)$/gm)].map((m) => Number(m[1]));
              if (ids.length >= want) {
                req.destroy();
                resolve(ids);
              }
            });
          },
        );
        req.on('error', (e) => (req.destroyed ? undefined : reject(e)));
        req.end();
      });
    const last = svc.store.lastSeq(id);
    const live = collect(last, 1);
    const other = new Service({ dbPath: join(dir, 'db.sqlite') });
    other.act(id, { type: 'intervene', text: 'From another process' });
    other.close();
    expect(await live).toEqual([last + 1]);
    expect(await collect(last - 1, 2)).toEqual([last, last + 1]);
  });
});

describe('documents', () => {
  const b64 = (s: string) => Buffer.from(s).toString('base64');
  it('stores text, strips paths from names and refuses binaries', async () => {
    const ws = svc.store.defaultWorkspace().id;
    const r = await call('POST', `/api/workspaces/${ws}/documents`, {
      name: '../../etc/notes.md',
      contentBase64: b64('# Notes\nChurn is 3 percent'),
    });
    expect(r.json()).toMatchObject({ kind: 'markdown' });
    expect(r.json().name).not.toContain('/');
    expect(
      (
        await call('POST', `/api/workspaces/${ws}/documents`, {
          name: 'x.txt',
          contentBase64: b64('\0\0\0\u0001'),
        })
      ).statusCode,
    ).toBe(422);
  });
  it('will not fetch private addresses', async () => {
    const ws = svc.store.defaultWorkspace().id;
    for (const url of [
      'http://127.0.0.1/x',
      'http://169.254.169.254/latest/meta-data',
      'file:///etc/passwd',
      'http://[::1]/',
    ])
      expect(
        (await call('POST', `/api/workspaces/${ws}/documents`, { url })).statusCode,
        url,
      ).toBeGreaterThanOrEqual(400);
  });
});

describe('library, settings and estimates', () => {
  it('edits and restores advisors', async () => {
    const a = (await call('GET', '/api/advisors'))
      .json<{ id: string; version: number }[]>()
      .find((x) => x.id === 'contrarian')!;
    expect(
      (await call('PUT', '/api/advisors/contrarian', { ...a, title: 'New' })).json(),
    ).toMatchObject({ version: a.version + 1 });
    expect((await call('DELETE', '/api/advisors/contrarian')).statusCode).toBe(200);
    expect(
      (await call('PATCH', '/api/advisors/contrarian', { enabled: false })).json(),
    ).toMatchObject({ enabled: false });
  });
  it('protects built-in councils', async () => {
    const c = (await call('GET', '/api/councils')).json<{ id: string }[]>()[0]!;
    expect((await call('PUT', `/api/councils/${c.id}`, c)).statusCode).toBe(409);
    expect((await call('PUT', '/api/councils/mine', { ...c, id: 'mine' })).statusCode).toBe(200);
  });
  it('gives a request range but no invented cost', async () => {
    const e = (await call('POST', '/api/estimate', { depth: 'standard' })).json();
    expect(e.max).toBeGreaterThan(e.min);
    expect(e.costUsd).toBeNull();
  });
  it('validates settings', async () => {
    const s = (await call('GET', '/api/settings')).json();
    expect((await call('PUT', '/api/settings', { ...s, concurrency: 99 })).statusCode).toBe(400);
    expect(
      (
        await call('PUT', '/api/settings', {
          ...s,
          defaultRoute: { provider: 'openai', model: 'm' },
        })
      ).json().defaultRoute.model,
    ).toBe('m');
  });
});
