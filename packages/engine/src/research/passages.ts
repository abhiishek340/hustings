export interface PassageSource {
  ref: string;
  title: string;
  text: string;
}
export interface Passage extends PassageSource {
  /** BM25 score; 0 when the passage was included only as an opening. */
  score: number;
}

const TARGET = 900;
const MAX_CHUNK = 1400;
const STOP = new Set(
  'a an and are as at be been but by can do does for from had has have how i if in into is it its may more not of on or our should so than that the their them then there these they this to was we were what when which who will with would you your'.split(
    ' ',
  ),
);

const terms = (s: string): string[] =>
  (s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
    .filter((w) => !STOP.has(w))
    // A light plural stem: "prices" finds "price".
    .map((w) => (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w));

/** Splits at the last sentence, line or word break before the limit. */
function split(paragraph: string): string[] {
  const out: string[] = [];
  let rest = paragraph;
  while (rest.length > MAX_CHUNK) {
    const head = rest.slice(0, MAX_CHUNK);
    const breaks = [head.lastIndexOf('\n'), head.lastIndexOf('. ') + 1, head.lastIndexOf(' ')];
    const cut = breaks.find((b) => b > MAX_CHUNK / 3) ?? MAX_CHUNK;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out;
}

function chunks(text: string): string[] {
  const out: string[] = [];
  let current = '';
  for (const p of text.split(/\n\s*\n/).flatMap((x) => split(x.trim()))) {
    if (current && current.length + p.length > TARGET) {
      out.push(current);
      current = '';
    }
    current = current ? `${current}\n\n${p}` : p;
  }
  if (current) out.push(current);
  return out;
}

/**
 * The passages most relevant to the query, up to `budgetChars` of text, in document order. If nothing
 * matches, the opening of each document is used, so that a source is never silently dropped.
 */
export function selectPassages(
  docs: readonly PassageSource[],
  query: string,
  budgetChars: number,
): Passage[] {
  const seen = new Set<string>();
  const all = docs.flatMap((d, doc) =>
    chunks(d.text).flatMap((text, order) => {
      if (seen.has(text)) return [];
      seen.add(text);
      const counts = new Map<string, number>();
      const list = terms(`${d.title} ${text}`);
      for (const t of list) counts.set(t, (counts.get(t) ?? 0) + 1);
      return [
        { ref: d.ref, title: d.title, text, doc, order, counts, length: list.length, score: 0 },
      ];
    }),
  );
  if (!all.length) return [];
  const average = all.reduce((n, c) => n + c.length, 0) / all.length || 1;
  for (const term of new Set(terms(query))) {
    const df = all.filter((c) => c.counts.has(term)).length;
    if (!df) continue;
    const idf = Math.log(1 + (all.length - df + 0.5) / (df + 0.5));
    for (const c of all) {
      const tf = c.counts.get(term) ?? 0;
      c.score += (idf * tf * 2.2) / (tf + 1.2 * (0.25 + (0.75 * c.length) / average));
    }
  }
  const relevant = all
    .filter((c) => c.score > 0)
    .sort((a, b) => b.score - a.score || a.doc - b.doc || a.order - b.order);
  const ranked = relevant.length
    ? relevant
    : all.toSorted((a, b) => a.order - b.order || a.doc - b.doc);
  let left = budgetChars;
  const chosen = ranked.filter((c) => {
    if (c.text.length > left) return false;
    left -= c.text.length;
    return true;
  });
  return chosen
    .sort((a, b) => a.doc - b.doc || a.order - b.order)
    .map(({ ref, title, text, score }) => ({ ref, title, text, score }));
}
