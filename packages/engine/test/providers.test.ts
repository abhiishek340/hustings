import { PROVIDER_IDS, type ProviderId } from '@hustings/core';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import {
  createProvider,
  providerCatalog,
  ProviderError,
  type CompletionRequest,
  type Env,
} from '../src/providers/index.ts';

const KEY = 'sk-test-SECRET-0123456789abcdef';
const ENV: Env = {
  ANTHROPIC_API_KEY: KEY,
  OPENAI_API_KEY: KEY,
  GEMINI_API_KEY: KEY,
  OPENROUTER_API_KEY: KEY,
  OPENAI_COMPATIBLE_BASE_URL: 'http://localhost:1234/v1/',
  OPENAI_COMPATIBLE_API_KEY: KEY,
};
const Schema = z.object({ answer: z.string(), scores: z.record(z.string(), z.number()) });
const WIRE = '{"answer":"yes","scores":[{"key":"cost","value":3}]}';
const DATA = { answer: 'yes', scores: { cost: 3 } };

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- request bodies differ per provider
type Call = { url: string; init: RequestInit; body: any };
/** A fetch that plays back responses in order and records what was sent. */
function fake(...replies: (Response | Error)[]) {
  const calls: Call[] = [];
  const impl = vi.fn(async (url: string | URL | Request, init: RequestInit = {}) => {
    calls.push({
      url: String(url),
      init,
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    });
    const next = replies[Math.min(calls.length, replies.length) - 1] as Response | Error;
    if (next instanceof Error) throw next;
    return next.clone();
  });
  return { fetchImpl: impl as unknown as typeof fetch, calls };
}
const ok = (body: unknown) => Response.json(body);
const fail = (status: number, body: unknown = {}, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers });
const req = (over: Partial<CompletionRequest> = {}): CompletionRequest => ({
  model: 'some-model',
  system: 'SYS',
  prompt: 'PROMPT',
  schema: Schema,
  schemaName: 'test output',
  maxOutputTokens: 500,
  signal: new AbortController().signal,
  ...over,
});
const caught = async (p: Promise<unknown>): Promise<ProviderError> => {
  const e = await p.then(
    () => null,
    (x: unknown) => x,
  );
  expect(e).toBeInstanceOf(ProviderError);
  expect(JSON.stringify([(e as Error).message, (e as Error).stack, e])).not.toContain('SECRET');
  return e as ProviderError;
};

/** Each protocol's envelope around the same text. */
const REPLY: Record<ProviderId, (text: string, stop?: 'stop' | 'length' | 'refusal') => Response> =
  {
    anthropic: (text, stop = 'stop') =>
      ok({
        model: 'm-1',
        content: [
          { type: 'thinking', thinking: '' },
          { type: 'text', text },
        ],
        stop_reason: { stop: 'end_turn', length: 'max_tokens', refusal: 'refusal' }[stop],
        stop_details: stop === 'refusal' ? { type: 'refusal', category: 'cyber' } : null,
        usage: { input_tokens: 8, cache_read_input_tokens: 2, output_tokens: 5 },
      }),
    openai: (text, stop = 'stop') =>
      ok({
        model: 'm-1',
        status: stop === 'length' ? 'incomplete' : 'completed',
        incomplete_details: stop === 'length' ? { reason: 'max_output_tokens' } : null,
        output: [
          { type: 'reasoning', summary: [] },
          {
            type: 'message',
            content: [
              stop === 'refusal'
                ? { type: 'refusal', refusal: 'no' }
                : { type: 'output_text', text, annotations: [] },
            ],
          },
        ],
        usage: { input_tokens: 10, output_tokens: 5 },
      }),
    gemini: (text, stop = 'stop') =>
      ok({
        modelVersion: 'm-1',
        candidates: [
          {
            content: { parts: [{ text: 'hmm {"answer":"no"}', thought: true }, { text }] },
            finishReason: { stop: 'STOP', length: 'MAX_TOKENS', refusal: 'SAFETY' }[stop],
          },
        ],
        usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 3, thoughtsTokenCount: 2 },
      }),
    openrouter: (text, stop = 'stop') => chatReply(text, stop, { cost: 0.0123 }),
    'openai-compatible': (text, stop = 'stop') => chatReply(text, stop, { cost: 9 }),
    ollama: (text, stop = 'stop') =>
      new Response(
        [
          { model: 'm-1', message: { content: text.slice(0, 7) }, done: false },
          {
            model: 'm-1',
            message: { content: text.slice(7) },
            done: true,
            done_reason: stop,
            prompt_eval_count: 10,
            eval_count: 5,
            total_duration: 2_000_000_000,
          },
        ]
          .map((l) => JSON.stringify(l))
          .join('\n') + '\n',
      ),
  };
