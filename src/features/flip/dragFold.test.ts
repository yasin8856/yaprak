import { describe, expect, it } from 'vitest';
import { dragCorner } from './dragFold';

const page = { width: 400, height: 600 };
const drag = (fromX: number, toX: number, y = 300, singlePage = false) =>
  dragCorner({ from: { x: fromX, y }, to: { x: toX, y }, page, singlePage });

describe('dragCorner', () => {
  it('starts flat instead of jumping to the cursor', () => {
    expect(drag(200, 198).x).toBeGreaterThan(390);
  });

  it('turns completely when the grabbed point reaches the far edge', () => {
    for (const from of [50, 200, 390]) expect(drag(from, -400).x).toBeCloseTo(-399, 0);
  });

  it('folds upright in the middle and diagonally near a corner', () => {
    expect(600 - drag(200, 0, 300).y).toBeLessThan(10);
    expect(600 - drag(200, 0, 590).y).toBeGreaterThan(50);
    expect(drag(200, 0, 10).y).toBeGreaterThan(50);
  });

  it('needs only the visible page to pass halfway in single page view', () => {
    expect(drag(300, 100, 300, true).x).toBeLessThan(0);
  });

  it('ignores pulling the wrong way', () => {
    expect(drag(200, 390).x).toBe(396);
  });
});
