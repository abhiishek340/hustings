import type { Usage } from '@hustings/core';
import type { PortableSchema } from './schema.ts';
import { ProviderError } from './types.ts';

function balancedEnd(text: string, start: number): number {
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (c === '\\') i++;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0) return i + 1;
  }
  return -1;
}

/**
 * Finds the JSON object in a reply that may also hold prose or a code fence. Returns undefined when
 * there is none. Broken JSON is never repaired: a guessed bracket could change the meaning.
 */
export function extractJson(text: string): Record<string, unknown> | undefined {
  const parse = (s: string) => {
    try {
      const v: unknown = JSON.parse(s);
      return typeof v === 'object' && v !== null && !Array.isArray(v)
        ? (v as Record<string, unknown>)
        : undefined;
    } catch {
      return undefined;
    }
  };
  const whole = parse(text.trim());
  if (whole) return whole;
  let best: Record<string, unknown> | undefined;
  let size = 0;
  let from = 0;
  for (let attempts = 0; attempts < 40; attempts++) {
    const start = text.indexOf('{', from);
    if (start < 0) break;
    const end = balancedEnd(text, start);
    const found = end < 0 ? undefined : parse(text.slice(start, end));
    if (found && end - start > size) {
      best = found;
      size = end - start;
    }
    from = found ? end : start + 1;
  }
  return best;
}

export function parseReply(text: string, portable: PortableSchema, usage: Usage): unknown {
  const json = extractJson(text);
  if (json) return portable.decode(json);
  const what = text.trim() ? 'text that is not a complete JSON object' : 'an empty reply';
  throw new ProviderError('invalid-output', `The model returned ${what}.`, { usage });
}

export const truncated = (usage: Usage) =>
  new ProviderError(
    'invalid-output',
    'The reply was cut off at the output token limit. Raise the limit or pick a model that writes less.',
    { usage, retryable: false },
  );

export const refused = (detail: string, usage: Usage) =>
  new ProviderError(
    'refused',
    `The provider declined this request${detail ? `: ${detail}` : ''}.`,
    {
      usage,
    },
  );

/** Added to the prompt when the endpoint cannot constrain output itself. */
export const jsonInstruction = (portable: PortableSchema) =>
  `\n\nReply with one JSON object and nothing else: no commentary, no code fence. It must match this JSON Schema:\n${JSON.stringify(portable.schema)}`;
