import { z } from 'zod';

/**
 * Providers accept different, incompatible subsets of JSON Schema. Rather than one dialect per vendor we
 * emit the intersection: types, enum, const, anyOf, closed objects with every key required, and
 * minItems 0/1. Every other rule is written into the description, and the accept gate enforces it.
 *
 * Two shapes cannot be expressed directly, so `decode` undoes them on the way back:
 * - records (arbitrary keys) travel as arrays of { key, value };
 * - optional keys without a default travel as null.
 */
export interface PortableSchema {
  schema: JsonSchema;
  decode(value: unknown): unknown;
}
export type JsonSchema = { [key: string]: unknown };

export function toPortableSchema(type: z.ZodType): PortableSchema {
  const source = z.toJSONSchema(type, {
    io: 'input',
    unrepresentable: 'any',
    cycles: 'throw',
  }) as JsonSchema;
  if (source.type !== 'object' || isRecord(source))
    throw new TypeError('Structured output needs an object with fixed keys at the root');
  return { schema: encode(source), decode: (value) => decode(source, value) };
}

const isObject = (v: unknown): v is JsonSchema =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isRecord = (s: JsonSchema) => isObject(s.additionalProperties) && !s.properties;
/** zod writes simple nullable types as `type: ["string", "null"]`; treat that as a union as well. */
function branches(s: JsonSchema): JsonSchema[] | undefined {
  if (Array.isArray(s.type)) {
    const { description: _d, default: _v, ...rest } = s;
    return s.type.map((type) => (type === 'null' ? { type } : { ...rest, type }));
  }
  return (s.anyOf ?? s.oneOf) as JsonSchema[] | undefined;
}
const nullable = (s: JsonSchema): boolean =>
  s.type === 'null' || (branches(s)?.some(nullable) ?? false);

function range(min: unknown, max: unknown, noun: string): string | null {
  if (typeof min === 'number' && typeof max === 'number')
    return min === max ? `Exactly ${min}${noun}.` : `${min} to ${max}${noun}.`;
  if (typeof min === 'number') return `At least ${min}${noun}.`;
  if (typeof max === 'number') return `At most ${max}${noun}.`;
  return null;
}

/** zod's int() emits the safe-integer bounds, which tell a model nothing. */
const bound = (n: unknown) =>
  typeof n === 'number' && Math.abs(n) < Number.MAX_SAFE_INTEGER ? n : undefined;

function rules(s: JsonSchema): string {
  const minLength = s.minLength === 1 ? undefined : s.minLength;
  const minItems = s.minItems === 0 ? undefined : s.minItems;
  return [
    s.description,
    range(minLength, s.maxLength, ' characters'),
    range(minItems, s.maxItems, ' items'),
    range(bound(s.minimum), bound(s.maximum), ''),
    typeof s.exclusiveMinimum === 'number' ? `Greater than ${s.exclusiveMinimum}.` : null,
    typeof s.exclusiveMaximum === 'number' ? `Less than ${s.exclusiveMaximum}.` : null,
    typeof s.multipleOf === 'number' ? `A multiple of ${s.multipleOf}.` : null,
    typeof s.format === 'string' ? `Format: ${s.format}.` : null,
    typeof s.pattern === 'string' && !s.format ? `Must match /${s.pattern}/.` : null,
    'default' in s && s.default !== null
      ? `Use ${JSON.stringify(s.default)} when nothing applies.`
      : null,
  ]
    .filter(Boolean)
    .join(' ');
}

function encode(s: JsonSchema): JsonSchema {
  const anyOf = branches(s);
  // A union's branches describe their own limits.
  const description = rules(
    anyOf ? { description: s.description, ...('default' in s ? { default: s.default } : {}) } : s,
  );
  const out: JsonSchema = description ? { description } : {};
  if (anyOf) {
    out.anyOf = anyOf.map(encode);
    return out;
  }
  if (isRecord(s)) {
    out.description = [description, 'A map, written as one { key, value } item per entry.']
      .filter(Boolean)
      .join(' ');
    out.type = 'array';
    out.items = {
      type: 'object',
      properties: { key: { type: 'string' }, value: encode(s.additionalProperties as JsonSchema) },
      required: ['key', 'value'],
      additionalProperties: false,
    };
    return out;
  }
  for (const k of ['type', 'enum', 'const'] as const) if (k in s) out[k] = s[k];
  if (s.type === 'array') {
    out.items = isObject(s.items) ? encode(s.items) : {};
    if (typeof s.minItems === 'number' && s.minItems > 0) out.minItems = 1;
  }
  if (s.type === 'object') {
    const properties = (s.properties ?? {}) as Record<string, JsonSchema>;
    const required = new Set((s.required ?? []) as string[]);
    out.properties = Object.fromEntries(
      Object.entries(properties).map(([key, value]) => {
        const encoded = encode(value);
        const omittable = !required.has(key) && !('default' in value) && !nullable(value);
        return [key, omittable ? { anyOf: [encoded, { type: 'null' }] } : encoded];
      }),
    );
    out.required = Object.keys(properties);
    out.additionalProperties = false;
  }
  return out;
}

function fits(s: JsonSchema, value: unknown): boolean {
  const anyOf = branches(s);
  if (anyOf) return anyOf.some((b) => fits(b, value));
  if ('const' in s) return s.const === value;
  if (isRecord(s)) return typeof value === 'object' && value !== null;
  if (s.type === 'array') return Array.isArray(value);
  if (s.type === 'object') {
    if (!isObject(value)) return false;
    // A literal key discriminates between object branches.
    return Object.entries((s.properties ?? {}) as Record<string, JsonSchema>).every(
      ([k, p]) => !('const' in p) || p.const === value[k],
    );
  }
  if (s.type === 'null') return value === null;
  if (s.type === 'integer') return typeof value === 'number';
  return s.type === undefined || typeof value === s.type;
}

function decode(s: JsonSchema, value: unknown): unknown {
  const anyOf = branches(s);
  if (anyOf) {
    const branch = anyOf.find((b) => fits(b, value));
    return branch ? decode(branch, value) : value;
  }
  if (isRecord(s)) {
    const item = s.additionalProperties as JsonSchema;
    if (Array.isArray(value)) {
      if (!value.every((e) => isObject(e) && typeof e.key === 'string')) return value;
      return Object.fromEntries(value.map((e) => [e.key as string, decode(item, e.value)]));
    }
    // Models answering without constrained decoding often write the natural map.
    if (isObject(value))
      return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, decode(item, v)]));
    return value;
  }
  if (Array.isArray(s.enum) && typeof value === 'string' && !s.enum.includes(value)) {
    // Documented Anthropic behaviour on some models: enum values may differ in capitalisation.
    const same = s.enum.filter(
      (e) => typeof e === 'string' && e.toLowerCase() === value.toLowerCase(),
    );
    return same.length === 1 ? same[0] : value;
  }
  if (s.type === 'array' && Array.isArray(value) && isObject(s.items)) {
    const items = s.items;
    return value.map((v) => decode(items, v));
  }
  if (s.type === 'object' && isObject(value)) {
    const properties = (s.properties ?? {}) as Record<string, JsonSchema>;
    const required = new Set((s.required ?? []) as string[]);
    return Object.fromEntries(
      Object.entries(value).flatMap(([k, v]) => {
        const p = Object.hasOwn(properties, k) ? properties[k] : undefined;
        if (!p) return [[k, v]];
        if (v === null && !required.has(k) && !nullable(p)) return [];
        return [[k, decode(p, v)]];
      }),
    );
  }
  return value;
}
