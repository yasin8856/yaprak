import { expect, test, type Page } from '@playwright/test';
import { openPdf, pageBox } from './helpers';

const leaf = (page: Page) => page.locator('.leaf[data-page="2"]');

async function drag(page: Page, from: [number, number], to: [number, number]) {
  const box = (await leaf(page).boundingBox())!;
  const at = ([x, y]: [number, number]) => [box.x + box.width * x, box.y + box.height * y] as const;
  await page.mouse.move(...at(from));
  await page.mouse.down();
  await page.mouse.move(...at(to), { steps: 8 });
  await page.mouse.up();
}

test('drawings and highlights stay in Yaprak and leave the PDF untouched', async ({ page }) => {
  await openPdf(page);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.leaf[data-page="1"]')).toBeHidden({ timeout: 3000 });

  await page.getByRole('button', { name: 'Çiz ve vurgula' }).click();
  await page.getByRole('button', { name: 'Kırmızı' }).click();
  await drag(page, [0.55, 0.3], [0.85, 0.45]);
  await expect(leaf(page).locator('path.ann-pen')).toHaveCount(1);
  await expect(pageBox(page)).toHaveValue('2–3'); // Drawing must not turn the page.

  await page.keyboard.press('h');
  await drag(page, [0.09, 0.078], [0.2, 0.11]); // From the first into the third line.
  await expect(leaf(page).locator('.ann-highlight rect')).toHaveCount(3);
  await page.keyboard.press('x');
  await drag(page, [0.09, 0.078], [0.2, 0.078]);
  await expect(leaf(page).locator('.ann-strike path')).toHaveCount(1);

  await page.keyboard.press('Control+z');
  await expect(leaf(page).locator('.ann-strike')).toHaveCount(0);
  await page.keyboard.press('Control+y');
  await expect(leaf(page).locator('.ann-strike')).toHaveCount(1);

  await page.reload();
  await page.getByRole('button', { name: /ornek-kod\.pdf \d/ }).click();
  await expect(leaf(page).locator('path.ann-pen')).toHaveCount(1);
  await expect(leaf(page).locator('.ann-highlight rect')).toHaveCount(3);

  // The stored file still hashes to its id, which is the SHA-256 of the original.
  const [hash, id] = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const open = indexedDB.open('yaprak');
      open.onsuccess = () => resolve(open.result);
    });
    const files = db.transaction('files').objectStore('files');
    const get = <T>(request: IDBRequest<T>) =>
      new Promise<T>((resolve) => (request.onsuccess = () => resolve(request.result)));
    const [key] = await get(files.getAllKeys());
    const blob: Blob = await get(files.get(key));
    const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
    const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0'));
    return [hex.join(''), String(key)];
  });
  expect(hash).toBe(id);

  await page.keyboard.press('e');
  await drag(page, [0.6, 0.3], [0.7, 0.45]);
  await expect(leaf(page).locator('path.ann-pen')).toHaveCount(0);
  await expect(leaf(page).locator('.ann-highlight')).toHaveCount(1);
});
