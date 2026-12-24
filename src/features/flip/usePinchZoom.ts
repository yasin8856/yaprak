import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { MAX_ZOOM, MIN_ZOOM } from '../viewer/layout';
import { useViewer } from '../viewer/store';

interface Pinch {
  distance: number;
  zoom: number;
  /** The point of the book between the fingers, as fractions of its size. */
  anchor: { x: number; y: number };
  middle: { x: number; y: number };
}

const measure = ([a, b]: TouchList | Touch[]) => ({
  distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
  middle: { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 },
});

/**
 * Two-finger zoom. While the fingers move, the book is only scaled by CSS; pages are
 * re-rendered sharply once they are lifted. `layout` changes whenever the book was resized.
 */
export function usePinchZoom(stage: RefObject<HTMLElement | null>, layout: unknown): void {
  const settle = useRef<Pick<Pinch, 'anchor' | 'middle'> | null>(null);

  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    let pinch: Pinch | null = null;
    const book = () => element.querySelector<HTMLElement>('.book-shell');
    const limit = (zoom: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));

    const onStart = (event: TouchEvent) => {
      const box = book()?.getBoundingClientRect();
      if (event.touches.length !== 2 || !box) return;
      event.preventDefault();
      event.stopPropagation();
      const { distance, middle } = measure(event.touches);
      const anchor = { x: (middle.x - box.left) / box.width, y: (middle.y - box.top) / box.height };
      pinch = { distance, middle, anchor, zoom: useViewer.getState().zoom };
    };
    const onMove = (event: TouchEvent) => {
      const target = book();
      if (!pinch || !target) return;
      event.preventDefault();
      event.stopPropagation();
      if (event.touches.length !== 2) return;
      const now = measure(event.touches);
      const scale = limit((pinch.zoom * now.distance) / pinch.distance) / pinch.zoom;
      const [dx, dy] = [now.middle.x - pinch.middle.x, now.middle.y - pinch.middle.y];
      target.style.transformOrigin = `${pinch.anchor.x * 100}% ${pinch.anchor.y * 100}%`;
      target.style.transform = `translate(${dx}px, ${dy}px) scale(${scale})`;
      settle.current = { anchor: pinch.anchor, middle: now.middle };
      target.dataset.zoom = String(pinch.zoom * scale);
    };
    const onEnd = (event: TouchEvent) => {
      if (!pinch) return;
      event.stopPropagation();
      if (event.touches.length > 0) return; // The other finger is still down.
      pinch = null;
      const target = book();
      const zoom = Number(target?.dataset.zoom ?? 0);
      target?.style.removeProperty('transform');
      if (!zoom) return;
      delete target?.dataset.zoom;
      // Close to the fitted size the reader almost certainly means "back to normal".
      useViewer.getState().setZoom(Math.abs(zoom - 1) < 0.08 ? 1 : zoom);
    };

    // Capture phase: StPageFlip must not mistake a pinch for a page turn.
    const active = { capture: true, passive: false };
    element.addEventListener('touchstart', onStart, active);
    element.addEventListener('touchmove', onMove, active);
    element.addEventListener('touchend', onEnd, true);
    element.addEventListener('touchcancel', onEnd, true);
    return () => {
      element.removeEventListener('touchstart', onStart, true);
      element.removeEventListener('touchmove', onMove, true);
      element.removeEventListener('touchend', onEnd, true);
      element.removeEventListener('touchcancel', onEnd, true);
    };
  }, [stage]);

  /** Keeps the pinched spot under the fingers after the book got its new size. */
  useLayoutEffect(() => {
    const target = settle.current;
    settle.current = null;
    if (!target) return;
    const frame = requestAnimationFrame(() => {
      const element = stage.current;
      const box = element?.querySelector('.book-shell')?.getBoundingClientRect();
      if (!element || !box) return;
      element.scrollBy(
        box.left + target.anchor.x * box.width - target.middle.x,
        box.top + target.anchor.y * box.height - target.middle.y,
      );
    });
    return () => cancelAnimationFrame(frame);
  }, [stage, layout]);
}
