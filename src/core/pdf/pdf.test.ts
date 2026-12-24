import { describe, expect, it, vi } from 'vitest';
import { MAX_CANVAS_PIXELS, renderScale } from '../book/canvas';
import { detectFormat, MAX_FILE_BYTES, BookError, toBookError } from '../book/errors';
import { RenderQueue } from '../book/renderQueue';
import { toTextRun } from './textRuns';

const live = () => new AbortController().signal;

describe('detectFormat', () => {
  it('recognises PDF, even after leading junk, and EPUB', async () => {
    await expect(detectFormat(new Blob(['\n\n%PDF-1.7 ...']))).resolves.toBe('pdf');
    await expect(detectFormat(new Blob(['PK\u0003\u0004...']))).resolves.toBe('epub');
  });

  it.each([
    ['not-book', new Blob(['hello'])],
    ['empty', new Blob([])],
    ['too-large', { size: MAX_FILE_BYTES + 1 } as Blob],
  ])('rejects with %s', async (code, file) => {
    await expect(detectFormat(file)).rejects.toMatchObject({ code });
  });
});

describe('toBookError', () => {
  it.each([
    [{ name: 'PasswordException', code: 1 }, 'password-required'],
    [{ name: 'PasswordException', code: 2 }, 'password-wrong'],
    [{ name: 'InvalidPDFException' }, 'corrupt'],
    [new Error('boom'), 'unknown'],
    [undefined, 'unknown'],
  ])('maps %o to %s', (error, code) => {
    expect(toBookError(error).code).toBe(code);
  });

  it('passes domain errors through', () => {
    const error = new BookError('empty');
    expect(toBookError(error)).toBe(error);
  });
});

describe('renderScale', () => {
  const a4 = { width: 595, height: 842 };

  it('multiplies by the device pixel ratio', () => {
    expect(renderScale(a4, 595, 2)).toBe(2);
  });

  it('caps the canvas area at extreme zoom', () => {
    const scale = renderScale(a4, 5950, 3);
    expect(a4.width * a4.height * scale ** 2).toBeCloseTo(MAX_CANVAS_PIXELS, 0);
  });
});

describe('RenderQueue', () => {
  it('runs jobs by priority, one at a time', async () => {
    const queue = new RenderQueue();
    const order: string[] = [];
    const job = (name: string) => async () => void order.push(name);
    queue.setPaused(true);
    const all = [
      queue.add(2, live(), job('thumb')),
      queue.add(0, live(), job('visible')),
      queue.add(1, live(), job('next')),
    ];
    expect(order).toEqual([]);
    queue.setPaused(false);
    await Promise.all(all);
    expect(order).toEqual(['visible', 'next', 'thumb']);
  });

  it('never starts aborted jobs and keeps going after failures', async () => {
    const queue = new RenderQueue();
    queue.setPaused(true);
    const controller = new AbortController();
    const skipped = vi.fn(async () => undefined);
    const aborted = queue.add(0, controller.signal, skipped);
    const failed = queue.add(1, live(), () => Promise.reject(new Error('bad page')));
    const ok = queue.add(2, live(), async () => 'ok');
    controller.abort();
    queue.setPaused(false);
    await expect(aborted).rejects.toMatchObject({ name: 'AbortError' });
    await expect(failed).rejects.toThrow('bad page');
    await expect(ok).resolves.toBe('ok');
    expect(skipped).not.toHaveBeenCalled();
  });
});

describe('toTextRun', () => {
  const viewport = [1, 0, 0, -1, 0, 800];

  it('flips the y axis into display space', () => {
    const run = toTextRun({ str: 'abc', transform: [10, 0, 0, 10, 50, 700], width: 18 }, viewport);
    expect(run).toEqual({ text: 'abc', x: 50, y: 100, width: 18, height: 10 });
  });

  it('drops rotated text such as watermarks', () => {
    expect(
      toTextRun({ str: 'DRAFT', transform: [7, 7, -7, 7, 50, 50], width: 90 }, viewport),
    ).toBeNull();
  });
});