function chatReply(text: string, stop: string, extra: object) {
  return ok({
    model: 'm-1',
    choices: [
      {
        message: {
          content: stop === 'refusal' ? null : text,
          refusal: stop === 'refusal' ? 'no' : null,
        },
        finish_reason: stop === 'length' ? 'length' : 'stop',
      },
    ],
    usage: { prompt_tokens: 10, completion_tokens: 5, ...extra },
  });
}

describe.each(PROVIDER_IDS)('%s', (id) => {
  it('returns decoded data and only the usage that was reported', async () => {
    const { fetchImpl, calls } = fake(REPLY[id](WIRE));
    const result = await createProvider(id, ENV, fetchImpl).complete(req());
    expect(result.data).toEqual(DATA);
    expect(result.usage).toEqual({
      provider: id,
      model: 'm-1',
      inputTokens: 10,
      outputTokens: 5,
      estimatedCostUsd: null,
      durationMs: id === 'ollama' ? 2000 : null,
      reportedCostUsd: id === 'openrouter' ? 0.0123 : null,
    });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.init.redirect).toBe('error');
    expect(calls[0]?.url).not.toContain(KEY);
    const sent = JSON.stringify(calls[0]?.body);
    expect(sent).toContain('SYS');
    expect(sent).toContain('additionalProperties');
  });

  it('leaves usage null when the provider reports none', async () => {
    const full = await REPLY[id](WIRE).text();
    const bare = full
      .split('\n')
      .filter(Boolean)
      .map((l) => {
        const {
          usage: _u,
          usageMetadata: _m,
          model: _o,
          modelVersion: _v,
          prompt_eval_count: _p,
          eval_count: _e,
          total_duration: _d,
          ...rest
        } = JSON.parse(l);
        return JSON.stringify(rest);
      })
      .join('\n');
    const { usage } = await createProvider(id, ENV, fake(new Response(bare)).fetchImpl).complete(
      req(),
    );
    expect(usage).toMatchObject({
      model: 'some-model',
      inputTokens: null,
      outputTokens: null,
      reportedCostUsd: null,
      durationMs: null,
    });
  });

  it('maps an authentication failure without repeating the key', async () => {
    const { fetchImpl } = fake(
      fail(401, { error: { message: `Incorrect API key provided: ${KEY}` } }),
    );
    const e = await caught(createProvider(id, ENV, fetchImpl).complete(req()));
    expect(e).toMatchObject({ kind: 'auth', retryable: false });
  });

  it('scrubs the key from other error messages', async () => {
    const { fetchImpl } = fake(fail(500, { error: { message: `header was ${KEY}` } }));
    expect(await caught(createProvider(id, ENV, fetchImpl).complete(req()))).toMatchObject({
      kind: 'unavailable',
      retryable: true,
    });
  });

  it('honours Retry-After on 429', async () => {
    const { fetchImpl, calls } = fake(fail(429, {}, { 'retry-after': '7' }));
    const e = await caught(createProvider(id, ENV, fetchImpl).complete(req()));
    expect(e).toMatchObject({ kind: 'rate-limit', retryAfterMs: 7000, retryable: true });
    expect(calls).toHaveLength(1);
  });

  it('reports malformed JSON with the tokens it cost', async () => {
    const { fetchImpl } = fake(REPLY[id]('{"answer": "yes", "scores": ['));
    const e = await caught(createProvider(id, ENV, fetchImpl).complete(req()));
    expect(e).toMatchObject({
      kind: 'invalid-output',
      retryable: true,
      usage: { inputTokens: 10, outputTokens: 5 },
    });
  });

  it('does not retry output cut off by the token limit', async () => {
    const e = await caught(
      createProvider(id, ENV, fake(REPLY[id](WIRE, 'length')).fetchImpl).complete(req()),
    );
    expect(e).toMatchObject({
      kind: 'invalid-output',
      retryable: false,
      usage: { outputTokens: 5 },
    });
  });

  it.skipIf(id === 'ollama')('maps a refusal', async () => {
    const e = await caught(
      createProvider(id, ENV, fake(REPLY[id](WIRE, 'refusal')).fetchImpl).complete(req()),
    );
    expect(e).toMatchObject({ kind: 'refused', retryable: false });
  });

  it('tells cancellation from timeout', async () => {
    const hang = ((_u: unknown, init: RequestInit) =>
      new Promise((_r, reject) =>
        init.signal?.addEventListener('abort', () => reject(init.signal?.reason)),
      )) as unknown as typeof fetch;
    const provider = createProvider(id, ENV, hang);
    const stop = new AbortController();
    const pending = provider.complete(req({ signal: stop.signal }));
    stop.abort();
    expect(await caught(pending)).toMatchObject({ kind: 'cancelled', retryable: false });
    expect(await caught(provider.complete(req({ signal: AbortSignal.timeout(5) })))).toMatchObject({
      kind: 'timeout',
      retryable: true,
    });
    expect(await caught(provider.complete(req({ signal: AbortSignal.abort() })))).toMatchObject({
      kind: 'cancelled',
    });
  });

  it('reports a dead connection', async () => {
    const down = new TypeError('fetch failed', {
      cause: Object.assign(new Error(KEY), { code: 'ECONNREFUSED' }),
    });
    const e = await caught(createProvider(id, ENV, fake(down).fetchImpl).complete(req()));
    expect(e.kind).toBe('unavailable');
    expect(e.message).toContain('ECONNREFUSED');
  });

  it('lists models', async () => {
    const body = {
      data: [{ id: 'a' }, { id: 'b' }],
      models: [
        {
          name: id === 'gemini' ? 'models/a' : 'a',
          supportedGenerationMethods: ['generateContent'],
        },
        {
          name: id === 'gemini' ? 'models/b' : 'b',
          supportedGenerationMethods: ['generateContent'],
        },
        ...(id === 'gemini'
          ? [{ name: 'models/embed', supportedGenerationMethods: ['embedContent'] }]
          : []),
      ],
    };
    expect(
      await createProvider(id, ENV, fake(ok(body)).fetchImpl).listModels(
        new AbortController().signal,
      ),
    ).toEqual(['a', 'b']);
  });

  it.skipIf(id === 'ollama')(
    'falls back to prompted JSON on the same model when the schema is rejected, and remembers',
    async () => {
      const { fetchImpl, calls } = fake(
        fail(400, { error: { message: 'Schema is too complex for compilation.' } }),
        REPLY[id](`Sure:\n${WIRE}`),
      );
      const provider = createProvider(id, ENV, fetchImpl);
      expect((await provider.complete(req())).data).toEqual(DATA);
      await provider.complete(req());
      expect(calls).toHaveLength(3);
      for (const c of calls.slice(1)) {
        expect(JSON.stringify(c.body)).toContain('Reply with one JSON object');
        expect(JSON.stringify(c.body)).not.toMatch(
          /"(?:output_config|response_format|responseFormat|format|provider)":/,
        );
        expect(c.url).toBe(calls[0]?.url);
        expect(c.body.model).toBe(calls[0]?.body.model);
      }
    },
  );

  it('does not fall back on other bad requests', async () => {
    const { fetchImpl, calls } = fake(fail(404, { error: { message: 'model not found' } }));
    expect((await caught(createProvider(id, ENV, fetchImpl).complete(req()))).kind).toBe('config');
    expect(calls).toHaveLength(1);
  });
});

