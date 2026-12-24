import { beforeEach, describe, expect, it } from 'vitest';
import { buildPageText, textRange } from '../../core/text/lines';
import { listAnnotations } from '../library/db';
import { useViewer, type OpenBook } from '../viewer/store';
import { changePage, redoAnnotation, undoAnnotation } from './annotations';
import { isHit, simplify, toPath } from './geometry';
import type { Annotation } from './types';

const pen = (id: string): Annotation => ({
  id,
  kind: 'pen',
  color: 'ink',
  width: 2,
  points: [0, 0, 100, 0],
});

describe('geometry', () => {
  it('drops redundant points but keeps corners', () => {
    expect(simplify([0, 0, 5, 0.1, 10, 0, 10, 10])).toEqual([0, 0, 10, 0, 10, 10]);
    expect(simplify([3, 4])).toEqual([3, 4]);
  });

  it('draws a single tap as a dot', () => {
    expect(toPath([3, 4])).toBe('M3 4l0 0');
  });

  it('erases strokes by distance and highlights by area', () => {
    expect(isHit(pen('a'), 50, 4, 4)).toBe(true);
    expect(isHit(pen('a'), 50, 9, 4)).toBe(false);
    const mark: Annotation = {
      id: 'b',
      kind: 'highlight',
      color: 'yellow',
      rects: [{ x: 10, y: 10, width: 50, height: 10 }],
    };
    expect(isHit(mark, 30, 15, 0)).toBe(true);
    expect(isHit(mark, 30, 40, 4)).toBe(false);
  });
});

describe('textRange', () => {
  const page = buildPageText(
    ['first line', 'second', 'third line'].map((text, i) => ({
      text,
      x: 50,
      y: 100 + i * 12,
      width: text.length * 6,
      height: 10,
    })),
  );

  it('covers the dragged words of one line, in either direction', () => {
    const [rect] = textRange(page, { x: 53, y: 97 }, { x: 78, y: 97 }) ?? [];
    expect(rect).toMatchObject({ x: 50, width: 30 });
    expect(textRange(page, { x: 78, y: 97 }, { x: 53, y: 97 })).toEqual([rect]);
  });

  it('covers whole lines in between', () => {
    const rects = textRange(page, { x: 90, y: 97 }, { x: 65, y: 121 });
    expect(rects?.map((r) => Math.round(r.width))).toEqual([24, 36, 18]);
  });

  it('reports drags that start away from text', () => {
    expect(textRange(page, { x: 60, y: 400 }, { x: 60, y: 97 })).toBeNull();
    expect(textRange({ lines: [], charWidth: 1 }, { x: 0, y: 0 }, { x: 1, y: 1 })).toBeNull();
  });
});

describe('history', () => {
  const state = useViewer.getState;
  const ids = (page: number) => state().annotations[page]?.map((a) => a.id);

  beforeEach(() => {
    const book = { id: 'h', pageCount: 5 } as OpenBook;
    state().setStatus({ kind: 'open', book });
  });

  it('undoes and redoes across pages and follows the change', () => {
    changePage(0, [pen('a')]);
    changePage(3, [pen('b')]);
    state().goTo(1);
    undoAnnotation();
    expect(ids(3)).toEqual([]);
    expect(state().page).toBe(3);
    undoAnnotation();
    expect(ids(0)).toEqual([]);
    redoAnnotation();
    expect(ids(0)).toEqual(['a']);
    changePage(0, []);
    expect(state().redo).toEqual([]);
  });

  it('persists the latest state of a page and removes empty pages', async () => {
    changePage(2, [pen('x')]);
    await expect.poll(() => listAnnotations('h')).toHaveLength(1);
    undoAnnotation();
    await expect.poll(() => listAnnotations('h')).toHaveLength(0);
  });
});
