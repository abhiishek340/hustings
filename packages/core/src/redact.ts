/** Best-effort redaction for logs and exports. Documented as best-effort; it is not a DLP system. */
const PATTERNS: [RegExp, string][] = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, '[private key]'],
  [/\b(?:sk|pk|rk)-[A-Za-z0-9_-]{16,}\b/g, '[api key]'],
  [/\bAIza[0-9A-Za-z_-]{30,}\b/g, '[api key]'],
  [/\b(?:ghp|gho|ghs|github_pat)_[A-Za-z0-9_]{20,}\b/g, '[token]'],
  [/\bAKIA[0-9A-Z]{16}\b/g, '[access key]'],
  [/\bBearer\s+[A-Za-z0-9._~+/-]{12,}=*/gi, 'Bearer [token]'],
  [/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[email]'],
  [/(?<![\d-])(?:\+?\d{1,3}[ .-]?)?\(?\d{3}\)?[ .-]\d{3}[ .-]\d{4}(?![\d-])/g, '[phone]'],
];
const MONEY = /(?:[$€£₹]\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:k|m|bn|million|billion))?\b)/gi;

export interface RedactOptions {
  terms?: readonly string[];
  money?: boolean;
}

export function redactText(input: string, opts: RedactOptions = {}): string {
  let out = input;
  for (const [re, to] of PATTERNS) out = out.replace(re, to);
  if (opts.money) out = out.replace(MONEY, '[amount]');
  for (const term of [...(opts.terms ?? [])]
    .map((t) => t.trim())
    .filter((t) => t.length > 1)
    .sort((a, b) => b.length - a.length))
    out = out.replace(new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '[redacted]');
  return out;
}

const STRUCTURAL = new Set([
  'id',
  'optionId',
  'advisorId',
  'taskId',
  'sessionId',
  'workspaceId',
  'seed',
  'type',
  'at',
  'key',
]);

export function redactDeep<T>(value: T, opts: RedactOptions = {}): T {
  if (typeof value === 'string') return redactText(value, opts) as T;
  if (Array.isArray(value)) return value.map((v) => redactDeep(v, opts)) as T;
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, STRUCTURAL.has(k) ? v : redactDeep(v, opts)]),
    ) as T;
  return value;
}
