import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import type { LookupFunction } from 'node:net';
import { Readable } from 'node:stream';
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib';

export interface Address {
  address: string;
  family: number;
}
export interface RawResponse {
  status: number;
  header(name: string): string | null;
  body: AsyncIterable<Uint8Array>;
  /** Drops the connection without reading the rest. */
  discard(): void;
}

/**
 * One GET, no redirects, connected to the address that was already vetted. Resolving the name again here
 * would let an attacker's DNS server answer differently the second time.
 */
export function pinnedGet(
  url: URL,
  to: Address,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<RawResponse> {
  const lookup: LookupFunction = (_host, options, done) => {
    if (options.all) done(null, [to]);
    else done(null, to.address, to.family);
  };
  const send = url.protocol === 'https:' ? httpsRequest : httpRequest;
  return new Promise((resolve, reject) => {
    // agent: false avoids reusing a pooled connection made for another address.
    const req = send(url, { method: 'GET', headers, lookup, signal, agent: false }, (res) => {
      const encoding = (res.headers['content-encoding'] ?? 'identity').trim().toLowerCase();
      const decoder =
        encoding === 'gzip' || encoding === 'x-gzip'
          ? createGunzip()
          : encoding === 'br'
            ? createBrotliDecompress()
            : encoding === 'deflate'
              ? createInflate()
              : null;
      if (!decoder && encoding !== 'identity' && encoding !== '') {
        res.destroy();
        reject(new Error(`unsupported content encoding ${encoding.slice(0, 40)}`));
        return;
      }
      let body: Readable = res;
      if (decoder) {
        res.on('error', (e) => decoder.destroy(e));
        body = res.pipe(decoder);
      }
      // Errors before anyone iterates the body must not crash the process.
      body.on('error', () => {});
      resolve({
        status: res.statusCode ?? 0,
        header: (name) => {
          const v = res.headers[name];
          return Array.isArray(v) ? (v[0] ?? null) : (v ?? null);
        },
        body,
        discard: () => {
          body.destroy();
          res.destroy();
        },
      });
    });
    req.on('error', reject);
    req.end();
  });
}

export async function fetchedGet(
  fetchImpl: typeof fetch,
  url: URL,
  headers: Record<string, string>,
  signal: AbortSignal,
): Promise<RawResponse> {
  const res = await fetchImpl(url, { headers, signal, redirect: 'manual' });
  return {
    status: res.status,
    header: (name) => res.headers.get(name),
    body: res.body ?? Readable.from([]),
    discard: () => void res.body?.cancel().catch(() => {}),
  };
}
