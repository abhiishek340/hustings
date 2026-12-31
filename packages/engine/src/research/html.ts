const NAMED: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ensp: ' ',
  emsp: ' ',
  thinsp: ' ',
  shy: '',
  zwnj: '',
  zwj: '',
  ndash: '–',
  mdash: '—',
  minus: '−',
  hellip: '…',
  lsquo: '‘',
  rsquo: '’',
  sbquo: '‚',
  ldquo: '“',
  rdquo: '”',
  bdquo: '„',
  laquo: '«',
  raquo: '»',
  lsaquo: '‹',
  rsaquo: '›',
  bull: '•',
  middot: '·',
  copy: '©',
  reg: '®',
  trade: '™',
  deg: '°',
  plusmn: '±',
  times: '×',
  divide: '÷',
  frac12: '½',
  frac14: '¼',
  frac34: '¾',
  sup2: '²',
  sup3: '³',
  micro: 'µ',
  para: '¶',
  sect: '§',
  euro: '€',
  pound: '£',
  yen: '¥',
  cent: '¢',
  le: '≤',
  ge: '≥',
  ne: '≠',
  asymp: '≈',
  larr: '←',
  rarr: '→',
  aacute: 'á',
  eacute: 'é',
  iacute: 'í',
  oacute: 'ó',
  uacute: 'ú',
  agrave: 'à',
  egrave: 'è',
  igrave: 'ì',
  ograve: 'ò',
  ugrave: 'ù',
  acirc: 'â',
  ecirc: 'ê',
  icirc: 'î',
  ocirc: 'ô',
  ucirc: 'û',
  auml: 'ä',
  euml: 'ë',
  iuml: 'ï',
  ouml: 'ö',
  uuml: 'ü',
  ntilde: 'ñ',
  atilde: 'ã',
  otilde: 'õ',
  ccedil: 'ç',
  aring: 'å',
  oslash: 'ø',
  aelig: 'æ',
  szlig: 'ß',
  Auml: 'Ä',
  Ouml: 'Ö',
  Uuml: 'Ü',
  Eacute: 'É',
  Aring: 'Å',
  Oslash: 'Ø',
  AElig: 'Æ',
  Ccedil: 'Ç',
  Ntilde: 'Ñ',
};

export function decodeEntities(s: string): string {
  return s.replace(
    /&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|([A-Za-z][A-Za-z0-9]{1,9}));/g,
    (all, dec, hex, name) => {
      if (name) return Object.hasOwn(NAMED, name) ? (NAMED[name] as string) : all;
      const code = dec ? Number(dec) : Number.parseInt(hex, 16);
      const valid = code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff);
      return valid ? String.fromCodePoint(code) : '�';
    },
  );
}

/** Elements whose content is never prose. */
const SKIP = new Set([
  'script',
  'style',
  'noscript',
  'template',
  'svg',
  'math',
  'iframe',
  'object',
  'textarea',
  'select',
  'title',
]);
const BLOCK = new Set([
  'address',
  'article',
  'aside',
  'blockquote',
  'br',
  'dd',
  'details',
  'dialog',
  'div',
  'dl',
  'dt',
  'fieldset',
  'figcaption',
  'figure',
  'footer',
  'form',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'header',
  'hr',
  'li',
  'main',
  'nav',
  'ol',
  'p',
  'pre',
  'section',
  'summary',
  'table',
  'tbody',
  'thead',
  'tfoot',
  'tr',
  'ul',
]);
const PARAGRAPH = new Set([
  'p',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'blockquote',
  'table',
  'ul',
  'ol',
  'pre',
  'article',
  'section',
]);

/** ASCII only, so that offsets still match the original string. */
const lower = (s: string) => s.replace(/[A-Z]+/g, (c) => c.toLowerCase());

function attributes(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/([a-zA-Z][\w:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g))
    out[lower(m[1] as string)] ??= decodeEntities(m[2] ?? m[3] ?? m[4] ?? '');
  return out;
}

export interface HtmlDocument {
  text: string;
  title: string;
  published: string | null;
}

/**
 * Turns HTML into plain text in one forward pass, without a DOM and without running or loading anything.
 * It is for reading, not sanitising: never put the result into a page as markup.
 */
