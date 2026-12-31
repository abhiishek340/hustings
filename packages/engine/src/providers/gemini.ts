import type { Usage } from '@hustings/core';
import { at, count, createHttp, list, makeUsage, str, sum, type HttpOptions } from './http.ts';
import { parseReply, refused, truncated } from './json.ts';
import { createHits, SEARCH_OUTPUT_TOKENS, SEARCH_SYSTEM, searchPrompt } from './search.ts';
import { createStructured } from './structured.ts';
import { ProviderError, type Provider } from './types.ts';

const BLOCKED = new Set([
  'SAFETY',
  'RECITATION',
  'BLOCKLIST',
  'PROHIBITED_CONTENT',
  'SPII',
  'LANGUAGE',
  'ESCALATION',
  'PUP_LIMITED_DISABLED',
]);

/** generateContent. https://ai.google.dev/api/generate-content */
export function gemini(o: Omit<HttpOptions, 'label' | 'headers'>, key: string): Provider {
  const http = createHttp({ ...o, label: 'Gemini', headers: { 'x-goog-api-key': key } });
  const structured = createStructured();
  const path = (model: string) =>
    `/models/${encodeURIComponent(model.replace(/^models\//, ''))}:generateContent`;

  const usageOf = (body: unknown, model: string): Usage =>
    makeUsage('gemini', str(body, 'modelVersion') || model, {
      inputTokens: sum(
        count(body, 'usageMetadata', 'promptTokenCount'),
        count(body, 'usageMetadata', 'toolUsePromptTokenCount'),
      ),
      outputTokens: sum(
        count(body, 'usageMetadata', 'candidatesTokenCount'),
        count(body, 'usageMetadata', 'thoughtsTokenCount'),
      ),
    });

  const check = (body: unknown, usage: Usage) => {
    const blocked = str(body, 'promptFeedback', 'blockReason');
    if (blocked) throw refused(blocked, usage);
    const reason = str(body, 'candidates', 0, 'finishReason');
    if (reason === 'MAX_TOKENS' || reason === 'CONTINUATION') throw truncated(usage);
    if (BLOCKED.has(reason)) throw refused(reason, usage);
    if (reason && reason !== 'STOP')
      throw new ProviderError('invalid-output', `Gemini stopped early (${reason.slice(0, 60)}).`, {
        usage,
      });
  };

  return {
    id: 'gemini',
    async complete(r) {
      const { portable, reply } = await structured(r, (p, prompt, native) =>
        http.json(path(r.model), {
          signal: r.signal,
          body: {
            systemInstruction: { parts: [{ text: r.system }] },
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
              maxOutputTokens: r.maxOutputTokens,
              ...(native
                ? {
                    responseFormat: {
                      text: { mimeType: 'APPLICATION_JSON', schema: p.schema },
                    },
                  }
                : {}),
            },
          },
        }),
      );
      const usage = usageOf(reply, r.model);
      check(reply, usage);
      const text = list(reply, 'candidates', 0, 'content', 'parts')
        .filter((p) => at(p, 'thought') !== true)
        .map((p) => str(p, 'text'))
        .join('');
      return { data: parseReply(text, portable, usage), usage };
    },

    async listModels(signal) {
      const names: string[] = [];
      let token = '';
      for (let page = 0; page < 10; page++) {
        const query = token ? `&pageToken=${encodeURIComponent(token)}` : '';
        const body = await http.json(`/models?pageSize=1000${query}`, { signal });
        for (const m of list(body, 'models'))
          if (list(m, 'supportedGenerationMethods').includes('generateContent'))
            names.push(str(m, 'name').replace(/^models\//, ''));
        token = str(body, 'nextPageToken');
        if (!token) break;
      }
      return names.filter(Boolean);
    },

    async search(q) {
      const body = await http.json(path(q.model), {
        signal: q.signal,
        body: {
          systemInstruction: { parts: [{ text: SEARCH_SYSTEM }] },
          contents: [{ role: 'user', parts: [{ text: searchPrompt(q.query) }] }],
          tools: [{ google_search: {} }],
          generationConfig: { maxOutputTokens: SEARCH_OUTPUT_TOKENS },
        },
      });
      const usage = usageOf(body, q.model);
      const grounding = at(body, 'candidates', 0, 'groundingMetadata');
      const said = new Map<unknown, string>();
      for (const s of list(grounding, 'groundingSupports'))
        for (const i of list(s, 'groundingChunkIndices'))
          said.set(i, `${said.get(i) ?? ''} ${str(s, 'segment', 'text')}`);
      const hits = createHits();
      // These are Google redirect links; fetching one leads to the page itself.
      list(grounding, 'groundingChunks').forEach((c, i) =>
        hits.add(str(c, 'web', 'uri'), str(c, 'web', 'title'), said.get(i)),
      );
      const found = hits.all();
      if (!found.length) check(body, usage);
      return { hits: found, usage };
    },
  };
}
