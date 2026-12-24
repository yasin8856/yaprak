import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FlipController } from './FlipController';
import type { FlipPage, FlipRender, FlipState, PageFlipInstance } from './pageFlipTypes';

function fakePage(): FlipPage {
  const element = document.createElement('div');
  let copy: FlipPage | null = null;
  return {
    getElement: () => element,
    setDensity: vi.fn(),
    newTemporaryCopy: () => (copy ??= fakePage()),
    getTemporaryCopy: () => copy,
    hideTemporaryCopy: () => (copy = null),
  };
}

function setup(mode: 'single' | 'double', pageCount = 9) {
  const pages = Array.from({ length: pageCount }, fakePage);
  let current = 0;
  let state: FlipState = 'read';
  const draw = vi.fn();
  const render: FlipRender = {
    leftPage: null,
    rightPage: pages[0],
    flippingPage: null,
    bottomPage: null,
    boundsRect: {},
    animation: null,
    timer: 0,
    getRect: () => ({ left: 0, top: 0, width: 2, height: 1, pageWidth: 1 }),
    convertToPage: (p) => p,
    convertToGlobal: (p) => p,
    render: draw,
    clear: vi.fn(),
    update: vi.fn(),
    finishAnimation: vi.fn(),
  };
  const settings = { width: 1, height: 1, showPageCorners: true };
  const animate = () => void (state = 'flipping');
  const mechanics = { checkDirection: () => true, start: () => true, fold: vi.fn() };
  const flip = {
    getFlipController: () => mechanics,
    startUserTouch: vi.fn(),
    getSettings: () => settings,
    getRender: () => render,
    getState: () => state,
    getCurrentPageIndex: () => current,
    getPageCollection: () => ({ getPages: () => pages }),
    getUI: () => ({ destroy: vi.fn() }),
    update: vi.fn(),
    turnToPage: vi.fn((page: number) => {
      current = page;
      controller.handleFlip(page);
    }),
    flipNext: vi.fn(animate),
    flipPrev: vi.fn(animate),
  } as unknown as PageFlipInstance;
  const onUserFlip = vi.fn();
  const root = document.createElement('div');
  const controller = new FlipController(flip, root, mode, onUserFlip);
  return { controller, flip, render, draw, pages, onUserFlip, root, settings };
}

describe('FlipController', () => {
  let s: ReturnType<typeof setup>;
  beforeEach(() => {
    s = setup('double');
  });

  it('animates to the neighbouring spread but jumps to distant ones', () => {
    s.controller.show(1, true);
    expect(s.flip.flipNext).toHaveBeenCalledOnce();
    s = setup('double');
    s.controller.show(6, true);
    expect(s.flip.flipNext).not.toHaveBeenCalled();
    expect(s.flip.turnToPage).toHaveBeenCalledWith(6);
  });

  it('does not animate when reduced motion is requested', () => {
    s.controller.show(1, false);
    expect(s.flip.flipNext).not.toHaveBeenCalled();
    expect(s.flip.turnToPage).toHaveBeenCalledWith(1);
  });

  it('reports flips by the reader, not its own', () => {
    s.controller.show(1, true);
    s.controller.handleFlip(1);
    expect(s.onUserFlip).not.toHaveBeenCalled();
    s.controller.handleFlip(3);
    expect(s.onUserFlip).toHaveBeenCalledExactlyOnceWith(3);
  });

  it('stops drawing while nothing changes and after being destroyed', () => {
    s.render.render(1);
    s.render.render(2);
    expect(s.draw).toHaveBeenCalledTimes(1);
    expect(s.render.timer).toBe(2);
    s.render.rightPage = s.pages[1];
    s.render.render(3);
    expect(s.draw).toHaveBeenCalledTimes(2);
    s.controller.destroy();
    s.render.rightPage = s.pages[2];
    s.render.render(4);
    expect(s.draw).toHaveBeenCalledTimes(2);
  });

  it('hides only pages that left the scene', () => {
    s.render.clear();
    expect(s.pages[0].getElement().style.display).toBe('');
    expect(s.pages[5].getElement().style.display).toBe('none');
    s.pages[5].getElement().style.display = 'block';
    s.render.clear();
    expect(s.pages[5].getElement().style.display).toBe('block'); // Not visited again.
  });

  it('resizes in place: two leaves wide in double mode, one in single mode', () => {
    s.controller.resize({ width: 300, height: 400 });
    expect(s.root.style.width).toBe('600px');
    expect(s.settings).toMatchObject({ width: 300, height: 400 });
    const single = setup('single');
    single.controller.resize({ width: 300, height: 400 });
    expect(single.root.style.width).toBe('300px');
    expect(single.pages[0].setDensity).toHaveBeenCalledWith('soft');
  });
});