describe('request shapes', () => {
  const send = async (id: ProviderId, env: Env = ENV) => {
    const f = fake(REPLY[id](WIRE));
    await createProvider(id, env, f.fetchImpl).complete(req());
    return { ...(f.calls[0] as Call), headers: f.calls[0]?.init.headers as Record<string, string> };
  };
  it('anthropic', async () => {
    const c = await send('anthropic');
    expect(c.url).toBe('https://api.anthropic.com/v1/messages');
    expect(c.headers).toMatchObject({ 'x-api-key': KEY, 'anthropic-version': '2026-10-21' });
    expect(c.body).toMatchObject({
      model: 'some-model',
      max_tokens: 500,
      system: 'SYS',
      output_config: { format: { type: 'json_schema' } },
    });
    expect(c.body).not.toHaveProperty('fallbacks');
    expect(c.body).not.toHaveProperty('temperature');
  });
  it('openai', async () => {
    const c = await send('openai');
    expect(c.url).toBe('https://api.openai.com/v1/responses');
    expect(c.headers.authorization).toBe(`Bearer ${KEY}`);
    expect(c.body).toMatchObject({
      instructions: 'SYS',
      input: 'PROMPT',
      max_output_tokens: 500,
      store: false,
      text: { format: { type: 'json_schema', name: 'test_output', strict: true } },
    });
  });
  it('gemini', async () => {
    const c = await send('gemini');
    expect(c.url).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/some-model:generateContent',
    );
    expect(c.headers['x-goog-api-key']).toBe(KEY);
    expect(c.body.generationConfig).toMatchObject({
      maxOutputTokens: 500,
      responseFormat: { text: { mimeType: 'APPLICATION_JSON' } },
    });
  });
  it('openrouter', async () => {
    const c = await send('openrouter');
    expect(c.url).toBe('https://openrouter.ai/api/v1/chat/completions');
    expect(c.body).toMatchObject({
      provider: { require_parameters: true },
      response_format: { json_schema: { strict: true } },
    });
  });
  it('openai-compatible, with and without a key', async () => {
    const c = await send('openai-compatible');
    expect(c.url).toBe('http://localhost:1234/v1/chat/completions');
    expect(c.body).not.toHaveProperty('provider');
    const open = await send('openai-compatible', { ...ENV, OPENAI_COMPATIBLE_API_KEY: '' });
    expect(open.headers).not.toHaveProperty('authorization');
  });
  it.each([
    [undefined, 'http://127.0.0.1:11434'],
    ['0.0.0.0', 'http://127.0.0.1:11434'],
    ['box:9000', 'http://box:9000'],
    ['http://10.0.0.5:11434/', 'http://10.0.0.5:11434'],
    ['https://ollama.example', 'https://ollama.example'],
  ])('ollama at %s', async (host, base) => {
    const c = await send('ollama', { OLLAMA_HOST: host });
    expect(c.url).toBe(`${base}/api/chat`);
    expect(c.body).toMatchObject({
      format: { type: 'object' },
      options: { num_predict: 500, num_ctx: 4096 },
    });
  });
});

