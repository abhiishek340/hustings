import { createServer, type RequestListener } from 'node:http';
import type { AddressInfo } from 'node:net';
import { gzipSync } from 'node:zlib';
import { describe, expect, it, vi } from 'vitest';
import {
  fetchPublicUrl,
  isPublicAddress,
  ResearchError,
  type FetchOptions,
} from '../src/research/index.ts';
import { pinnedGet } from '../src/research/transport.ts';
import { tinyPdf } from './research.pdf.ts';

const PUBLIC = [{ address: '93.184.215.14', family: 4 }];
const page = (
  body: ConstructorParameters<typeof Response>[0],
  type = 'text/html; charset=utf-8',
  init: ConstructorParameters<typeof Response>[1] = {},
) =>
  new Response(body, {
    ...init,
    headers: { 'content-type': type, ...(init.headers as Record<string, string>) },
  });
const redirect = (to: string) => new Response(null, { status: 302, headers: { location: to } });

function run(
  url: string,
  reply: Response | ((u: string) => Response),
  over: Partial<FetchOptions> = {},
) {
  const seen: string[] = [];
  const fetchImpl = (async (u: URL) => {
    seen.push(String(u));
    return typeof reply === 'function' ? reply(String(u)) : reply;
  }) as unknown as typeof fetch;
  const lookup = vi.fn(async (_host: string) => PUBLIC);
  return {
    seen,
    lookup,
    result: fetchPublicUrl(url, {
      signal: new AbortController().signal,
      fetchImpl,
      lookup,
      ...over,
    }),
  };
}
const refusal = async (r: ReturnType<typeof run>) => {
  const e = await r.result.then(
    () => null,
    (x: unknown) => x,
  );
  expect(e).toBeInstanceOf(ResearchError);
  return e as ResearchError;
};

describe('fetchPublicUrl', () => {
  it('reads a page with its title and date', async () => {
    const html =
      '<title>Report</title><meta property="article:published_time" content="2025-02-03T10:00:00Z"><p>Body text</p>';
    const { result } = run('https://example.com/a#part', page(html));
    expect(await result).toEqual({
      finalUrl: 'https://example.com/a',
      title: 'Report',
      kind: 'html',
      text: 'Body text',
      bytes: html.length,
      published: '2025-02-03',
    });
  });
  it('reads PDF, JSON and CSV by content type', async () => {
    expect(
      await run(
        'https://example.com/p',
        page(tinyPdf('Hello there world') as Uint8Array<ArrayBuffer>, 'application/pdf'),
      ).result,
    ).toMatchObject({
      kind: 'pdf',
      title: 'Tiny plan',
      text: 'Hello there world',
      published: '2025-03-04',
    });
    expect(
      await run('https://example.com/p', page('{"a":1}', 'application/ld+json')).result,
    ).toMatchObject({ kind: 'json' });
    expect(
      await run('https://example.com/data.csv', page('a,b\n1,2', 'text/plain')).result,
    ).toMatchObject({ kind: 'csv', title: 'data.csv' });
  });
  it('decodes the declared charset', async () => {
    const body = Uint8Array.from([0x3c, 0x70, 0x3e, 0xe9]);
    expect(
      (await run('https://example.com/', page(body, 'text/html; charset=iso-8859-1')).result).text,
    ).toBe('é');
  });

  it.each([
    'http://127.0.0.1/',
    'http://2130706433/',
    'http://0x7f.1/',
    'http://0177.0.0.1/',
    'http://0/',
    'http://10.1.2.3/',
    'http://172.20.0.1/',
    'http://192.168.1.1/',
    'http://100.64.0.1/',
    'http://169.254.169.254/latest/meta-data/',
    'http://224.0.0.1/',
    'http://255.255.255.255/',
    'http://[::1]/',
    'http://[::]/',
    'http://[::ffff:127.0.0.1]/',
    'http://[::ffff:a9fe:a9fe]/',
    'http://[fe80::1]/',
    'http://[fd00:ec2::254]/',
    'http://[ff02::1]/',
    'http://[64:ff9b::7f00:1]/',
    'http://[2002:7f00:1::]/',
    'http://localhost/',
    'http://LOCALHOST./',
    'http://a.localhost/',
    'http://metadata.google.internal/',
    'http://printer.local/',
    'http://intranet/',
    'https://example.com:8080/',
    'https://user:pw@example.com/',
    'file:///etc/passwd',
    'ftp://example.com/',
  ])('refuses %s before connecting', async (url) => {
    const r = run(url, page('secret'));
    expect((await refusal(r)).kind).toBe('blocked');
    expect(r.seen).toEqual([]);
    expect(r.lookup).not.toHaveBeenCalled();
  });
  it('refuses names that resolve to a private address, even partly', async () => {
    const r = run('https://sneaky.test/', page('secret'), {
      lookup: async () => [...PUBLIC, { address: '10.0.0.1', family: 4 }],
    });
    expect((await refusal(r)).kind).toBe('blocked');
    expect(r.seen).toEqual([]);
  });

  it.each([
    'http://169.254.169.254/latest/',
    'http://[::ffff:169.254.169.254]/',
    '//127.0.0.1/x',
    'https://example.com:22/',
    'file:///etc/passwd',
  ])('refuses a redirect to %s', async (to) => {
    const r = run('https://example.com/', redirect(to));
    expect((await refusal(r)).kind).toBe('blocked');
    expect(r.seen).toHaveLength(1);
  });
  it('checks DNS again after a redirect', async () => {
    const r = run('https://ok.test/', redirect('https://inside.test/'), {
      lookup: async (h) => (h === 'ok.test' ? PUBLIC : [{ address: '192.168.0.9', family: 4 }]),
    });
    expect((await refusal(r)).kind).toBe('blocked');
  });
  it('follows four redirects and no more', async () => {
    const chain = (last: number) => (u: string) => {
      const n = Number(new URL(u).pathname.slice(1));
      return n === last ? page('<p>done</p>') : redirect(`/${n + 1}`);
    };
    expect((await run('https://example.com/0', chain(4)).result).finalUrl).toBe(
      'https://example.com/4',
    );
    expect((await refusal(run('https://example.com/0', chain(5)))).kind).toBe('network');
  });
  it('applies the allowlist to subdomains and redirects', async () => {
    const allowedHosts = ['Example.com'];
    expect(
      (await run('https://www.example.com/', page('<p>hi</p>'), { allowedHosts }).result).text,
    ).toBe('hi');
    expect((await refusal(run('https://notexample.com/', page('x'), { allowedHosts }))).kind).toBe(
      'blocked',
    );
    expect(
      (
        await refusal(
          run('https://example.com/', redirect('https://other.test/'), { allowedHosts }),
        )
      ).kind,
    ).toBe('blocked');
  });

  it('stops at the size limit, declared or streamed', async () => {
    expect(
      (
        await refusal(
          run(
            'https://example.com/',
            page('x', 'text/plain', { headers: { 'content-length': '999' } }),
            { maxBytes: 100 },
          ),
        )
      ).kind,
    ).toBe('too-large');
    let pulled = 0;
    const endless = new ReadableStream({
      pull: (c) => {
        pulled++;
        c.enqueue(new Uint8Array(64).fill(97));
      },
    });
    expect(
      (await refusal(run('https://example.com/', page(endless, 'text/plain'), { maxBytes: 1000 })))
        .kind,
    ).toBe('too-large');
    expect(pulled).toBeLessThan(30);
  });
  it('says plainly why nothing was read', async () => {
    expect(
      await refusal(run('https://example.com/', page('x', 'text/html', { status: 404 }))),
    ).toMatchObject({ kind: 'http-status', status: 404 });
    expect((await refusal(run('https://example.com/', page('x', 'image/png')))).kind).toBe(
      'unsupported-type',
    );
    expect(
      (
        await refusal(
          run('https://example.com/', page('<div id=root></div><script>app()</script>')),
        )
      ).message,
    ).toContain('JavaScript');
    expect((await refusal(run('not a url', page('x')))).kind).toBe('invalid-url');
    expect(
      (
        await refusal(
          run('https://nope.test/', page('x'), {
            lookup: async () => {
              throw new Error('ENOTFOUND');
            },
          }),
        )
      ).kind,
    ).toBe('dns');
  });
  it('tells timeout from cancellation, including during DNS', async () => {
    const never = () => new Promise<never>(() => {});
    expect(
      (await refusal(run('https://example.com/', page('x'), { lookup: never, timeoutMs: 5 }))).kind,
    ).toBe('timeout');
    const stop = new AbortController();
    const r = run('https://example.com/', page('x'), { lookup: never, signal: stop.signal });
    stop.abort();
    expect((await refusal(r)).kind).toBe('cancelled');
  });
});

