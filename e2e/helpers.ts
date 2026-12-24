import { expect, type Page } from '@playwright/test';

export const SAMPLE = 'e2e/fixtures/ornek-kod.pdf';
export const LARGE = 'e2e/fixtures/buyuk.pdf';

export async function openPdf(page: Page, path = SAMPLE) {
  await page.goto('/');
  await page.locator('input[type=file]').setInputFiles(path);
  await expect(page.getByRole('region', { name: 'Kitap' })).toBeVisible();
}

export const pageBox = (page: Page) => page.getByLabel('Sayfaya git');

/** Number of distinct colours on a page's canvas; a blank page has exactly one. */
export const inkOf = (page: Page, selector: string) =>
  page.evaluate((css) => {
    const canvas = document.querySelector<HTMLCanvasElement>(`${css} .sheet-canvas canvas`);
    const pixels = canvas?.getContext('2d')?.getImageData(0, 0, canvas.width, canvas.height).data;
    if (!pixels) return 0;
    const seen = new Set<number>();
    for (let i = 0; i < pixels.length; i += 4) {
      seen.add((pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2]);
    }
    return seen.size;
  }, selector);

export const liveCanvases = (page: Page) => page.locator('.leaf canvas').count();