describe('failures', () => {
  it('separates an exhausted balance from a rate limit', async () => {
    const e = await caught(
      createProvider(
        'openai',
        ENV,
        fake(
          fail(429, {
            error: { type: 'insufficient_quota', code: 'credit_balance_exhausted', message: 'x' },
          }),
        ).fetchImpl,
      ).complete(req()),
    );
    expect(e).toMatchObject({ kind: 'config', retryable: false });
  });
  it('reads the other ways to say when to retry', async () => {
    const wait = async (id: ProviderId, r: Response) =>
      (await caught(createProvider(id, ENV, fake(r).fetchImpl).complete(req()))).retryAfterMs;
    expect(
      await wait('openai', fail(429, {}, { 'retry-after-ms': '250', 'retry-after': '9' })),
    ).toBe(250);
    expect(await wait('gemini', fail(429, { error: { details: [{ retryDelay: '1.5s' }] } }))).toBe(
      1500,
    );
    expect(await wait('openai', fail(429))).toBeNull();
    const dated = await wait(
      'openai',
      fail(503, {}, { 'retry-after': new Date(Date.now() + 60_000).toUTCString() }),
    );
    expect(dated).toBeGreaterThan(50_000);
  });
  it('recognises Gemini reporting a bad key as 400', async () => {
    const body = {
      error: { message: 'API key not valid', details: [{ reason: 'API_KEY_INVALID' }] },
    };
    expect(
      (await caught(createProvider('gemini', ENV, fake(fail(400, body)).fetchImpl).complete(req())))
        .kind,
    ).toBe('auth');
  });
  it('recognises a blocked Gemini prompt and Anthropic schema failure', async () => {
    const g = ok({
      promptFeedback: { blockReason: 'SAFETY' },
      usageMetadata: { promptTokenCount: 3 },
    });
    expect(
      await caught(createProvider('gemini', ENV, fake(g).fetchImpl).complete(req())),
    ).toMatchObject({ kind: 'refused', usage: { inputTokens: 3 } });
    const a = ok({ stop_reason: 'schema_enforcement_failed', content: [] });
    expect(
      (await caught(createProvider('anthropic', ENV, fake(a).fetchImpl).complete(req()))).kind,
    ).toBe('invalid-output');
  });
  it('finds OpenRouter errors inside a 200 response', async () => {
    const r = ok({
      choices: [{ error: { code: 429, message: 'busy' }, message: { content: '' } }],
    });
    expect(
      (await caught(createProvider('openrouter', ENV, fake(r).fetchImpl).complete(req()))).kind,
    ).toBe('rate-limit');
  });
  it('detects an Ollama stream that broke off', async () => {
    const cut = new Response('{"message":{"content":"{"},"done":false}\n');
    expect(
      (await caught(createProvider('ollama', ENV, fake(cut).fetchImpl).complete(req()))).kind,
    ).toBe('unavailable');
    const error = new Response(
      '{"message":{"content":"{"},"done":false}\n{"error":"out of memory"}\n',
    );
    expect(
      (await caught(createProvider('ollama', ENV, fake(error).fetchImpl).complete(req()))).message,
    ).toContain('out of memory');
  });
  it('explains a page of HTML', async () => {
    const e = await caught(
      createProvider('openai', ENV, fake(new Response('<html>')).fetchImpl).complete(req()),
    );
    expect(e).toMatchObject({ kind: 'unavailable' });
  });
});

