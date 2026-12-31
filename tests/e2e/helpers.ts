/// <reference lib="dom" />
import { join } from 'node:path';
import { expect, type Page } from '@playwright/test';
import type { TaskSpec } from '@hustings/core';
import { Service } from '@hustings/engine';
import { analysis, answers, redTeam, reviewFor, verdict } from '../helpers.ts';

/** Opens the app's data folder from this process, as Claude Code does through the CLI. */
export const openEngine = () =>
  new Service({ dbPath: join(process.env['E2E_HOME'] as string, 'hustings.sqlite') });

/** Completes up to `limit` tasks with prepared answers. The app only learns of them through the event log. */
export async function work(svc: Service, id: string, limit = 100): Promise<void> {
  let left = limit;
  while (left > 0) {
    const ready = svc.ready(id);
    if (!ready.length) return;
    for (const { spec } of ready) {
      if (left-- <= 0) return;
      svc.claim(id, spec.id, 'e2e');
      await svc.submit(id, spec.id, reply(svc, id, spec));
    }
  }
}

function reply(svc: Service, id: string, t: TaskSpec): unknown {
  const s = svc.store.state(id);
  const ids = (s.intake?.options ?? []).map((o) => o.id);
  const first = ids[0] ?? 'raise';
  const scores = (n: number) =>
    Object.fromEntries(
      (s.council?.criteria ?? []).map((c) => [c.id, c.direction === 'cost' ? 10 - n : n]),
    );
  return answers({
    analysis: analysis(
      first,
      {},
      {
        headline: 'Go with the first option',
        optionScores: ids.map((optionId, i) => ({ optionId, scores: scores(i === 0 ? 8 : 4) })),
      },
    ),
    'peer-review': () => reviewFor(s, t.advisorId as string),
    'red-team': redTeam({ target: first }),
    synthesis: verdict({ optionId: first, headline: 'Hire the contractor for three months' }),
  })(t, s);
}

/** Starts a session through the form, with a brief written by hand. Returns its id. */
export async function startSession(page: Page, question: string): Promise<string> {
  await page.goto('/new');
  await page.getByLabel('The decision').fill(question);
  await page.getByRole('radio', { name: /^Quick/ }).check();
  await page.getByRole('button', { name: 'Write the brief myself' }).click();
  await page.getByLabel('Option A', { exact: true }).fill('Hire a contractor');
  await page.getByLabel('Option B', { exact: true }).fill('Hire an employee');
  await page.getByRole('button', { name: 'Assemble the council' }).click();
  await expect(page).toHaveURL(/\/s\/[\w-]+$/);
  return new URL(page.url()).pathname.split('/')[2] as string;
}

/** Fails the test on anything the browser reports as broken. */
export function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  return errors;
}

export async function expectNoSidewaysScroll(page: Page) {
  const over = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(over, `${page.url()} scrolls sideways`).toBeLessThanOrEqual(0);
}

export const PAGES = [
  '/',
  '/welcome',
  '/new',
  '/advisors',
  '/advisors/skeptical-cfo',
  '/advisors/new',
  '/councils',
  '/workspace',
  '/history',
  '/journal',
  '/usage',
  '/settings',
  '/help',
  '/s/example-pricing',
  '/s/example-pricing/brief',
  '/s/example-pricing/evidence',
  '/s/example-pricing/arguments',
  '/s/example-pricing/votes',
  '/s/example-pricing/verdict',
  '/s/example-pricing/scenarios',
];
