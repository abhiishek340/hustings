import { lookup as dnsLookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { BRAND } from '@hustings/core';
import { isLocalName, isPublicAddress } from './address.ts';
import { kindFromName, readDocument, type DocumentKind } from './document.ts';
import { ResearchError } from './errors.ts';
import { fetchedGet, pinnedGet, type Address, type RawResponse } from './transport.ts';

export interface FetchOptions {
  signal: AbortSignal;
  /** Host names that may be contacted, with their subdomains. Empty or missing means any public host. */
  allowedHosts?: readonly string[];
  maxBytes?: number;
  timeoutMs?: number;
  /** For tests. It resolves names itself, so it does not get the address pinning of the default. */
  fetchImpl?: typeof fetch;
  lookup?: (host: string) => Promise<Address[]>;
}
export interface FetchedDocument {
  finalUrl: string;
  title: string;
  kind: DocumentKind;
  text: string;
  bytes: number;
  published: string | null;
}

export const MAX_REDIRECTS = 4;
const MAX_BYTES = 5 * 1024 * 1024;
const TIMEOUT_MS = 20_000;

const TYPES: Record<string, DocumentKind> = {
  'text/html': 'html',
  'application/xhtml+xml': 'html',
  'text/plain': 'text',
  'text/markdown': 'markdown',
  'text/x-markdown': 'markdown',
  'application/json': 'json',
  'text/csv': 'csv',
  'application/pdf': 'pdf',
};

export async function fetchPublicUrl(input: string, o: FetchOptions): Promise<FetchedDocument> {
  const timeout = AbortSignal.timeout(o.timeoutMs ?? TIMEOUT_MS);
  const signal = AbortSignal.any([o.signal, timeout]);
  let host = '';
  try {
    let url = parseUrl(input);
    for (let hop = 0; ; hop++) {
      host = url.hostname;
      const res = await get(url, o, signal);
      const location = [301, 302, 303, 307, 308].includes(res.status)
        ? res.header('location')
        : null;
      if (location === null) return await read(url, res, o.maxBytes ?? MAX_BYTES);
      res.discard();
      if (hop === MAX_REDIRECTS)
        throw new ResearchError('network', `The page redirected more than ${MAX_REDIRECTS} times.`);
      url = parseUrl(location, url);
    }
  } catch (error) {
    if (error instanceof ResearchError) throw error;
    if (o.signal.aborted) throw new ResearchError('cancelled', 'The download was cancelled.');
    if (timeout.aborted) throw new ResearchError('timeout', `${host} took too long to answer.`);
    const code = (error as { code?: unknown } | null)?.code;
    throw new ResearchError(
      'network',
      `Could not download from ${host}${typeof code === 'string' ? ` (${code})` : ''}.`,
    );
  }
}

function parseUrl(raw: string, base?: URL): URL {
  let url: URL;
  try {
    url = new URL(raw, base);
  } catch {
    throw new ResearchError('invalid-url', 'This is not a valid web address.');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:')
    throw new ResearchError('blocked', 'Only http and https addresses can be fetched.');
  if (url.username || url.password)
    throw new ResearchError(
      'blocked',
      'Addresses containing a user name or password are not fetched.',
    );
  if (url.port && url.port !== '80' && url.port !== '443')
    throw new ResearchError('blocked', `Port ${url.port} is not allowed; only 80 and 443 are.`);
  url.hash = '';
  return url;
}

const bare = (host: string) =>
  host
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\.+$/, '');

async function get(url: URL, o: FetchOptions, signal: AbortSignal): Promise<RawResponse> {
  const host = bare(url.hostname);
  const allowed = (o.allowedHosts ?? []).map(bare).filter(Boolean);
  if (allowed.length && !allowed.some((a) => host === a || host.endsWith(`.${a}`)))
    throw new ResearchError('blocked', `${host} is not on your list of allowed research hosts.`);

  // The URL parser has already turned decimal, octal and hex forms into a dotted address.
  const family = isIP(host);
  let addresses: Address[];
  if (family) addresses = [{ address: host, family }];
  else {
    if (isLocalName(host)) throw privateHost(host);
    addresses = await resolve(host, o.lookup, signal);
  }
  // One private answer among public ones is a rebinding attempt or a split-horizon name: refuse both.
  if (!addresses.every((a) => isPublicAddress(a.address))) throw privateHost(host);

  const headers = {
    'user-agent': `${BRAND.name}-research/1`,
    accept:
      'text/html,application/pdf,text/markdown,text/plain,application/json,text/csv;q=0.9,*/*;q=0.1',
    'accept-encoding': 'gzip, br',
  };
  signal.throwIfAborted();
  if (o.fetchImpl) return fetchedGet(o.fetchImpl, url, headers, signal);
  let failure: unknown;
  for (const address of addresses.slice(0, 3)) {
    try {
      return await pinnedGet(url, address, headers, signal);
    } catch (error) {
      failure = error;
      if (signal.aborted) break;
    }
  }
  throw failure;
}

const privateHost = (host: string) =>
  new ResearchError(
    'blocked',
    `${host} is on a private or reserved network, so it was not contacted.`,
  );

async function resolve(
  host: string,
  lookup: FetchOptions['lookup'],
  signal: AbortSignal,
): Promise<Address[]> {
  signal.throwIfAborted();
  const aborted = Promise.withResolvers<never>();
  const onAbort = () => aborted.reject(signal.reason);
  signal.addEventListener('abort', onAbort, { once: true });
  try {
    const found = await Promise.race([
      lookup ? lookup(host) : dnsLookup(host, { all: true }),
      aborted.promise,
    ]);
    if (found.length) return found;
  } catch (error) {
    if (signal.aborted) throw error;
  } finally {
    signal.removeEventListener('abort', onAbort);
  }
  throw new ResearchError('dns', `No address was found for ${host}.`);
}

async function read(url: URL, res: RawResponse, maxBytes: number): Promise<FetchedDocument> {
  try {
    if (res.status < 200 || res.status > 299)
      throw new ResearchError(
        'http-status',
        `${url.hostname} answered with HTTP ${res.status}, so nothing was read.`,
        res.status,
      );
    const header = res.header('content-type') ?? '';
    const type = (header.split(';')[0] ?? '').trim().toLowerCase();
    const known = TYPES[type] ?? (/^application\/[\w.-]+\+json$/.test(type) ? 'json' : undefined);
    if (!known)
      throw new ResearchError(
        'unsupported-type',
        `${url.hostname} sent ${type ? `"${type.slice(0, 80)}"` : 'no content type'}, which cannot be read as a source.`,
      );
    const named = kindFromName(url.pathname);
    const kind = known === 'text' && (named === 'markdown' || named === 'csv') ? named : known;

    const tooLarge = () =>
      new ResearchError('too-large', `The page is larger than ${Math.round(maxBytes / 1024)} KB.`);
    if (Number(res.header('content-length')) > maxBytes) throw tooLarge();
    const chunks: Uint8Array[] = [];
    let bytes = 0;
    for await (const chunk of res.body) {
      bytes += chunk.byteLength;
      if (bytes > maxBytes) throw tooLarge();
      chunks.push(chunk);
    }
    const charset = /charset\s*=\s*"?([\w-]{1,40})/i.exec(header)?.[1] ?? null;
    const doc = await readDocument(kind, Buffer.concat(chunks), charset);
    return {
      finalUrl: url.href,
      title: doc.title || decodeName(url) || url.hostname,
      kind,
      text: doc.text,
      bytes,
      published: doc.published,
    };
  } finally {
    res.discard();
  }
}

function decodeName(url: URL): string {
  const last = url.pathname.split('/').filter(Boolean).at(-1) ?? '';
  try {
    return decodeURIComponent(last).slice(0, 300);
  } catch {
    return last.slice(0, 300);
  }
}
