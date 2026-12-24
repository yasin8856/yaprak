import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';
import { inkOf, pageBox, SAMPLE } from './helpers';

test('the single file works when opened from disk', async ({ page }) => {
  const problems: string[] = [];
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  page.on('pageerror', (error) => problems.push(error.message));
  await page.goto(pathToFileURL('dist-single/index.html').href);
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'day');
  await expect(page.getByRole('button', { name: 'Kitap seç' })).toBeVisible();
  await page.locator('input[type=file]').setInputFiles(SAMPLE);
  await expect.poll(() => inkOf(page, '.leaf[data-page="1"]')).toBeGreaterThan(1);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('/');
  await page.getByPlaceholder('Kitapta ara').fill('renderqueue');
  await expect(page.locator('.hit-list button').first()).toBeVisible(); // The worker runs.
  await page.waitForTimeout(400); // Progress is saved shortly after the last turn.
  await page.reload();
  await page.getByRole('button', { name: /ornek-kod\.pdf \d/ }).click();
  await expect(pageBox(page)).toHaveValue('2–3');
  expect(problems).toEqual([]);
});
