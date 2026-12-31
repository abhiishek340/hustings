import type { EvidenceDraft, Verifier } from '@hustings/core';

const MIN_CHARACTERS = 12;
const MIN_WORDS = 3;
const words = new Intl.Segmenter('en', { granularity: 'word' });
const wordCount = (s: string) => [...words.segment(s)].filter((w) => w.isWordLike).length;

/** Removes differences of typography only. Words, digits and signs must still agree. */
function normalise(s: string): string {
  return s
    .replace(/[\u00ad\u200b-\u200d\u2060\ufeff]/g, '')
    .replace(/…/g, '...')
    .normalize('NFKC')
    .replace(/[\u2018\u2019\u201a\u201b\u2032`´]/g, "'")
    .replace(/[\u201c-\u201f\u2033«»]/g, '"')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/[*]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/ ?-+ ?/g, '-')
    .toLowerCase()
    .trim();
}

/** Scripts written with spaces; elsewhere a match can start or end anywhere. */
const SPACED = /[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\p{Nd}]/u;

/** Stops "grew by 5" matching "grew by 50%" or "grew by 5.4%". */
function wholeWords(text: string, start: number, end: number): boolean {
  const first = text[start] ?? '';
  const last = text[end - 1] ?? '';
  const before = text.slice(Math.max(0, start - 2), start);
  const after = text.slice(end, end + 2);
  if (SPACED.test(first) && SPACED.test(before.at(-1) ?? '')) return false;
  if (SPACED.test(last) && SPACED.test(after[0] ?? '')) return false;
  if (/\d/.test(first) && /\d[.,]$/.test(before)) return false;
  if (/\d/.test(last) && /^[.,]\d/.test(after)) return false;
  return true;
}

function find(text: string, fragment: string, from: number): number {
  for (let i = text.indexOf(fragment, from); i >= 0; i = text.indexOf(fragment, i + 1))
    if (wholeWords(text, i, i + fragment.length)) return i;
  return -1;
}

function inOrder(text: string, fragments: string[]): boolean {
  let from = 0;
  for (const f of fragments) {
    const i = find(text, f, from);
    if (i < 0) return false;
    from = i + f.length;
  }
  return true;
}

export interface QuoteMatch {
  matched: boolean;
  note: string;
  /** The excerpt was not specific enough to check either way. */
  tooShort: boolean;
}

/** Looks for an excerpt in the text it claims to come from. */
export function matchQuote(excerpt: string, text: string): QuoteMatch {
  const fragments = normalise(excerpt)
    .split(/\s*[[(]?\.{3,}[\])]?\s*/)
    .map((f) => f.replace(/^["'\s]+|["'\s.,;:]+$/g, ''))
    .filter(Boolean);
  const whole = fragments.join(' ');
  if (whole.length < MIN_CHARACTERS || wordCount(whole) < MIN_WORDS)
    return {
      matched: false,
      tooShort: true,
      note: `The excerpt is too short to check; it needs at least ${MIN_WORDS} words and ${MIN_CHARACTERS} characters.`,
    };
  // "profits ... not ... rose" could be assembled from almost any page.
  if (fragments.length > 1 && fragments.some((f) => f.length < 8 || wordCount(f) < 2))
    return {
      matched: false,
      tooShort: true,
      note: 'A part of the excerpt between ellipses is too short to check.',
    };
  // PDF text breaks words across lines, but a real hyphen can also end a line. Try both readings.
  const joined = text.replace(/(\p{L})[-\u2010]\n\s*(\p{Ll})/gu, '$1$2');
  const matched =
    inOrder(normalise(text), fragments) ||
    (joined !== text && inOrder(normalise(joined), fragments));
  if (!matched)
    return {
      matched: false,
      tooShort: false,
      note: 'The excerpt was not found in the retrieved text.',
    };
  return {
    matched: true,
    tooShort: false,
    note:
      fragments.length > 1
        ? `All ${fragments.length} parts of the excerpt were found in the retrieved text, in this order.`
        : 'The excerpt was found in the retrieved text.',
  };
}

export interface VerifiableSource {
  ref: string;
  /** null when retrieval was tried and failed. */
  text: string | null;
}

/** Compares URLs without the fragment, a trailing slash or letter case in the host. */
function refKey(ref: string): string {
  const trimmed = ref.trim();
  if (!URL.canParse(trimmed)) return trimmed;
  const url = new URL(trimmed);
  url.hash = '';
  return url.href.replace(/\/$/, '');
}

/**
 * Checks evidence against text this app retrieved. A match shows that the source says it, not that it
 * is true.
 */
export function makeVerifier(sources: readonly VerifiableSource[]): Verifier {
  const byRef = new Map<string, string | null>();
  for (const s of sources) {
    const key = refKey(s.ref);
    if (byRef.get(key) == null) byRef.set(key, s.text);
  }
  return (d: EvidenceDraft) => {
    const key = refKey(d.source.ref);
    const text = key ? byRef.get(key) : undefined;
    if (text === undefined) {
      if (d.source.kind === 'user' || d.source.kind === 'memory')
        return {
          verification: 'user-attested',
          verificationNote: 'Attributed to you or your saved notes. Taken as given, not checked.',
        };
      return {
        verification: 'reported',
        verificationNote:
          'This app never retrieved the source, so the claim rests on the research agent.',
      };
    }
    if (text === null)
      return {
        verification: 'unavailable',
        verificationNote: 'The source could not be retrieved, so the excerpt was not checked.',
      };
    if (!d.excerpt.trim())
      return {
        verification: 'reported',
        verificationNote: 'The source was retrieved, but no excerpt was given to check against it.',
      };
    const match = matchQuote(d.excerpt, text);
    return {
      verification: match.matched ? 'quote-matched' : match.tooShort ? 'reported' : 'mismatch',
      verificationNote: match.note,
    };
  };
}
