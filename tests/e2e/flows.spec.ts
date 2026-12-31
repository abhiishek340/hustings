/// <reference lib="dom" />
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { openEngine, startSession, watchErrors, work } from './helpers.ts';

test('a fresh install explains itself and offers a recorded example', async ({ page }) => {
  const errors = watchErrors(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByRole('link', { name: 'Should Kettlebook move from $29 to $49?' }).click();
  await expect(page.getByText('Recorded example').first()).toBeVisible();
  await expect(page.getByText('no model was called')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the demo replays, pauses and steps through its stages', async ({ page }) => {
  await page.goto('/s/example-pricing?replay=1');
  const bar = page.getByRole('region', { name: 'Replay' });
  await bar.getByRole('button', { name: 'Pause' }).click();
  const slider = bar.getByRole('slider');
  const start = Number(await slider.inputValue());
  await bar.getByRole('button', { name: 'Next stage' }).click();
  expect(Number(await slider.inputValue())).toBeGreaterThan(start);
  await slider.fill((await slider.getAttribute('max')) as string);
  await expect(page.getByText('Charge new customers $49 this month').first()).toBeVisible();
  await bar.getByRole('button', { name: 'Exit replay' }).click();
  await expect(bar).toBeHidden();
});

test('a decision goes from question to outcome review', async ({ page }) => {
  test.setTimeout(60_000);
  const errors = watchErrors(page);
  const svc = openEngine();
  try {
    const id = await startSession(page, 'Should we hire a contractor or an employee for support?');

    await test.step('choose the council', async () => {
      const seats = page.getByRole('button', { name: /^Remove / });
      await expect(seats).toHaveCount(3);
      await seats.first().click();
      await expect(seats).toHaveCount(2);
      await page.getByLabel('Add an advisor').fill('ethicist');
      await page.getByRole('button', { name: 'Add The Ethicist' }).click();
      await page.getByRole('button', { name: 'Seat this council' }).click();
      await expect(page.getByRole('button', { name: /^The Ethicist/ })).toBeVisible();
    });

    await test.step('watch work done by another process appear', async () => {
      await expect(page.getByText('Waiting for Claude Code.')).toBeVisible();
      await work(svc, id, 1);
      await expect(page.getByText('Go with the first option').first()).toBeVisible();
      await work(svc, id);
      await expect(page.getByText('Hire the contractor for three months').first()).toBeVisible();
    });

    await test.step('inspect an advisor', async () => {
      await page.getByRole('button', { name: /^The Ethicist/ }).click();
      const sheet = page.getByRole('dialog', { name: 'The Ethicist' });
      await expect(sheet.getByText('Go with the first option')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(sheet).toBeHidden();
    });

    await test.step('see the votes', async () => {
      await page.getByRole('link', { name: 'Votes', exact: true }).click();
      await expect(page.getByRole('heading', { name: /Hire a contractor/ }).first()).toBeVisible();
    });

    await test.step('record what was decided', async () => {
      await page.getByRole('link', { name: 'Verdict', exact: true }).click();
      await page.getByRole('button', { name: 'Record what you decided' }).click();
      const form = page.getByRole('dialog', { name: 'Record what you decided' });
      await form.getByLabel('What do you expect to happen?').fill('Replies within a day');
      await form.getByLabel('Measured by').fill('Reply time');
      await form.getByLabel('Unit').fill('hours');
      await form.getByLabel('Target', { exact: true }).fill('24');
      await form.getByLabel('Higher is better').uncheck();
      await form.getByRole('button', { name: 'Record decision' }).click();
      await page.getByRole('link', { name: 'See the outcome record' }).click();
    });

    await test.step('review how it turned out', async () => {
      await page.getByRole('button', { name: 'Review now' }).click();
      await page.getByLabel('Reply time now (hours)').fill('20');
      await page.getByLabel('What happened?').fill('The contractor cleared the queue.');
      await page.getByLabel('Lesson').fill('Start with a trial.');
      await page.getByRole('button', { name: 'Save review' }).click();
      await expect(page.getByText('Target met')).toBeVisible();
      await page.goto('/workspace');
      await expect(page.getByText('Start with a trial.').first()).toBeVisible();
    });

    await test.step('find it in history', async () => {
      await page.goto('/history');
      await page.getByLabel('Search decisions').fill('contractor');
      await expect(page.getByRole('link', { name: /contractor/i }).first()).toBeVisible();
      await page.getByLabel('Search decisions').fill('zzzz');
      await expect(page.getByText('No decision matches')).toBeVisible();
    });
    expect(errors).toEqual([]);
  } finally {
    svc.close();
  }
});

test('an unfinished question is refused with a reason', async ({ page }) => {
  await page.goto('/new');
  await page.getByLabel('The decision').fill('Hm');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByText('Describe the decision in a sentence or two.')).toBeVisible();
});

for (const [format, starts] of [
  ['Markdown', '# '],
  ['Web page', '<!doctype html>'],
  ['JSON', '{'],
] as const)
  test(`exports a report as ${format}`, async ({ page }) => {
    await page.goto('/s/example-pricing/verdict');
    await page.getByRole('button', { name: 'Export' }).click();
    const download = page.waitForEvent('download');
    await page.getByRole('link', { name: `Download ${format}` }).click();
    const text = readFileSync(await (await download).path(), 'utf8');
    expect(text.toLowerCase().startsWith(starts)).toBe(true);
    expect(text).toContain('Kettlebook');
  });

test('redaction removes the words and amounts it is told to', async ({ page }) => {
  await page.goto('/s/example-pricing/verdict');
  await page.getByRole('button', { name: 'Export' }).click();
  await page.getByLabel('Remove amounts of money').check();
  await page.getByLabel('Also remove these words').fill('Kettlebook');
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Download Markdown' }).click();
  const text = readFileSync(await (await download).path(), 'utf8');
  expect(text).not.toContain('Kettlebook');
  expect(text).not.toContain('$49');
});

test('compares scenarios and adds one', async ({ page }) => {
  await page.goto('/s/example-pricing/scenarios');
  await expect(page.getByRole('heading', { name: 'Compared' })).toBeVisible();
  await page.getByRole('tab', { name: 'Revenue' }).click();
  await page.getByLabel('Price today').fill('29');
  await page.getByLabel('New price').fill('49');
  await page.getByLabel('Cost to serve each').fill('4');
  // (49 - 29) / (49 - 4)
  await expect(page.getByText('44%', { exact: false }).first()).toBeVisible();
  const rows = page.getByRole('button', { name: /^Edit / });
  const before = await rows.count();
  await page
    .getByRole('button', { name: /^Copy / })
    .first()
    .click();
  await page.getByRole('button', { name: 'Save scenario' }).click();
  await expect(rows).toHaveCount(before + 1);
});

test('text in advisor output is shown, never run', async ({ page }) => {
  const svc = openEngine();
  try {
    const s = svc.create({
      question: 'Is <img src=x onerror="window.pwned=1"> a safe question to ask?',
      executor: 'claude-code',
    });
    await page.goto(`/s/${s.id}`);
    await expect(page.getByText('<img src=x', { exact: false }).first()).toBeVisible();
    expect(await page.evaluate(() => 'pwned' in window)).toBe(false);
  } finally {
    svc.close();
  }
});

test('the transcript keeps up with a replay on a small laptop', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/s/example-build-or-buy?replay=1');
  await page.getByRole('button', { name: 'Pause' }).click();
  const slider = page.getByRole('slider', { name: 'Position in the recording' });
  await slider.press('Home');
  await slider.blur();
  const last = Number(await slider.getAttribute('max'));
  for (let i = 0; i < last; i++) {
    await page.keyboard.press('ArrowRight');
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r(null))));
  }
  await expect(page.getByRole('button', { name: 'New entries below' })).toHaveCount(0);
  const log = page.getByRole('region', { name: 'Transcript' });
  expect(await log.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight)).toBeLessThan(
    60,
  );
  // Scrolling up is the reader's choice, so new entries must not pull them back down.
  await log.evaluate((el) => (el.scrollTop = 0));
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowRight');
  expect(await log.evaluate((el) => el.scrollTop)).toBe(0);
});
