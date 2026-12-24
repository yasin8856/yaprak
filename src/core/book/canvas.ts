import type { PageSize } from './types';

/** ~12 MP keeps one page under 50 MB and below the canvas limits of mobile browsers. */
export const MAX_CANVAS_PIXELS = 12_000_000;

/** Scale from PDF points to device pixels, capped so a zoomed page cannot exhaust memory. */
export function renderScale(page: PageSize, cssWidth: number, devicePixelRatio: number): number {
  const wanted = (cssWidth / page.width) * devicePixelRatio;
  const cap = Math.sqrt(MAX_CANVAS_PIXELS / (page.width * page.height));
  return Math.min(wanted, cap);
}

/** Safari only frees canvas memory once the backing store is resized to zero. */
export function releaseCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 0;
  canvas.height = 0;
}
