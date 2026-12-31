import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { AppError } from './errors.ts';
import type { Env } from './config.ts';

/** PDFs are printed by a Chromium browser the user already has. Nothing is downloaded. */
export function findBrowser(env: Env = process.env): string | null {
  const own = env['HUSTINGS_BROWSER'];
  if (own) return existsSync(own) ? own : null;
  const mac = ['Google Chrome', 'Chromium', 'Microsoft Edge', 'Brave Browser'].flatMap((n) => [
    `/Applications/${n}.app/Contents/MacOS/${n}`,
    join(homedir(), `Applications/${n}.app/Contents/MacOS/${n}`),
  ]);
  const linux = [
    'google-chrome',
    'google-chrome-stable',
    'chromium',
    'chromium-browser',
    'microsoft-edge',
  ].flatMap((n) => [`/usr/bin/${n}`, `/snap/bin/${n}`]);
  const win = [
    'Google\\Chrome\\Application\\chrome.exe',
    'Microsoft\\Edge\\Application\\msedge.exe',
  ].flatMap((p) =>
    [env['PROGRAMFILES'], env['PROGRAMFILES(X86)']].filter(Boolean).map((b) => `${b}\\${p}`),
  );
  const found = [...mac, ...linux, ...win].find((p) => existsSync(p));
  if (found) return found;
  for (const cache of [
    join(homedir(), 'Library/Caches/ms-playwright'),
    join(homedir(), '.cache/ms-playwright'),
  ]) {
    if (!existsSync(cache)) continue;
    for (const d of readdirSync(cache)
      .filter((x) => x.startsWith('chromium_headless_shell-'))
      .sort()
      .reverse())
      for (const sub of [
        'chrome-headless-shell-mac-arm64',
        'chrome-headless-shell-mac-x64',
        'chrome-headless-shell-linux64',
      ]) {
        const p = join(cache, d, sub, 'chrome-headless-shell');
        if (existsSync(p)) return p;
      }
  }
  return null;
}

export async function htmlToPdf(
  html: string,
  browser = findBrowser(),
  timeoutMs = 45_000,
): Promise<Buffer> {
  if (!browser)
    throw new AppError(
      501,
      'no-browser',
      'PDF export needs Chrome, Edge or Chromium. Install one, set HUSTINGS_BROWSER, or export HTML and print it.',
    );
  const dir = mkdtempSync(join(tmpdir(), 'hustings-pdf-'));
  try {
    const src = join(dir, 'report.html');
    const out = join(dir, 'report.pdf');
    writeFileSync(src, html, { mode: 0o600 });
    await new Promise<void>((resolve, reject) => {
      const child = spawn(
        browser,
        [
          '--headless',
          '--disable-gpu',
          '--no-first-run',
          '--disable-extensions',
          '--disable-background-networking',
          `--user-data-dir=${join(dir, 'profile')}`,
          '--no-pdf-header-footer',
          `--print-to-pdf=${out}`,
          pathToFileURL(src).href,
        ],
        { stdio: 'ignore' },
      );
      const finish = (err?: Error) => {
        clearInterval(poll);
        clearTimeout(limit);
        child.kill('SIGKILL');
        if (err) reject(err);
        else resolve();
      };
      let size = -1;
      // Some Chrome builds keep running after printing, so watch for a finished file as well as for exit.
      const poll = setInterval(() => {
        if (!existsSync(out)) return;
        const now = readFileSync(out);
        if (now.length > 0 && now.length === size && now.subarray(-1024).includes('%%EOF'))
          finish();
        size = now.length;
      }, 150);
      const limit = setTimeout(
        () =>
          finish(new AppError(504, 'pdf-timeout', 'The browser did not finish printing in time')),
        timeoutMs,
      );
      child.on('error', (e) =>
        finish(new AppError(500, 'pdf-failed', `The browser could not start: ${e.message}`)),
      );
      child.on('exit', () =>
        finish(
          existsSync(out)
            ? undefined
            : new AppError(500, 'pdf-failed', 'The browser exited without writing a PDF'),
        ),
      );
    });
    return readFileSync(out);
  } finally {
    try {
      rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    } catch {
      // The OS clears its temp directory; a locked profile file is not worth failing an export.
    }
  }
}
