import type { PageSize } from '../../core/book/types';
import type { ViewMode } from '../../shared/settings';

export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 4;
const ZOOM_STEP = 1.25;
/** Below this width two pages would be too small to read. */
export const DOUBLE_MIN_WIDTH = 720;

export const clampPage = (page: number, count: number) =>
  Math.min(Math.max(0, page), Math.max(0, count - 1));

/** In double view page 0 is a cover on its own, then [1,2], [3,4]... like a printed book. */
export const spreadOf = (page: number, mode: ViewMode) =>
  mode === 'single' ? page : (page + 1) >> 1;

export const firstPageOfSpread = (spread: number, mode: ViewMode) =>
  mode === 'single' || spread === 0 ? spread : spread * 2 - 1;

export function visiblePages(page: number, count: number, mode: ViewMode): number[] {
  const spread = spreadOf(page, mode);
  const first = firstPageOfSpread(spread, mode);
  const pages = mode === 'single' || spread === 0 ? [first] : [first, first + 1];
  return pages.filter((p) => p < count);
}

export function stepPage(page: number, count: number, mode: ViewMode, direction: 1 | -1): number {
  const target = spreadOf(page, mode) + direction;
  if (target < 0 || firstPageOfSpread(target, mode) >= count) return page;
  return firstPageOfSpread(target, mode);
}

/**
 * Render priority of a page relative to the open spread (0 = on screen), or null when it is
 * outside the window and must not hold a canvas. Reading goes forward, so we look further
 * ahead than back. Zoomed pages are large; the window then shrinks to the direct neighbours.
 */
export function renderPriority(
  page: number,
  current: number,
  mode: ViewMode,
  zoom: number,
): number | null {
  const distance = spreadOf(page, mode) - spreadOf(current, mode);
  const ahead = zoom > 1.5 ? 1 : 2;
  if (distance < -1 || distance > ahead) return null;
  return distance >= 0 ? distance : 1.5;
}

export const stepZoom = (zoom: number, direction: 1 | -1) => {
  const next = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom * ZOOM_STEP ** direction));
  return Math.abs(next - 1) < 0.02 ? 1 : next;
};

/** Size of one book page that fits the stage, before zoom. */
export function fitPage(stage: PageSize, page: PageSize, mode: ViewMode): PageSize {
  const padding = stage.width < DOUBLE_MIN_WIDTH ? 16 : 40;
  const columns = mode === 'double' ? 2 : 1;
  const scale = Math.min(
    (stage.width - padding) / (page.width * columns),
    (stage.height - padding) / page.height,
  );
  const safe = Math.max(scale, 0.05);
  return { width: Math.floor(page.width * safe), height: Math.floor(page.height * safe) };
}
