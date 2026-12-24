import type { PageSize } from '../../core/book/types';
import type { Point } from './pageFlipTypes';

interface Drag {
  /** Where the page was grabbed and where the cursor is now, in page coordinates: the spine
   *  is x = 0, the free edge of the unturned page is x = width, fully turned is -width. */
  from: Point;
  to: Point;
  page: PageSize;
  singlePage: boolean;
}

/**
 * Position of the page corner for a drag that may start anywhere on the page. Pulling the
 * grabbed point across the visible book turns the page completely, so the fold starts flat
 * and never jumps to the cursor.
 */
export function dragCorner({ from, to, page, singlePage }: Drag): Point {
  const { width, height } = page;
  // In single page view there is no opposite page to pull across, so less travel is needed.
  const room = singlePage && from.x > 0 ? from.x : from.x + width;
  const travel = Math.max(room, width * 0.6);
  const pulled = ((from.x - to.x) / travel) * 2 * width;
  const distance = Math.min(2 * width - 1, Math.max(4, pulled));

  // Held near a corner the page lifts diagonally, held in the middle it folds upright.
  const bottom = from.y >= height / 2;
  const nearCorner = Math.abs(from.y - height / 2) / (height / 2);
  const tilt = 0.02 + 0.22 * nearCorner;
  const lift = Math.min(distance, 2 * width - distance) * tilt;
  const inward = Math.max(0, bottom ? from.y - to.y : to.y - from.y) * nearCorner;
  const offset = Math.min(height * 0.9, 1 + lift + inward);
  return { x: width - distance, y: bottom ? height - offset : offset };
}
