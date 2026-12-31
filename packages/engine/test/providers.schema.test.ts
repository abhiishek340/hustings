import { TASK_OUTPUTS } from '@hustings/core';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { extractJson, toPortableSchema, type JsonSchema } from '../src/providers/index.ts';

const ALLOWED = new Set([
  'type',
  'enum',
  'const',
  'anyOf',
  'items',
  'minItems',
  'properties',
  'required',
  'additionalProperties',
  'description',
]);

function audit(s: JsonSchema, path = '$'): void {
  for (const k of Object.keys(s)) expect(ALLOWED, `${path}.${k}`).toContain(k);
  if (s.anyOf) {
    expect(
      Object.keys(s).filter((k) => k !== 'description'),
      path,
    ).toEqual(['anyOf']);
    (s.anyOf as JsonSchema[]).forEach((b, i) => audit(b, `${path}|${i}`));
  }
  if (s.minItems !== undefined) expect(s.minItems, path).toBe(1);
  if (s.items) audit(s.items as JsonSchema, `${path}[]`);
  if (s.type === 'object') {
    expect(s.additionalProperties, path).toBe(false);
    expect(s.required, path).toEqual(Object.keys(s.properties as object));
    for (const [k, v] of Object.entries(s.properties as Record<string, JsonSchema>))
      audit(v, `${path}.${k}`);
  }
}

describe('toPortableSchema', () => {
  it.each(Object.entries(TASK_OUTPUTS))(
    'stays inside the shared subset for %s',
    (_kind, schema) => {
      audit(toPortableSchema(schema).schema);
    },
  );

  it.each(Object.entries(TASK_OUTPUTS))(
    'keeps %s under the 16-union limit of older Claude models',
    (_kind, schema) => {
      const unions =
        JSON.stringify(toPortableSchema(schema).schema).match(/"anyOf"|"type":\[/g)?.length ?? 0;
      expect(unions).toBeLessThanOrEqual(16);
    },
  );

  const Shape = z.object({
    scores: z.record(z.string(), z.number().min(0).max(10).nullable()),
    note: z.string().max(50).optional(),
    tags: z.array(z.string()).min(2).max(4).default([]),
    owner: z.string().nullable().default(null),
    kind: z.enum(['go', 'stop']),
    count: z.number().int(),
  });

  it('writes dropped rules into descriptions', () => {
    const props = toPortableSchema(Shape).schema.properties as Record<string, JsonSchema>;
    expect(props.tags).toMatchObject({
      minItems: 1,
      description: '2 to 4 items. Use [] when nothing applies.',
    });
    expect(props.count).toEqual({ type: 'integer' });
    expect(JSON.stringify(props.note)).toContain('At most 50 characters.');
    expect(JSON.stringify(props.scores)).toContain('0 to 10.');
  });

  it('round-trips records, optional keys and enum casing', () => {
    const { decode } = toPortableSchema(Shape);
    const decoded = decode({
      scores: [
        { key: 'cost', value: 4 },
        { key: 'speed', value: null },
      ],
      note: null,
      tags: ['a', 'b'],
      owner: null,
      kind: 'Go',
      count: 1,
    });
    expect(decoded).toEqual({
      scores: { cost: 4, speed: null },
      tags: ['a', 'b'],
      owner: null,
      kind: 'go',
      count: 1,
    });
    expect(Shape.safeParse(decoded).success).toBe(true);
  });

  it('accepts a plain map and leaves nonsense for the accept gate', () => {
    const { decode } = toPortableSchema(Shape);
    expect(decode({ scores: { cost: 4 } })).toEqual({ scores: { cost: 4 } });
    expect(decode({ scores: 'high', kind: 7 })).toEqual({ scores: 'high', kind: 7 });
    expect(decode({ scores: [1, 2] })).toEqual({ scores: [1, 2] });
  });

  it('does not let a record key reach the prototype', () => {
    const out = toPortableSchema(Shape).decode({ scores: [{ key: '__proto__', value: 1 }] }) as {
      scores: object;
    };
    expect(Object.getPrototypeOf(out.scores)).toBe(Object.prototype);
  });

  it('decodes records inside discriminated unions', () => {
    const S = z.object({
      x: z.discriminatedUnion('t', [
        z.object({ t: z.literal('a'), m: z.array(z.string()) }),
        z.object({ t: z.literal('b'), m: z.record(z.string(), z.number()) }),
      ]),
    });
    expect(toPortableSchema(S).decode({ x: { t: 'b', m: [{ key: 'k', value: 1 }] } })).toEqual({
      x: { t: 'b', m: { k: 1 } },
    });
  });

  it('refuses a root that is not a fixed object', () => {
    expect(() => toPortableSchema(z.array(z.string()))).toThrow(TypeError);
    expect(() => toPortableSchema(z.record(z.string(), z.string()))).toThrow(TypeError);
  });
});

describe('extractJson', () => {
  it.each([
    ['plain', '{"a":1}'],
    ['fenced', 'Here you go:\n```json\n{"a":1}\n```\nDone.'],
    ['prose with stray braces', 'Use {curly} braces. {"a":1} ok }'],
  ])('finds the object: %s', (_n, text) => expect(extractJson(text)).toEqual({ a: 1 }));

  it('handles braces in strings and prefers the largest object', () => {
    expect(extractJson('{"x":1} then {"s":"a } \\" {","n":{"b":2}}')).toEqual({
      s: 'a } " {',
      n: { b: 2 },
    });
  });
  it.each(['', 'no', '[1,2]', '{"a":1', '{a:1}'])('returns undefined for %j', (t) =>
    expect(extractJson(t)).toBeUndefined(),
  );
  it('stays fast on hostile input', () => {
    const start = performance.now();
    extractJson('{'.repeat(200_000));
    expect(performance.now() - start).toBeLessThan(1000);
  });
});