export function readHtml(html: string): HtmlDocument {
  const source = lower(html);
  const out: string[] = [];
  const meta: Record<string, string> = {};
  let title = '';
  let time = '';
  let ldDate = '';
  let quotesBroken = false;
  let i = 0;

  /** Index of the ">" that ends the tag at `from`, ignoring any inside quoted attributes. */
  const tagEnd = (from: number): number => {
    if (quotesBroken) return html.indexOf('>', from);
    let quote = '';
    for (let j = from; j < html.length; j++) {
      const c = html[j] as string;
      if (quote) {
        if (c === quote) quote = '';
      } else if (c === '>') return j;
      else if ((c === '"' || c === "'") && html[j - 1] === '=') quote = c;
    }
    quotesBroken = true;
    return html.indexOf('>', from);
  };

  while (i < html.length) {
    const open = html.indexOf('<', i);
    if (open < 0) {
      out.push(decodeEntities(html.slice(i)));
      break;
    }
    out.push(decodeEntities(html.slice(i, open)));
    if (html.startsWith('<!--', open)) {
      const end = html.indexOf('-->', open + 4);
      if (end < 0) break;
      i = end + 3;
      continue;
    }
    if (!/[a-z/!?]/.test(source[open + 1] ?? '')) {
      out.push('<');
      i = open + 1;
      continue;
    }
    const close = tagEnd(open + 1);
    if (close < 0) break;
    const tag = html.slice(open + 1, close);
    const name =
      /^\/?([a-z][a-z0-9-]*)/.exec(source.slice(open + 1, Math.min(close, open + 40)))?.[1] ?? '';
    const closing = tag.startsWith('/');
    i = close + 1;

    if (!closing && name === 'meta') {
      const a = attributes(tag);
      const key = lower(a.property ?? a.name ?? a.itemprop ?? '');
      if (key && a.content) meta[key] ??= a.content;
    } else if (!closing && name === 'time') {
      time ||= attributes(tag).datetime ?? '';
    }

    if (!closing && SKIP.has(name) && !(tag.endsWith('/') && (name === 'svg' || name === 'math'))) {
      const end = source.indexOf(`</${name}`, i);
      const inner = html.slice(i, end < 0 ? html.length : end);
      if (name === 'title') title ||= decodeEntities(inner).replace(/\s+/g, ' ').trim();
      if (name === 'script' && /ld\+json/i.test(tag))
        ldDate ||= /"datePublished"\s*:\s*"([^"]{4,40})"/.exec(inner)?.[1] ?? '';
      if (end < 0) break;
      const after = html.indexOf('>', end);
      if (after < 0) break;
      i = after + 1;
      out.push(' ');
      continue;
    }
    if (PARAGRAPH.has(name)) out.push('\n\n');
    else if (BLOCK.has(name)) out.push('\n');
    else if (name === 'td' || name === 'th') out.push(closing ? ' | ' : '');
  }

  return {
    text: tidy(out.join('')),
    title: (title || meta['og:title'] || '').slice(0, 300),
    published: asDate(
      meta['article:published_time'] ||
        meta.datepublished ||
        ldDate ||
        meta['citation_publication_date'] ||
        meta.date ||
        time,
    ),
  };
}

export const tidy = (s: string) =>
  s
    .replace(/\r\n?/g, '\n')
    .replace(/[^\S\n]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

/** The page's own statement of its date, as YYYY-MM-DD, or null if it is not a full date. */
export function asDate(raw: string): string | null {
  const m = /^\s*(\d{4})[-/](\d{1,2})[-/](\d{1,2})/.exec(raw);
  const iso = m ? `${m[1]}-${m[2]?.padStart(2, '0')}-${m[3]?.padStart(2, '0')}` : null;
  if (iso) return Number.isNaN(Date.parse(iso)) ? null : iso;
  const parsed = /\d{4}/.test(raw) && /[a-z]{3}/i.test(raw) ? Date.parse(`${raw} UTC`) : NaN;
  return Number.isNaN(parsed) ? null : new Date(parsed).toISOString().slice(0, 10);
}
