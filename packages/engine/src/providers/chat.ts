import { at, count, createHttp, list, makeUsage, str, type HttpOptions } from './http.ts';
import { parseReply, refused, truncated } from './json.ts';
import { createStructured, safeName } from './structured.ts';
import { ProviderError, type Provider } from './types.ts';

/**
 * Chat Completions, for OpenRouter and any server that speaks the same protocol.
 * https://openrouter.ai/docs/guides/features/structured-outputs
 */
export function chat(
  id: 'openrouter' | 'openai-compatible',
  o: Omit<HttpOptions, 'headers'>,
  key: string | null,
): Provider {
  const http = createHttp({ ...o, headers: key ? { authorization: `Bearer ${key}` } : {} });
  const structured = createStructured();

  return {
    id,
    async complete(r) {
      const { portable, reply } = await structured(r, async (p, prompt, native) => {
        const body = await http.json('/chat/completions', {
          signal: r.signal,
          body: {
            model: r.model,
            max_tokens: r.maxOutputTokens,
            messages: [
              { role: 'system', content: r.system },
              { role: 'user', content: prompt },
            ],
            ...(native
              ? {
                  response_format: {
                    type: 'json_schema',
                    json_schema: {
                      name: safeName(r.schemaName),
                      strict: true,
                      schema: p.schema,
                    },
                  },
                }
              : {}),
            // Only route to hosts of this model that honour the schema.
            ...(native && id === 'openrouter' ? { provider: { require_parameters: true } } : {}),
          },
        });
        // OpenRouter reports upstream failures inside a 200 response.
        const failed = [body, at(body, 'choices', 0)].find((b) => at(b, 'error'));
        if (failed) {
          const code = Number(at(failed, 'error', 'code'));
          throw http.failure(
            code >= 400 && code < 600 ? code : 502,
            failed,
            usageOf(body, r.model),
          );
        }
        return body;
      });
      const usage = usageOf(reply, r.model);
      const choice = at(reply, 'choices', 0);
      const refusal = str(choice, 'message', 'refusal');
      if (refusal) throw refused(refusal.slice(0, 200), usage);
      const reason = str(choice, 'finish_reason');
      if (reason === 'length') throw truncated(usage);
      if (reason === 'content_filter') throw refused('content filter', usage);
      if (reason === 'error')
        throw new ProviderError('unavailable', `${o.label} stopped with an upstream error.`, {
          usage,
        });
      return { data: parseReply(str(choice, 'message', 'content'), portable, usage), usage };
    },

    async listModels(signal) {
      const body = await http.json('/models', { signal });
      return list(body, 'data')
        .map((m) => str(m, 'id'))
        .filter(Boolean)
        .sort();
    },
  };

  function usageOf(body: unknown, model: string) {
    const cost = at(body, 'usage', 'cost');
    return makeUsage(id, str(body, 'model') || model, {
      inputTokens: count(body, 'usage', 'prompt_tokens'),
      outputTokens: count(body, 'usage', 'completion_tokens'),
      // One OpenRouter credit is one US dollar. Other servers' units are unknown, so they are ignored.
      reportedCostUsd: id === 'openrouter' && typeof cost === 'number' && cost >= 0 ? cost : null,
    });
  }
}
