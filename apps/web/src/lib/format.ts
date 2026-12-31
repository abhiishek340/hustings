export const date = (iso: string): string =>
  new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
export const time = (iso: string): string =>
  new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
export const duration = (ms: number): string => {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  return m < 60 ? `${m}m ${s % 60}s` : `${Math.floor(m / 60)}h ${m % 60}m`;
};
export const n1 = (x: number | null | undefined): string =>
  x === null || x === undefined ? 'n/a' : x.toFixed(1);
export const pct = (x: number | null | undefined): string =>
  x === null || x === undefined ? 'n/a' : `${Math.round(x * 100)}%`;
export const int = (x: number | null | undefined): string =>
  x === null || x === undefined ? 'Not reported' : Math.round(x).toLocaleString();
export const money = (x: number): string =>
  `${x < 0 ? '-' : ''}$${Math.abs(x).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
export const usd = (x: number | null | undefined): string =>
  x === null || x === undefined ? 'Not available' : `$${x.toFixed(x < 1 ? 4 : 2)}`;
export const compact = (x: number): string => {
  const a = Math.abs(x);
  const s = x < 0 ? '-' : '';
  return a >= 1e6
    ? `${s}$${+(a / 1e6).toFixed(1)}M`
    : a >= 1e4
      ? `${s}$${+(a / 1e3).toFixed(1)}K`
      : `${s}$${Math.round(a).toLocaleString()}`;
};
export const plural = (n: number, one: string, many = `${one}s`): string =>
  `${n} ${n === 1 ? one : many}`;
export const cap = (s: string): string =>
  s.charAt(0).toUpperCase() + s.slice(1).replaceAll('-', ' ');
/** Ends a sentence that people or models wrote, without doubling their punctuation. */
export const stop = (s: string): string => {
  const t = s.trim();
  return !t || /[.!?\u2026:]["')\]\u201d\u2019]*$/.test(t) ? t : `${t}.`;
};
export const cap1 = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
export const bytes = (n: number): string =>
  n < 1024
    ? `${n} B`
    : n < 1048576
      ? `${(n / 1024).toFixed(0)} KB`
      : `${(n / 1048576).toFixed(1)} MB`;
/** Local calendar date, for date inputs and due checks. */
export const today = (plusDays = 0): string => {
  const d = new Date(Date.now() + plusDays * 86_400_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const slugify = (s: string): string =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
/** "A", "B", ... by option position, so the letter never depends on the result. */
export const letter = (i: number): string => (i < 0 ? '?' : String.fromCharCode(65 + i));
