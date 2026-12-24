import { describe, expect, it } from 'vitest';
import {
  clampPage,
  fitPage,
  MAX_ZOOM,
  MIN_ZOOM,
  renderPriority,
  spreadOf,
  stepPage,
  stepZoom,
  visiblePages,
} from './layout';

describe('spreads', () => {
  it('shows the cover alone and pairs the rest', () => {
    expect([0, 1, 2, 3, 4].map((p) => spreadOf(p, 'double'))).toEqual([0, 1, 1, 2, 2]);
    expect(visiblePages(0, 6, 'double')).toEqual([0]);
    expect(visiblePages(4, 6, 'double')).toEqual([3, 4]);
    expect(visiblePages(5, 6, 'double')).toEqual([5]);
  });

  it('steps by spread and stops at both ends', () => {
    expect(stepPage(0, 6, 'double', 1)).toBe(1);
    expect(stepPage(2, 6, 'double', 1)).toBe(3);
    expect(stepPage(3, 6, 'double', -1)).toBe(1);
    expect(stepPage(5, 6, 'double', 1)).toBe(5);
    expect(stepPage(0, 6, 'double', -1)).toBe(0);
    expect(stepPage(4, 6, 'single', 1)).toBe(5);
    expect(stepPage(0, 1, 'double', 1)).toBe(0);
  });

  it('clamps page numbers', () => {
    expect(clampPage(-3, 10)).toBe(0);
    expect(clampPage(99, 10)).toBe(9);
  });
});

describe('renderPriority', () => {
  it('keeps the number of live canvases constant for any document size', () => {
    const live = Array.from({ length: 600 }, (_, p) => renderPriority(p, 300, 'double', 1));
    expect(live.filter((p) => p !== null)).toHaveLength(8);
    expect(renderPriority(300, 300, 'double', 1)).toBe(0);
  });

  it('shrinks the window when zoomed in', () => {
    expect(renderPriority(12, 10, 'single', 1)).toBe(2);
    expect(renderPriority(12, 10, 'single', 3)).toBeNull();
  });
});

describe('zoom and fit', () => {
  it('stays inside the limits and lands exactly on 100%', () => {
    expect(stepZoom(MAX_ZOOM, 1)).toBe(MAX_ZOOM);
    expect(stepZoom(MIN_ZOOM, -1)).toBe(MIN_ZOOM);
    expect(stepZoom(stepZoom(1, 1), -1)).toBe(1);
  });

  it('fits by the tighter dimension', () => {
    const page = { width: 600, height: 800 };
    expect(fitPage({ width: 2000, height: 840 }, page, 'single')).toEqual(page);
    expect(fitPage({ width: 1240, height: 5000 }, page, 'double')).toEqual(page);
  });
});
