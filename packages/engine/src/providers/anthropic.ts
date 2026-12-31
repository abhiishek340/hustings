import type { Usage } from '@hustings/core';
import { at, count, createHttp, list, makeUsage, str, sum, type HttpOptions } from './http.ts';
import { parseReply, refused, truncated } from './json.ts';
import {
  createHits,
  MAX_SEARCHES,
  SEARCH_OUTPUT_TOKENS,
  SEARCH_SYSTEM,
  searchPrompt,
} from './search.ts';
import { createStructured } from './structured.ts';
import { ProviderError, type Provider } from './types.ts';

/**
 * Messages API. https://platform.claude.com/docs/en/build-with-claude/structured-outputs
 * The optional server-side `fallbacks` parameter is deliberately not sent: it would let another model
 * answer in an advisor's place.
 */
export function anthropic(o: Omit<HttpOptions, 'label' | 'headers'>, key: string): Provider {
  const http = createHttp({
    ...o,
    label: 'Anthropic',
    headers: { 'x-api-key': key, 'anthropic-version': '2026-10-21' },
  });
  const structured = createStructured();

  const usageOf = (body: unknown, model: string): Usage =>
    makeUsage('anthropic', str(body, 'model') || model, {
      inputTokens: sum(
        count(body, 'usage', 'input_tokens'),
        count(body, 'usage', 'cache_creation_input_tokens'),
        count(body, 'usage', 'cache_read_input_tokens'),
      ),
      outputTokens: count(body, 'usage', 'output_tokens'),
    });

  const checkStop = (body: unknown, usage: Usage) => {
    switch (str(body, 'stop_reason')) {
      case 'max_tokens':
      case 'model_context_window_exceeded':
        throw truncated(usage);
      case 'refusal':
        throw refused(str(body, 'stop_details', 'category'), usage);
      case 'schema_enforcement_failed':
        throw new ProviderError('invalid-output', 'The model could not match the output schema.', {
          usage,
        });
    }
  };

  return {
    id: 'anthropic',
    async complete(r) {
      const { portable, reply } = await structured(r, (p, prompt, native) =>
        http.json('/v1/messages', {
          signal: r.signal,
          body: {
            model: r.model,
            max_tokens: r.maxOutputTokens,
            system: r.system,
            messages: [{ role: 'user', content: prompt }],
            ...(native
              ? { output_config: { format: { type: 'json_schema', schema: p.schema } } }
              : {}),
          },
        }),
      );
      const usage = usageOf(reply, r.model);
      checkStop(reply, usage);
      const text = list(reply, 'content')
        .filter((b) => str(b, 'type') === 'text')
        .map((b) => str(b, 'text'))
        .join('');
      return { data: parseReply(text, portable, usage), usage };
    },

    async listModels(signal) {
      const ids: string[] = [];
      let after = '';
      for (let page = 0; page < 10; page++) {
        const query = after ? `&after_id=${encodeURIComponent(after)}` : '';
        const body = await http.json(`/v1/models?limit=1000${query}`, { signal });
        ids.push(...list(body, 'data').map((m) => str(m, 'id')));
        after = str(body, 'last_id');
        if (at(body, 'has_more') !== true || !after) break;
      }
      return ids.filter(Boolean);
    },

    async search(q) {
      const hits = createHits();
      const messages: unknown[] = [{ role: 'user', content: searchPrompt(q.query) }];
      let usage = makeUsage('anthropic', q.model, {});
      let failure = '';
      // A long search turn pauses; sending the paused message back unchanged resumes it.
      for (let turn = 0; turn < 4; turn++) {
        const body = await http.json('/v1/messages', {
          signal: q.signal,
          body: {
            model: q.model,
            max_tokens: SEARCH_OUTPUT_TOKENS,
            system: SEARCH_SYSTEM,
            messages,
            // The basic version works on every model that has web search.
            tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: MAX_SEARCHES }],
          },
        });
        const part = usageOf(body, q.model);
        usage = {
          ...part,
          inputTokens: sum(usage.inputTokens, part.inputTokens),
          outputTokens: sum(usage.outputTokens, part.outputTokens),
        };
        for (const block of list(body, 'content')) {
          if (str(block, 'type') === 'web_search_tool_result') {
            failure ||= str(block, 'content', 'error_code');
            for (const h of list(block, 'content'))
              hits.add(str(h, 'url'), str(h, 'title'), '', str(h, 'page_age') || null);
          }
          for (const c of list(block, 'citations'))
            hits.add(str(c, 'url'), str(c, 'title'), str(c, 'cited_text'));
        }
        if (str(body, 'stop_reason') === 'refusal') checkStop(body, usage);
        if (str(body, 'stop_reason') !== 'pause_turn') break;
        messages.push({ role: 'assistant', content: at(body, 'content') });
      }
      const found = hits.all();
      if (!found.length && failure)
        throw new ProviderError(
          failure === 'too_many_requests' ? 'rate-limit' : 'unavailable',
          `Anthropic web search failed (${failure.slice(0, 60)}).`,
          { usage },
        );
      return { hits: found, usage };
    },
  };
}