describe('isPublicAddress', () => {
  it.each(['8.8.8.8', '172.32.0.1', '2606:4700::1111'])('allows %s', (a) =>
    expect(isPublicAddress(a)).toBe(true),
  );
  it.each(['', 'example.com', '168.63.129.16', '2001:db8::1', '2001::1', 'fe80::1%en0'])(
    'refuses %j',
    (a) => expect(isPublicAddress(a)).toBe(false),
  );
});

describe('pinnedGet', () => {
  async function serve<T>(handler: RequestListener, use: (port: number) => Promise<T>): Promise<T> {
    const server = createServer(handler);
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    try {
      return await use((server.address() as AddressInfo).port);
    } finally {
      server.closeAllConnections();
      server.close();
    }
  }
  const text = async (body: AsyncIterable<Uint8Array>) => {
    const parts: Uint8Array[] = [];
    for await (const c of body) parts.push(c);
    return Buffer.concat(parts).toString();
  };
  it('connects to the vetted address whatever DNS says, and unpacks gzip', async () => {
    await serve(
      (req, res) =>
        res
          .writeHead(200, { 'content-encoding': 'gzip', 'x-host': req.headers.host })
          .end(gzipSync('packed')),
      async (port) => {
        const url = new URL(`http://does-not-resolve.invalid:${port}/`);
        const res = await pinnedGet(
          url,
          { address: '127.0.0.1', family: 4 },
          {},
          new AbortController().signal,
        );
        expect(res.header('x-host')).toBe(`does-not-resolve.invalid:${port}`);
        expect(await text(res.body)).toBe('packed');
      },
    );
  });
  it('fails cleanly on a body that breaks off', async () => {
    await serve(
      (_req, res) => {
        res.writeHead(200, { 'content-encoding': 'gzip' });
        res.write(gzipSync('packed'.repeat(100)).subarray(0, 12));
        setTimeout(() => res.destroy(), 5);
      },
      async (port) => {
        const res = await pinnedGet(
          new URL(`http://x.invalid:${port}/`),
          { address: '127.0.0.1', family: 4 },
          {},
          new AbortController().signal,
        );
        await expect(text(res.body)).rejects.toThrow();
      },
    );
  });
});