describe('configuration', () => {
  it.each(['anthropic', 'openai', 'gemini', 'openrouter', 'openai-compatible'] as const)(
    '%s needs its variable',
    (id) => {
      expect(() => createProvider(id, {})).toThrow(expect.objectContaining({ kind: 'config' }));
      expect(() =>
        createProvider(id, {
          ...ENV,
          [`${id.toUpperCase()}_API_KEY`]: '  ',
          OPENAI_COMPATIBLE_BASE_URL: '',
        }),
      ).toThrow(ProviderError);
    },
  );
  it('rejects unusable values without quoting them', () => {
    for (const [id, env] of [
      ['openai', { OPENAI_API_KEY: 'SECRET\nx' }],
      ['ollama', { OLLAMA_HOST: 'ftp://SECRET' }],
      ['openai-compatible', { OPENAI_COMPATIBLE_BASE_URL: 'http://u:SECRET@h/v1' }],
    ] as const) {
      const make = () => createProvider(id, env);
      expect(make).toThrow(ProviderError);
      expect(make).not.toThrow(/SECRET/);
    }
  });
  it('builds a catalog without exposing keys', () => {
    const catalog = providerCatalog(ENV);
    expect(catalog.map((p) => p.id)).toEqual([...PROVIDER_IDS]);
    expect(catalog.every((p) => p.hasKey)).toBe(true);
    expect(JSON.stringify(catalog)).not.toContain(KEY);
    expect(catalog.filter((p) => p.local).map((p) => p.id)).toEqual([
      'ollama',
      'openai-compatible',
    ]);
    expect(
      providerCatalog({})
        .filter((p) => p.hasKey)
        .map((p) => p.id),
    ).toEqual(['ollama']);
    expect(providerCatalog({ OLLAMA_HOST: 'ftp://x' }).find((p) => p.id === 'ollama')?.hasKey).toBe(
      false,
    );
  });
});

