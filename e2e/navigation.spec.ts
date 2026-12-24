import { expect, test } from '@playwright/test';
import { openPdf, pageBox } from './helpers';

test('navigates by outline, search and thumbnails', async ({ page }) => {
  await openPdf(page);
  await page.getByRole('button', { name: 'Kenar çubuğu' }).click();
  await page.getByRole('button', { name: /core\/text\/lines\.ts/ }).click();
  await expect(pageBox(page)).toHaveValue('4–5');

  await page.keyboard.press('Control+f');
  await page.getByPlaceholder('Kitapta ara').fill('RENDERQUEUE');
  await expect(page.locator('.hit-list button').first()).toContainText('renderQueue', {
    ignoreCase: true,
  });
  await page.locator('.hit-list button').first().click();
  await expect(pageBox(page)).toHaveValue('2–3');
  await expect(page.locator('.leaf .mark-active')).toBeVisible();

  await page.getByRole('button', { name: 'Küçük resimler' }).click();
  await page.getByRole('button', { name: 'Sayfa 9', exact: true }).click();
  await expect(pageBox(page)).toHaveValue('8–9');
});
