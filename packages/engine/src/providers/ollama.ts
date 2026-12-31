import { at, count, createHttp, list, makeUsage, str, type HttpOptions } from './http.ts';
import { jsonInstruction, parseReply, truncated } from './json.ts';
import { toPortableSchema } from './schema.ts';
import { ProviderError, type Provider } from './types.ts';

/** https://docs.ollama.com/api/chat */
export function ollama(o: Omit<HttpOptions, 'label' | 'headers'>): Provider {
  const http = createHttp({
    ...o,
    label: 'Ollama',
    headers: {},
    unreachableHint: 'Is it running? Start it with "ollama serve", or set OLLAMA_HOST.',
  });

  return {
    id: 'ollama',
    async complete(r) {
      const portable = toPortableSchema(r.schema);
      // Ollama's docs advise showing the model the schema as well as constraining it.
      const prompt = r.prompt + jsonInstruction(portable);
      const raw = await http.text('/api/chat', {
        signal: r.signal,
        body: {
          model: r.model,
          // Streamed so that a slow local model does not trip fetch's five-minute header timeout.
          stream: true,
          format: portable.schema,
          options: {
            num_predict: r.maxOutputTokens,
            num_ctx: contextFor(r.system.length + prompt.length, r.maxOutputTokens),
          },
          messages: [
            { role: 'system', content: r.system },
            { role: 'user', content: prompt },
          ],
        },
      });
      const events = raw.split('\n').flatMap((line): unknown[] => {
        if (!line.trim()) return [];
        try {
          return [JSON.parse(line)];
        } catch {
          return [];
        }
      });
      const last = events.at(-1);
      const nanos = count(last, 'total_duration');
      const usage = makeUsage('ollama', str(last, 'model') || r.model, {
        inputTokens: count(last, 'prompt_eval_count'),
        outputTokens: count(last, 'eval_count'),
        durationMs: nanos === null ? null : Math.round(nanos / 1e6),
      });
      const failed = events.find((e) => at(e, 'error'));
      if (failed) throw http.failure(500, failed, usage);
      if (at(last, 'done') !== true)
        throw new ProviderError('unavailable', 'Ollama stopped before the reply was complete.', {
          usage,
        });
      if (str(last, 'done_reason') === 'length') throw truncated(usage);
      const text = events.map((e) => str(e, 'message', 'content')).join('');
      return { data: parseReply(text, portable, usage), usage };
    },

    async listModels(signal) {
      const body = await http.json('/api/tags', { signal });
      return list(body, 'models')
        .map((m) => str(m, 'name') || str(m, 'model'))
        .filter(Boolean);
    },
  };
}

/**
 * Ollama silently drops the start of a prompt that exceeds its context window, so ask for enough room.
 * Three characters per token is a deliberately cautious guess; Ollama caps this at the model's own limit.
 */
function contextFor(characters: number, output: number): number {
  return Math.ceil((characters / 3 + output) / 4096) * 4096;
}