describe('search', () => {
  const query = { model: 'm', query: 'churn benchmarks', signal: new AbortController().signal };
  it('exists only where the provider hosts it', () => {
    expect(PROVIDER_IDS.filter((id) => createProvider(id, ENV).search)).toEqual([
      'anthropic',
      'openai',
      'gemini',
    ]);
  });
  it('anthropic resumes a paused turn and merges citations', async () => {
    const paused = [
      { type: 'server_tool_use', id: 's1', name: 'web_search', input: {} },
      {
        type: 'web_search_tool_result',
        tool_use_id: 's1',
        content: [
          {
            type: 'web_search_result',
            url: 'https://a.test/x',
            title: 'A',
            page_age: 'April 30, 2025',
          },
          { type: 'web_search_result', url: 'javascript:alert(1)', title: 'bad' },
        ],
      },
    ];
    const f = fake(
      ok({
        stop_reason: 'pause_turn',
        content: paused,
        usage: { input_tokens: 1, output_tokens: 2 },
      }),
      ok({
        stop_reason: 'end_turn',
        content: [
          {
            type: 'text',
            text: 'x',
            citations: [{ url: 'https://a.test/x', cited_text: 'Churn is 3%.' }],
          },
        ],
        usage: { input_tokens: 10, output_tokens: 20 },
      }),
    );
    const r = await createProvider('anthropic', ENV, f.fetchImpl).search?.(query);
    expect(r?.hits).toEqual([
      { title: 'A', url: 'https://a.test/x', snippet: 'Churn is 3%.', published: 'April 30, 2025' },
    ]);
    expect(r?.usage).toMatchObject({ inputTokens: 11, outputTokens: 22 });
    expect(f.calls[1]?.body.messages[1]).toEqual({ role: 'assistant', content: paused });
  });
  it('anthropic surfaces a failed search instead of an empty result', async () => {
    const f = fake(
      ok({
        stop_reason: 'end_turn',
        content: [
          {
            type: 'web_search_tool_result',
            content: { type: 'web_search_tool_result_error', error_code: 'too_many_requests' },
          },
        ],
      }),
    );
    const search = createProvider('anthropic', ENV, f.fetchImpl).search?.(
      query,
    ) as Promise<unknown>;
    expect((await caught(search)).kind).toBe('rate-limit');
  });
  it('openai takes the sentence in front of the citation, then other sources', async () => {
    const text = 'Intro. Median churn is 3.5%. ([a.test](https://a.test/x))';
    const f = fake(
      ok({
        status: 'completed',
        output: [
          {
            type: 'web_search_call',
            action: {
              type: 'search',
              sources: [
                { type: 'url', url: 'https://b.test/y' },
                { type: 'oai-finance', name: 'oai-finance' },
              ],
            },
          },
          {
            type: 'message',
            content: [
              {
                type: 'output_text',
                text,
                annotations: [
                  {
                    type: 'url_citation',
                    start_index: 29,
                    end_index: text.length,
                    url: 'https://a.test/x',
                    title: 'A',
                  },
                ],
              },
            ],
          },
        ],
      }),
    );
    const r = await createProvider('openai', ENV, f.fetchImpl).search?.(query);
    expect(r?.hits).toEqual([
      { title: 'A', url: 'https://a.test/x', snippet: 'Median churn is 3.5%.', published: null },
      { title: 'b.test', url: 'https://b.test/y', snippet: '', published: null },
    ]);
    expect(f.calls[0]?.body).toMatchObject({ tools: [{ type: 'web_search' }], store: false });
  });
  it('gemini maps grounding chunks to supported sentences', async () => {
    const f = fake(
      ok({
        candidates: [
          {
            finishReason: 'STOP',
            groundingMetadata: {
              groundingChunks: [
                { web: { uri: 'https://g.test/r1', title: 'a.test' } },
                { web: { uri: 'https://g.test/r2', title: 'b.test' } },
              ],
              groundingSupports: [
                { segment: { text: 'Churn is 3%.' }, groundingChunkIndices: [0] },
              ],
            },
          },
        ],
      }),
    );
    const r = await createProvider('gemini', ENV, f.fetchImpl).search?.(query);
    expect(r?.hits.map((h) => [h.title, h.snippet])).toEqual([
      ['a.test', 'Churn is 3%.'],
      ['b.test', ''],
    ]);
  });
});
