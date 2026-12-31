/// <reference lib="dom" />
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { expectNoSidewaysScroll, PAGES, watchErrors } from './helpers.ts';

for (const colorScheme of ['light', 'dark'] as const)
  test.describe(colorScheme, () => {
    test.use({ colorScheme, contextOptions: { reducedMotion: 'reduce' } });
    for (const path of PAGES)
      test(`${path} has no WCAG A or AA violations`, async ({ page }) => {
        const errors = watchErrors(page);
        await page.goto(path);
        await expect(page.getByRole('heading').first()).toBeVisible();
        await page.waitForLoadState('networkidle');
        const { violations } = await new AxeBuilder({ page })
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze();
        expect(
          violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`),
        ).toEqual([]);
        expect(errors).toEqual([]);
      });
  });

for (const [width, height] of [
  [1440, 900],
  [1280, 800],
  [768, 1024],
  [390, 844],
] as const)
  test(`every page fits ${width}x${height}`, async ({ page }) => {
    test.setTimeout(90_000);
    await page.setViewportSize({ width, height });
    for (const path of PAGES) {
      await page.goto(path);
      await expect(page.getByRole('heading').first()).toBeVisible();
      await page.waitForLoadState('networkidle');
      await expectNoSidewaysScroll(page);
    }
  });

test('phone navigation reaches the library', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const menu = page.getByRole('button', { name: 'Menu', exact: true });
  await menu.click();
  await expect(menu).toHaveAttribute('aria-expanded', 'true');
  await page
    .getByRole('navigation', { name: 'Main' })
    .getByRole('link', { name: 'Advisors' })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: 'Advisors' })).toBeVisible();
  await expect(menu).toHaveAttribute('aria-expanded', 'false');
});

test('phones get the council as a list', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/s/example-pricing');
  await expect(page.getByRole('list', { name: 'Council' })).toBeVisible();
});

test('keyboard users can skip to content, open an advisor and get focus back', async ({ page }) => {
  await page.goto('/s/example-pricing');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.locator(':focus')).toHaveText(/skip/i);

  const seat = page.getByRole('button', { name: /^The Contrarian/ });
  await seat.focus();
  await page.keyboard.press('Enter');
  const sheet = page.getByRole('dialog', { name: 'The Contrarian' });
  await expect(sheet).toBeVisible();
  for (let i = 0; i < 12; i++) await page.keyboard.press('Tab');
  expect(
    await page.evaluate(
      () =>
        document.activeElement === document.body ||
        Boolean(document.activeElement?.closest('dialog,[role=dialog]')),
    ),
  ).toBe(true);
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  await expect(seat).toBeFocused();
});

test('shortcuts work, and stay quiet while typing', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.keyboard.press('?');
  await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('n');
  await expect(page).toHaveURL(/\/new$/);
  await page.getByLabel('The decision').pressSequentially('next quarter');
  await expect(page).toHaveURL(/\/new$/);
  await expect(page.getByLabel('The decision')).toHaveValue('next quarter');
});

test('the boardroom reads the same as text', async ({ page }) => {
  await page.goto('/s/example-pricing');
  await page.getByRole('button', { name: 'Show as text' }).click();
  await expect(page.getByRole('list', { name: 'Council' }).getByRole('button')).toHaveCount(5);
});

test('reduced motion stops the animations', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/s/example-pricing?replay=1');
  await expect(page.getByRole('region', { name: 'Replay' })).toBeVisible();
  const moving = await page.evaluate(
    () =>
      document.getAnimations().filter((a) => Number(a.effect?.getComputedTiming().duration) > 50)
        .length,
  );
  expect(moving).toBe(0);
});
