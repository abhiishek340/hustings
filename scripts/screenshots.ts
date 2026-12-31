/// <reference lib="dom" />
/**
 * Photographs the real app for the documentation.
 *   node scripts/screenshots.ts            the images used in the docs
 *   node scripts/screenshots.ts --all DIR  every page, at four sizes, in both themes
 *   node scripts/screenshots.ts --replay   docs/assets/replay.gif, one frame per event (needs ffmpeg)
 */
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, type Browser } from '@playwright/test';

const all = process.argv.includes('--all');
const replay = process.argv.includes('--replay');
const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7);
const out = all ? (process.argv.at(-1) as string) : 'docs/assets/screenshots';
const port = Number(process.env['SHOT_PORT'] ?? 4398);
const base = `http://localhost:${port}`;
interface Shot {
  name: string;
  path: string;
  size?: [number, number];
  dark?: boolean;
  full?: boolean;
  /** Event to stop at in a replay. */
  at?: string;
}
const S = '/s/example-pricing';
const B = '/s/example-build-or-buy';
const docs: Shot[] = [
  { name: 'boardroom', path: `${B}?replay=1`, at: 'debate' },
  { name: 'home', path: '/' },
  { name: 'new-decision', path: '/new' },
  { name: 'verdict', path: `${S}/verdict` },
  { name: 'evidence', path: `${S}/evidence` },
  { name: 'arguments', path: `${S}/arguments` },
  { name: 'votes', path: `${S}/votes` },
  { name: 'scenarios', path: `${S}/scenarios` },
  { name: 'advisors', path: '/advisors' },
  { name: 'advisor', path: '/advisors/skeptical-cfo' },
  { name: 'councils', path: '/councils' },
  { name: 'settings', path: '/settings' },
  { name: 'boardroom-dark', path: B, dark: true },
  { name: 'boardroom-mobile', path: S, size: [390, 844] },
];
const PAGES = [
  '/',
  '/welcome',
  '/new',
  '/advisors',
  '/advisors/skeptical-cfo',
  '/advisors/drucker-lens',
  '/advisors/new',
  '/councils',
  '/workspace',
  '/history',
  '/journal',
  '/usage',
  '/settings',
  '/help',
  B,
  `${B}/brief`,
  `${B}/evidence`,
  `${B}/arguments`,
  `${B}/votes`,
  `${B}/verdict`,
  `${S}/scenarios`,
];
const every: Shot[] = PAGES.flatMap((path) =>
  (
    [
      ['1440', [1440, 900], false],
      ['1280d', [1280, 800], true],
      ['768', [768, 1024], false],
      ['390', [390, 844], false],
    ] as const
  ).map(([tag, size, dark]) => ({
    name: `${path.replace(/^\//, '').replaceAll('/', '_') || 'home'}-${tag}`,
    path,
    size: [...size] as [number, number],
    dark,
    full: true,
  })),
);

async function film(browser: Browser) {
  const frames = mkdtempSync(join(tmpdir(), 'hustings-film-'));
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    colorScheme: 'dark',
    reducedMotion: 'reduce',
  });
  await page.goto(`${base}${B}?replay=1`);
  await page.getByRole('button', { name: 'Pause' }).click();
  await page.evaluate(() => document.fonts.ready);
  const slider = page.locator('.replay input[type=range]');
  const last = Number(await slider.getAttribute('max'));
  await slider.press('Home');
  await slider.blur();
  for (let i = 0; i <= last; i++) {
    await page.waitForTimeout(60);
    await page.screenshot({ path: join(frames, `${String(i).padStart(4, '0')}.png`) });
    await page.keyboard.press('ArrowRight');
  }
  await page.close();
  const made = spawnSync(
    'ffmpeg',
    [
      ...['-y', '-loglevel', 'error', '-framerate', '5', '-i', join(frames, '%04d.png'), '-vf'],
      'tpad=stop_mode=clone:stop_duration=3,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=none:diff_mode=rectangle',
      'docs/assets/replay.gif',
    ],
    { stdio: 'inherit' },
  );
  rmSync(frames, { recursive: true, force: true });
  if (made.status !== 0) throw new Error('ffmpeg failed. Is it installed?');
}

const home = mkdtempSync(join(tmpdir(), 'hustings-shots-'));
const server = spawn(
  process.execPath,
  ['apps/cli/src/main.ts', 'serve', '--no-open', '--port', String(port)],
  { env: { ...process.env, HUSTINGS_HOME: home }, stdio: 'ignore' },
);
try {
  for (let i = 0; ; i++) {
    if (
      await fetch(`${base}/api/meta`).then(
        (r) => r.ok,
        () => false,
      )
    )
      break;
    if (i > 100) throw new Error('The app did not start');
    await new Promise((r) => setTimeout(r, 100));
  }
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  if (replay) await film(browser);
  const queue = (replay ? [] : all ? every : docs).filter((s) => !only || s.name.includes(only));
  await Promise.all(
    Array.from({ length: 5 }, async () => {
      for (let s = queue.shift(); s; s = queue.shift()) {
        const [width, height] = s.size ?? [1440, 900];
        const page = await browser.newPage({
          viewport: { width, height },
          deviceScaleFactor: all ? 1 : 2,
          colorScheme: s.dark ? 'dark' : 'light',
          reducedMotion: 'reduce',
        });
        await page.goto(base + s.path);
        await page.getByRole('heading').first().waitFor();
        await page.waitForLoadState('networkidle');
        if (s.at) {
          await page.getByRole('button', { name: 'Pause' }).click();
          const next = page.getByRole('button', { name: 'Next stage' });
          while (!(await page.locator('.replay .scrub b').innerText()).toLowerCase().includes(s.at))
            await next.click();
          for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight');
        }
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(250);
        await page.screenshot({ path: join(out, `${s.name}.png`), fullPage: s.full ?? false });
        await page.close();
      }
    }),
  );
  await browser.close();
} finally {
  server.kill();
  rmSync(home, { recursive: true, force: true });
}
