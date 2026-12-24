import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { inkOf, LARGE, liveCanvases, openPdf, pageBox, SAMPLE } from './helpers';

test('opens a dropped PDF and turns pages by keyboard, button, click and drag', async ({
  page,
}) => {
  await page.goto('/');
  const base64 = readFileSync(SAMPLE, 'base64');
  const data = await page.evaluateHandle((content) => {
    const transfer = new DataTransfer();
    const bytes = Uint8Array.from(atob(content), (c) => c.charCodeAt(0));
    transfer.items.add(new File([bytes], 'kitap.pdf', { type: 'application/pdf' }));
    return transfer;
  }, base64);
  await page.dispatchEvent('.library', 'drop', { dataTransfer: data });
  await expect(page.getByRole('heading', { name: 'kitap' })).toBeVisible();

  const box = pageBox(page);
  await expect(box).toHaveValue('1');
  await expect.poll(() => inkOf(page, '.leaf[data-page="1"]')).toBeGreaterThan(1);

  await page.keyboard.press('ArrowRight');
  await expect(box).toHaveValue('2–3');
  await expect(page.locator('.leaf[data-page="2"]')).toBeVisible();

  await page.getByRole('button', { name: 'Sonraki sayfa' }).click();
  await expect(box).toHaveValue('4–5');
  await expect(page.locator('.leaf[data-page="2"]')).toBeHidden({ timeout: 3000 });

  const leaf = (await page.locator('.leaf[data-page="5"]').boundingBox())!;
  await page.mouse.click(leaf.x + leaf.width * 0.7, leaf.y + leaf.height / 2);
  await expect(box).toHaveValue('6–7');

  await expect(page.locator('.leaf[data-page="4"]')).toBeHidden({ timeout: 3000 });
  await page.mouse.move(leaf.x - leaf.width + 12, leaf.y + leaf.height - 12);
  await page.mouse.down();
  await page.mouse.move(leaf.x + leaf.width * 0.8, leaf.y + leaf.height - 60, { steps: 12 });
  await page.mouse.up();
  await expect(box).toHaveValue('4–5');
});

test('a page can be dragged from its middle and dropped back', async ({ page }) => {
  await openPdf(page);
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.leaf[data-page="1"]')).toBeHidden({ timeout: 3000 });
  const right = (await page.locator('.leaf[data-page="3"]').boundingBox())!;
  const y = right.y + right.height / 2;
  const at = (fraction: number) => right.x + right.width * fraction;

  await page.mouse.move(at(0.5), y);
  await page.mouse.down();
  await page.mouse.move(at(0.4), y, { steps: 4 });
  const turning = page.locator('.leaf[data-page="4"]');
  await expect(turning).toBeVisible();
  // The fold starts at the free edge; it must not jump to the cursor.
  expect((await turning.boundingBox())!.x).toBeGreaterThan(at(0.6));
  await page.mouse.up();
  await expect(turning).toBeHidden({ timeout: 3000 });
  await expect(pageBox(page)).toHaveValue('2–3');

  await page.mouse.move(at(0.5), y);
  await page.mouse.down();
  await page.mouse.move(at(-0.6), y, { steps: 10 });
  await page.mouse.up();
  await expect(pageBox(page)).toHaveValue('4–5');
});

test('single page: pull either way from anywhere, both ends stay usable', async ({ page }) => {
  await openPdf(page);
  await page.keyboard.press('d');
  const leaf = (await page.locator('.leaf[data-page="1"]').boundingBox())!;
  const y = leaf.y + leaf.height / 2;
  const pull = async (from: number, to: number) => {
    await page.mouse.move(leaf.x + leaf.width * from, y);
    await page.mouse.down();
    await page.mouse.move(leaf.x + leaf.width * to, y, { steps: 6 });
    await page.mouse.up();
  };
  await pull(0.2, 0.8); // There is nothing before the first page.
  await expect(pageBox(page)).toHaveValue('1');
  await pull(0.6, 0.1);
  await expect(pageBox(page)).toHaveValue('2');
  await expect.poll(() => inkOf(page, '.leaf[data-page="2"]')).toBeGreaterThan(1);
  await expect(page.locator('.leaf[data-page="1"]')).toBeHidden({ timeout: 3000 });
  await pull(0.4, 0.9);
  await expect(pageBox(page)).toHaveValue('1');
});

