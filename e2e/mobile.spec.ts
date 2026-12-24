import { expect, test } from '@playwright/test';
import { openPdf, pageBox } from './helpers';

test('phone layout: single page, swipe to turn, no sideways overflow', async ({ page }) => {
  await openPdf(page);
  await expect(page.locator('.leaf[data-page="1"] canvas')).toHaveCount(1);
  await page.waitForTimeout(300);

  const leaf = (await page.locator('.leaf[data-page="1"]').boundingBox())!;
  const client = await page.context().newCDPSession(page);
  const y = leaf.y + leaf.height / 2;
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number) =>
    client.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x, y }],
    });
  await touch('touchStart', leaf.x + leaf.width * 0.8);
  for (const at of [0.65, 0.5, 0.35]) await touch('touchMove', leaf.x + leaf.width * at);
  await touch('touchEnd', 0);
  await expect(pageBox(page)).toHaveValue('2');

  const overflow = () =>
    page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
  expect(await overflow()).toBe(0);
  await page.getByRole('button', { name: 'Kenar çubuğu' }).click();
  await expect(page.getByRole('heading', { name: 'İçindekiler' })).toBeVisible();
  expect(await overflow()).toBe(0);

  await page.getByRole('button', { name: 'Kapat' }).click();
  await expect(page.getByRole('button', { name: 'Sonraki sayfa' })).toBeInViewport({ ratio: 1 });
});

test('pinching zooms the page without turning it', async ({ page }) => {
  await openPdf(page);
  await expect(page.locator('.leaf[data-page="1"] canvas')).toHaveCount(1);
  await page.waitForTimeout(300);
  const box = (await page.getByRole('region', { name: 'Kitap' }).boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  const client = await page.context().newCDPSession(page);
  const fingers = (type: 'touchStart' | 'touchMove' | 'touchEnd', spread = 0) =>
    client.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: spread
        ? [
            { x: x - spread, y, id: 0 },
            { x: x + spread, y, id: 1 },
          ]
        : [],
    });
  await fingers('touchStart', 40);
  for (const spread of [50, 60, 70, 80]) await fingers('touchMove', spread);
  await fingers('touchEnd');
  await expect(page.getByRole('button', { name: /Sayfayı sığdır \(%200\)/ })).toBeVisible();
  await expect(pageBox(page)).toHaveValue('1');
  // The spot between the fingers stays where it was: the stage scrolled to the middle.
  const stage = page.getByRole('region', { name: 'Kitap' });
  await expect.poll(() => stage.evaluate((el) => el.scrollLeft)).toBeGreaterThan(100);
});

test('an EPUB opened on a phone gets phone sized pages', async ({ page }) => {
  await openPdf(page, 'e2e/fixtures/roman.epub');
  const ratio = await page
    .locator('.leaf[data-page="1"] .sheet')
    .evaluate((el) => el.clientHeight / el.clientWidth);
  expect(ratio).toBeCloseTo(600 / 360, 1);
});
