import { expect, test, type Page } from '@playwright/test';
import { inkOf, openPdf, pageBox } from './helpers';

const BOOK = 'e2e/fixtures/roman.epub';
const total = async (page: Page) =>
  Number((await page.locator('.page-total').textContent())?.replace(/\D/g, ''));

test('an EPUB reads like a PDF: turning, contents and search', async ({ page }) => {
  const foreign: string[] = [];
  page.on('request', (r) => r.url().includes('example.com') && foreign.push(r.url()));
  await openPdf(page, BOOK);
  await expect.poll(() => inkOf(page, '.leaf[data-page="1"]')).toBeGreaterThan(1); // Red cover.
  expect(await total(page)).toBeGreaterThan(15);

  await page.keyboard.press('ArrowRight');
  await expect(pageBox(page)).toHaveValue('2–3');
  await expect(page.locator('.leaf[data-page="2"] .textLayer')).toContainText('Sabah ışığı');
  await expect.poll(() => inkOf(page, '.leaf[data-page="2"]')).toBeGreaterThan(20);

  await page.getByRole('button', { name: 'Kenar çubuğu' }).click();
  await page.getByRole('button', { name: /Bölüm 3/ }).click();
  await expect(page.locator('.leaf .textLayer', { hasText: 'BÖLÜM 3: İSTASYON' })).toBeVisible();
  await page.getByRole('button', { name: /Liste ve tablo/ }).click();
  const list = page.locator('.leaf .textLayer', { hasText: 'ıhlamur' });
  await expect(list).toContainText('Liste ve tablo');
  await expect(list).toContainText('3. üçüncü');

  await page.keyboard.press('Control+f');
  await page.getByPlaceholder('Kitapta ara').fill('çınar yaprağı duruyordu');
  await expect(page.getByText(/^\d+ sonuç$/)).toBeVisible();
  await page.locator('.hit-list button').first().click();
  await expect(page.locator('.leaf .mark-active').first()).toBeVisible();

  expect(foreign).toEqual([]);
  expect(await page.evaluate(() => 'hacked' in window)).toBe(false);
});

test('drawings stay on the same EPUB page, even on another window size', async ({ page }) => {
  await openPdf(page, BOOK);
  const pages = await total(page);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.leaf[data-page="1"]')).toBeHidden({ timeout: 3000 });
  await expect(page.locator('.leaf[data-page="2"] canvas')).toHaveCount(1);
  await page.keyboard.press('h');
  const leaf = (await page.locator('.leaf[data-page="2"]').boundingBox())!;
  await page.mouse.move(leaf.x + leaf.width * 0.3, leaf.y + leaf.height * 0.4);
  await page.mouse.down();
  await page.mouse.move(leaf.x + leaf.width * 0.6, leaf.y + leaf.height * 0.4, { steps: 5 });
  await page.mouse.up();
  await expect(page.locator('.leaf[data-page="2"] .ann-highlight rect')).toHaveCount(1);

  await page.setViewportSize({ width: 412, height: 800 });
  await page.reload();
  await page.getByRole('button', { name: /roman\.epub \d/ }).click();
  await expect(page.locator('.leaf[data-page="2"] .ann-highlight rect')).toHaveCount(1);
  expect(await total(page)).toBe(pages);
});

test('explains copy protected books and foreign archives', async ({ page }) => {
  await page.goto('/');
  const input = page.locator('input[type=file]');
  await input.setInputFiles('e2e/fixtures/korumali.epub');
  await expect(page.getByRole('alert')).toContainText('kopya korumalı');
  const buffer = Buffer.from(`504b0506${'00'.repeat(18)}`, 'hex');
  const zip = Buffer.concat([Buffer.from('504b0304', 'hex'), buffer]);
  await input.setInputFiles({ name: 'a.epub', mimeType: 'application/zip', buffer: zip });
  await expect(page.getByRole('alert')).toContainText('PDF ya da EPUB değil');
});
