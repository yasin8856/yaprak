import type { PageSize } from '../../core/book/types';
import type { ViewMode } from '../../shared/settings';
import { spreadOf } from '../viewer/layout';
import { dragCorner } from './dragFold';
import { BACK, FORWARD, type FlipPage, type PageFlipInstance, type Point } from './pageFlipTypes';

/**
 * Adapter between our "current page" state and StPageFlip. It also works around five
 * library limitations (verified against the 2.0.7 source):
 *
 *  1. Single page mode clones the turning page with `cloneNode`, which drops canvas pixels.
 *  2. The render loop touches every page on every frame: O(pages) even when idle.
 *  3. The loop can never be stopped, so a destroyed book keeps working forever.
 *  4. The size is fixed at construction; zoom would need a remount and lose all canvases.
 *  5. A dragged page snaps its corner to the cursor instead of following the grabbed point.
 */
export class FlipController {
  private readonly flip: PageFlipInstance;
  private readonly root: HTMLElement;
  private readonly mode: ViewMode;
  private readonly onUserFlip: (page: number) => void;
  /** True while a flip we started ourselves is running: its events must not echo back. */
  private programmatic = false;
  private disposed = false;

  constructor(
    flip: PageFlipInstance,
    root: HTMLElement,
    mode: ViewMode,
    onUserFlip: (page: number) => void,
  ) {
    this.flip = flip;
    this.root = root;
    this.mode = mode;
    this.onUserFlip = onUserFlip;
    if (mode === 'single') {
      for (const page of this.pages()) page.setDensity('soft');
    }
    this.patchRenderLoop();
    this.patchDragging();
  }

  /** Called for every StPageFlip "flip" event with the first page of the new spread. */
  handleFlip(page: number): void {
    if (this.programmatic) this.programmatic = false;
    else this.onUserFlip(page);
  }

  /** Makes the book show `page`: animated for neighbours, instant for far jumps. */
  show(page: number, animate: boolean): void {
    const render = this.flip.getRender();
    if (this.flip.getState() === 'flipping') render.finishAnimation();

    const from = spreadOf(this.flip.getCurrentPageIndex(), this.mode);
    const to = spreadOf(page, this.mode);
    if (from === to) return;

    this.programmatic = true;
    if (animate && Math.abs(to - from) === 1) {
      if (to > from) this.flip.flipNext('bottom');
      else this.flip.flipPrev('bottom');
      if (this.flip.getState() === 'flipping') return;
    }
    this.flip.turnToPage(page);
    this.programmatic = false;
  }

  resize({ width, height }: PageSize): void {
    const settings = this.flip.getSettings();
    if (settings.width !== width || settings.height !== height || !this.root.style.height) {
      this.flip.getRender().finishAnimation();
      Object.assign(settings, {
        width,
        height,
        minWidth: width,
        maxWidth: width,
        minHeight: height,
        maxHeight: height,
      });
      const total = this.mode === 'double' ? width * 2 : width;
      Object.assign(this.root.style, {
        width: `${total}px`,
        minWidth: `${total}px`,
        maxWidth: 'none',
        height: `${height}px`,
        minHeight: `${height}px`,
      });
      this.flip.getRender().update();
    }
  }

  setCornersEnabled(enabled: boolean): void {
    this.flip.getSettings().showPageCorners = enabled;
  }

  destroy(): void {
    this.disposed = true;
    this.flip.getUI().destroy();
  }

  private pages(): FlipPage[] {
    return this.flip.getPageCollection().getPages();
  }

  /** Lets the reader take hold of a page anywhere; the grabbed point follows the cursor. */
  private patchDragging(): void {
    const { flip, mode } = this;
    const render = flip.getRender();
    const mechanics = flip.getFlipController();
    const touch = flip.startUserTouch.bind(flip);
    const fold = mechanics.fold.bind(mechanics);
    let grab: Point = { x: 0, y: 0 };
    let phase: 'grabbed' | 'dragging' | 'blocked' = 'grabbed';

    flip.startUserTouch = (position) => {
      grab = position;
      phase = 'grabbed';
      touch(position);
    };

    const begin = (position: Point) => {
      if (flip.getState() === 'flipping') render.finishAnimation();
      const { left, width, pageWidth } = render.getRect();
      const spine = left + width / 2;
      // Two pages: the side you hold decides. One page: the way you pull decides.
      const back = mode === 'double' ? grab.x < spine : position.x > grab.x;
      if (!mechanics.checkDirection(back ? BACK : FORWARD)) return 'blocked';
      const edge = mode === 'double' ? spine - pageWidth / 2 : spine + 1;
      const x = back ? edge : spine + pageWidth - 1;
      return mechanics.start({ x, y: grab.y }) ? 'dragging' : 'blocked';
    };

    mechanics.fold = (position) => {
      if (phase === 'grabbed') phase = begin(position);
      if (phase === 'blocked') return;
      const { height, pageWidth } = render.getRect();
      const corner = dragCorner({
        from: render.convertToPage(grab),
        to: render.convertToPage(position),
        page: { width: pageWidth, height },
        singlePage: mode === 'single',
      });
      fold(render.convertToGlobal(corner));
    };
  }

  private patchRenderLoop(): void {
    const render = this.flip.getRender();
    const shown = new Set<FlipPage>(this.pages());
    const copied = new Set<FlipPage>();

    for (const page of this.pages()) {
      const copy = page.newTemporaryCopy.bind(page);
      page.newTemporaryCopy = () => {
        const isNew = page.getTemporaryCopy() === null;
        const clone = copy();
        if (isNew && clone !== page) {
          copyCanvases(page.getElement(), clone.getElement());
          copied.add(page);
        }
        return clone;
      };
    }

    // Same contract as HTMLRender.clear(), but only visits pages that were visible before.
    render.clear = () => {
      const keep = [render.leftPage, render.rightPage, render.flippingPage, render.bottomPage];
      for (const page of shown) {
        if (keep.includes(page)) continue;
        page.getElement().style.cssText = 'display: none';
        shown.delete(page);
      }
      for (const page of keep) if (page) shown.add(page);
      for (const page of copied) {
        if (page.getTemporaryCopy() === render.flippingPage) continue;
        page.hideTemporaryCopy();
        copied.delete(page);
      }
    };

    const draw = render.render.bind(render);
    let last: unknown[] = [];
    render.render = (timer) => {
      if (this.disposed) return;
      const scene = [
        render.leftPage,
        render.rightPage,
        render.flippingPage,
        render.bottomPage,
        render.boundsRect,
      ];
      const idle = render.animation === null && this.flip.getState() === 'read';
      if (idle && scene.every((part, i) => part === last[i])) {
        render.timer = timer; // Animations measure their start from this clock.
        return;
      }
      draw(timer);
      // Drawing may finish an animation; remember the scene as it was drawn, not after it.
      last = scene;
    };
  }
}

export function copyCanvases(from: HTMLElement, to: HTMLElement): void {
  const targets = to.querySelectorAll('canvas');
  from.querySelectorAll('canvas').forEach((source, i) => {
    if (source.width > 0) targets[i]?.getContext('2d')?.drawImage(source, 0, 0);
  });
}
