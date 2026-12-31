import type { Usage } from '@hustings/core';
import { count, createHttp, list, makeUsage, str, type HttpOptions } from './http.ts';
import { parseReply, refused, truncated } from './json.ts';
import { createHits, SEARCH_OUTPUT_TOKENS, SEARCH_SYSTEM, searchPrompt } from './search.ts';
import { createStructured, safeName } from './structured.ts';
import type { Provider } from './types.ts';

/** Responses API. https://developers.openai.com/api/docs/guides/structured-outputs */
export function openai(o: Omit<HttpOptions, 'label' | 'headers'>, key: string): Provider {
  const http = createHttp({ ...o, label: 'OpenAI', headers: { authorization: `Bearer ${key}` } });
  const structured = createStructured();

  const usageOf = (body: unknown, model: string): Usage =>
    makeUsage('openai', str(body, 'model') || model, {
      inputTokens: count(body, 'usage', 'input_tokens'),
      outputTokens: count(body, 'usage', 'output_tokens'),
    });

  const parts = (body: unknown) =>
    list(body, 'output')
      .filter((item) => str(item, 'type') === 'message')
      .flatMap((item) => list(item, 'content'));

  const check = (body: unknown, usage: Usage) => {
    const refusal = parts(body).find((p) => str(p, 'type') === 'refusal');
    if (refusal) throw refused(str(refusal, 'refusal').slice(0, 200), usage);
    if (str(body, 'status') === 'failed') {
      const code = str(body, 'error', 'code');
      throw http.failure(code === 'rate_limit_exceeded' ? 429 : 500, body, usage);
    }
    if (str(body, 'status') === 'incomplete') {
      if (str(body, 'incomplete_details', 'reason') === 'content_filter')
        throw refused('content filter', usage);
      throw truncated(usage);
    }
  };

  return {
    id: 'openai',
    async complete(r) {
      const { portable, reply } = await structured(r, (p, prompt, native) =>
        http.json('/responses', {
          signal: r.signal,
          body: {
            model: r.model,
            instructions: r.system,
            input: prompt,
            max_output_tokens: r.maxOutputTokens,
            store: false,
            ...(native
              ? {
                  text: {
                    format: {
                      type: 'json_schema',
                      name: safeName(r.schemaName),
                      schema: p.schema,
                      strict: true,
                    },
                  },
                }
              : {}),
          },
        }),
      );
      const usage = usageOf(reply, r.model);
      check(reply, usage);
      const text = parts(reply)
        .filter((p) => str(p, 'type') === 'output_text')
        .map((p) => str(p, 'text'))
        .join('');
      return { data: parseReply(text, portable, usage), usage };
    },

    async listModels(signal) {
      const body = await http.json('/models', { signal });
      return list(body, 'data')
        .map((m) => str(m, 'id'))
        .filter(Boolean)
        .sort();
    },

    async search(q) {
      const body = await http.json('/responses', {
        signal: q.signal,
        body: {
          model: q.model,
          instructions: SEARCH_SYSTEM,
          input: searchPrompt(q.query),
          max_output_tokens: SEARCH_OUTPUT_TOKENS,
          store: false,
          tools: [{ type: 'web_search' }],
          include: ['web_search_call.action.sources'],
        },
      });
      const usage = usageOf(body, q.model);
      const hits = createHits();
      for (const part of parts(body)) {
        const text = str(part, 'text');
        for (const a of list(part, 'annotations')) {
          if (str(a, 'type') !== 'url_citation') continue;
          hits.add(str(a, 'url'), str(a, 'title'), sentenceBefore(text, count(a, 'start_index')));
        }
      }
      for (const item of list(body, 'output'))
        for (const s of list(item, 'action', 'sources')) hits.add(str(s, 'url'), str(s, 'title'));
      const found = hits.all();
      // Sources already gathered are worth keeping even if the closing text was cut off.
      if (!found.length) check(body, usage);
      return { hits: found, usage };
    },
  };
}

/** The citation range covers only the link, so the claim is the sentence in front of it. */
function sentenceBefore(text: string, end: number | null): string {
  if (end === null) return '';
  const before = text
    .slice(Math.max(0, end - 1200), end)
    .replace(/\(?\[[^\]\n]{0,200}\]\([^)\s]{0,500}\)\)?/g, '')
    .trimEnd();
  const line = before.slice(before.lastIndexOf('\n') + 1);
  return (line.split(/(?<=[.!?])\s+/).at(-1) ?? '').replace(/^[-*\s]+/, '').slice(-400);
}