test('rapid key presses never lose or skip pages', async ({ page }) => {
  await openPdf(page);
  for (let i = 0; i < 5; i++) await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowLeft');
  await expect(pageBox(page)).toHaveValue('8–9');
  await expect(page.locator('.leaf[data-page="8"]')).toBeVisible();
  await expect(page.locator('.leaf[data-page="10"]')).toBeHidden({ timeout: 3000 });
  await expect(pageBox(page)).toHaveValue('8–9');
});

test('go to page, first/last page and out-of-range input', async ({ page }) => {
  await openPdf(page);
  const box = pageBox(page);
  await box.fill('6');
  await box.press('Enter');
  await expect(box).toHaveValue('6–7');
  await box.fill('999');
  await box.press('Enter');
  await expect(page.locator('.leaf[data-page="13"]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sonraki sayfa' })).toBeDisabled();
  await page.keyboard.press('Home');
  await expect(box).toHaveValue('1');
});

test('single page mode keeps the turning page painted', async ({ page }) => {
  await openPdf(page);
  await page.keyboard.press('d');
  await page.keyboard.press('ArrowRight');
  await expect(pageBox(page)).toHaveValue('2');
  await expect.poll(() => inkOf(page, '.leaf[data-page="2"]')).toBeGreaterThan(1);
  await page.waitForTimeout(1200);
  // StPageFlip clones the leaf; the clone's canvas would be blank without our fix.
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('.leaf[data-page="2"]')).toHaveCount(2);
  expect(await inkOf(page, '.leaf[data-page="2"] ~ .leaf[data-page="2"]')).toBeGreaterThan(1);
  await expect(page.locator('.leaf[data-page="2"]')).toHaveCount(1, { timeout: 3000 });
});

test('zoom re-renders sharply, pans by dragging and resets', async ({ page }) => {
  await openPdf(page);
  const canvas = page.locator('.leaf[data-page="1"] canvas');
  await expect(canvas).toHaveCount(1);
  const width = () => canvas.evaluate((c: HTMLCanvasElement) => c.width);
  const before = await width();
  for (let i = 0; i < 4; i++) await page.keyboard.press('+');
  await expect.poll(width).toBeGreaterThan(before * 2.3);

  const stage = page.getByRole('region', { name: 'Kitap' });
  const box = (await stage.boundingBox())!;
  await page.mouse.move(box.x + 500, box.y + 400);
  await page.mouse.down();
  await page.mouse.move(box.x + 300, box.y + 200, { steps: 4 });
  await page.mouse.up();
  expect(await stage.evaluate((el) => el.scrollTop)).toBeGreaterThan(100);
  await expect(pageBox(page)).toHaveValue('1');

  await page.keyboard.press('0');
  await expect.poll(width).toBe(before);
});

test('text can be selected on the page when selection mode is on', async ({ page }) => {
  await openPdf(page);
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('t');
  const word = page
    .locator('.leaf[data-page="2"] .textLayer')
    .getByText('interface', { exact: true });
  await word.dblclick();
  expect(await page.evaluate(() => getSelection()?.toString().trim())).toBe('interface');
  await expect(pageBox(page)).toHaveValue('2–3');
});

test('a 600 page document keeps memory bounded', async ({ page }) => {
  await openPdf(page, LARGE);
  await pageBox(page).fill('300');
  await pageBox(page).press('Enter');
  await expect.poll(() => inkOf(page, '.leaf[data-page="300"]')).toBeGreaterThan(1);
  for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowRight');
  await expect(pageBox(page)).toHaveValue('320–321');
  await expect.poll(() => liveCanvases(page)).toBe(8);
});

test('nothing but our own origin is ever contacted', async ({ page, baseURL }) => {
  const foreign: string[] = [];
  const problems: string[] = [];
  page.on('request', (request) => {
    const url = request.url();
    if (!url.startsWith(baseURL!) && !/^(blob|data):/.test(url)) foreign.push(url);
  });
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  page.on('pageerror', (error) => problems.push(error.message));
  await openPdf(page);
  await page.keyboard.press('ArrowRight');
  await page.getByRole('button', { name: 'Rafa dön' }).click();
  await expect(page.getByRole('heading', { name: 'Rafın' })).toBeVisible();
  expect(foreign).toEqual([]);
  expect(problems).toEqual([]);
});
