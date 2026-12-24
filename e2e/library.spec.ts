import { expect, test } from '@playwright/test';
import { openPdf, pageBox } from './helpers';

test('resumes the last page and keeps bookmarks with notes', async ({ page }) => {
  await openPdf(page);
  await pageBox(page).fill('6');
  await pageBox(page).press('Enter');
  await page.keyboard.press('b');
  await page.getByRole('button', { name: 'Kenar çubuğu' }).click();
  await page.getByRole('button', { name: 'Yer imleri' }).click();
  await page.getByLabel('Sayfa 6 notu').fill('burayı tekrar oku');
  await page.getByRole('button', { name: 'Rafa dön' }).click();

  await page.reload();
  const book = page.getByRole('button', { name: /ornek-kod\.pdf 6 \/ 13/ });
  await book.click();
  await expect(pageBox(page)).toHaveValue('6–7');
  await page.getByRole('button', { name: 'Kenar çubuğu' }).click();
  await page.getByRole('button', { name: 'Yer imleri' }).click();
  await expect(page.getByLabel('Sayfa 6 notu')).toHaveValue('burayı tekrar oku');

  await page.getByRole('button', { name: 'Rafa dön' }).click();
  await page.getByRole('button', { name: /raftan kaldır/ }).click();
  await page.getByRole('button', { name: 'Kaldır', exact: true }).click();
  await expect(page.getByText('Açtığın kitaplar burada durur')).toBeVisible();
});

test('asks for the password of an encrypted PDF', async ({ page }) => {
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles('e2e/fixtures/sifreli.pdf');
  await expect(page.getByRole('heading', { name: 'sifreli.pdf şifreli' })).toBeVisible();
  await page.getByLabel('PDF şifresi').fill('yanlis');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toHaveText('Şifre yanlış. Tekrar dene.');
  await page.getByLabel('PDF şifresi').fill('yaprak');
  await page.keyboard.press('Enter');
  await expect(pageBox(page)).toHaveValue('1');
});

test('explains damaged, empty and non-PDF files', async ({ page }) => {
  await page.goto('/');
  const input = page.locator('input[type=file]');
  const alert = page.getByRole('alert');
  await input.setInputFiles('e2e/fixtures/bozuk.pdf');
  await expect(alert).toContainText('bozuk');
  await input.setInputFiles({
    name: 'a.pdf',
    mimeType: 'application/pdf',
    buffer: Buffer.from(''),
  });
  await expect(alert).toContainText('boş');
  await input.setInputFiles('package.json');
  await expect(alert).toContainText('PDF ya da EPUB değil');
});

test('switches theme and language and remembers both', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Tema').selectOption('night');
  await page.getByLabel('Dil').selectOption('en');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'night');
  await expect(page.getByRole('button', { name: 'Choose book' })).toBeVisible();
});
