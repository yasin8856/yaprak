import { useEffect, useMemo, useRef, useState } from 'react';
import HTMLFlipBook from 'react-pageflip';
import { useElementSize, useMediaQuery } from '../../shared/hooks';
import { useT } from '../../shared/i18n';
import { useSettings, type ViewMode } from '../../shared/settings';
import { fitPage, stepZoom } from '../viewer/layout';
import { useViewer, type OpenBook } from '../viewer/store';
import { BookPage } from './BookPage';
import { FlipController } from './FlipController';
import { PageWidthContext } from './pageWidth';
import type { FlipState, PageFlipInstance } from './pageFlipTypes';
import { playPageTurn } from './sound';
import { usePinchZoom } from './usePinchZoom';

const FLIP_MS = 900;

interface FlipHandle {
  pageFlip: () => PageFlipInstance | undefined;
}

/** The scrolling stage around the book: sizing, zoom gestures and drag-to-pan. */
export function FlipBook({ book, mode }: { book: OpenBook; mode: ViewMode }) {
  const t = useT();
  const stage = useRef<HTMLDivElement>(null);
  const stageSize = useElementSize(stage);
  const zoom = useViewer((s) => s.zoom);
  const selectMode = useViewer((s) => s.selectMode);
  const drawing = useViewer((s) => s.tool !== null);

  const leaf = useMemo(() => {
    const fit = fitPage(stageSize, book.pageSize, mode);
    return { width: Math.round(fit.width * zoom), height: Math.round(fit.height * zoom) };
  }, [stageSize, book, mode, zoom]);

  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    // React registers wheel listeners as passive, which cannot stop the browser's own zoom.
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const { zoom: current, setZoom } = useViewer.getState();
      setZoom(stepZoom(current, event.deltaY < 0 ? 1 : -1));
    };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  }, []);

  usePinchZoom(stage, leaf);

  const zoomed = zoom > 1;
  const pan = (event: React.PointerEvent<HTMLDivElement>) => {
    const element = stage.current;
    if (
      !element ||
      !zoomed ||
      selectMode ||
      drawing ||
      event.pointerType !== 'mouse' ||
      event.button !== 0
    ) {
      return;
    }
    const start = { x: event.clientX + element.scrollLeft, y: event.clientY + element.scrollTop };
    const move = (e: PointerEvent) => element.scrollTo(start.x - e.clientX, start.y - e.clientY);
    const controller = new AbortController();
    const { signal } = controller;
    window.addEventListener('pointermove', move, { signal });
    window.addEventListener('pointerup', () => controller.abort(), { signal });
  };

  return (
    <div
      ref={stage}
      className="stage"
      data-zoomed={zoomed}
      data-select={selectMode}
      data-drawing={drawing}
      role="region"
      aria-label={t('book')}
      // Scrollable regions must be reachable by keyboard.
      tabIndex={0}
      onPointerDown={pan}
    >
      {stageSize.width > 0 && (
        <PageWidthContext value={leaf.width}>
          {/* The cover rule and page density are fixed at construction: remount per mode. */}
          <Book
            key={mode}
            book={book}
            mode={mode}
            leaf={leaf}
            locked={zoomed || selectMode || drawing}
          />
        </PageWidthContext>
      )}
    </div>
  );
}

interface BookProps {
  book: OpenBook;
  mode: ViewMode;
  leaf: { width: number; height: number };
  /** Dragging belongs to panning, drawing or text selection instead of page turning. */
  locked: boolean;
}

function Book({ book, mode, leaf, locked }: BookProps) {
  const handle = useRef<FlipHandle>(null);
  const shell = useRef<HTMLDivElement>(null);
  const [controller, setController] = useState<FlipController | null>(null);
  const [initial] = useState(() => ({ page: useViewer.getState().page, leaf }));
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const page = useViewer((s) => s.page);

  const pages = useMemo(
    () =>
      Array.from({ length: book.pageCount }, (_, i) => (
        <BookPage key={i} book={book} page={i} mode={mode} />
      )),
    [book, mode],
  );

  // react-pageflip binds its handlers once, so they must reach the controller via a ref.
  const live = useRef<FlipController | null>(null);

  const onInit = () => {
    const flip = handle.current?.pageFlip();
    const root = shell.current?.querySelector<HTMLElement>('.flipbook');
    if (!flip || !root || live.current) return;
    live.current = new FlipController(flip, root, mode, useViewer.getState().goTo);
    setController(live.current);
  };

  useEffect(
    () => () => {
      live.current?.destroy();
      live.current = null;
      book.source.queue.setPaused(false);
    },
    [book],
  );

  useEffect(() => controller?.resize(leaf), [controller, leaf]);
  useEffect(() => controller?.show(page, !reducedMotion), [controller, page, reducedMotion]);
  useEffect(() => controller?.setCornersEnabled(!locked), [controller, locked]);

  const onChangeState = ({ data }: { data: FlipState }) => {
    // Starting a page render mid-turn is what makes flips stutter; wait until it settles.
    book.source.queue.setPaused(data === 'flipping' || data === 'user_fold');
    if (data === 'flipping' && useSettings.getState().sound) playPageTurn();
  };

  // Capture phase on the wrapper runs before StPageFlip's own listeners.
  useEffect(() => {
    const element = shell.current;
    if (!element) return;
    const guard = (event: MouseEvent | TouchEvent) => {
      const secondary = 'button' in event ? event.button !== 0 : event.touches.length > 1;
      if (locked || secondary) event.stopPropagation();
    };
    element.addEventListener('mousedown', guard, true);
    element.addEventListener('touchstart', guard, { capture: true, passive: true });
    return () => {
      element.removeEventListener('mousedown', guard, true);
      element.removeEventListener('touchstart', guard, true);
    };
  }, [locked]);

  return (
    <div ref={shell} className="book-shell" data-mode={mode}>
      <HTMLFlipBook
        ref={handle}
        className="flipbook"
        style={{}}
        startPage={initial.page}
        size="fixed"
        width={initial.leaf.width}
        height={initial.leaf.height}
        minWidth={0}
        maxWidth={0}
        minHeight={0}
        maxHeight={0}
        drawShadow
        flippingTime={FLIP_MS}
        usePortrait={mode === 'single'}
        startZIndex={0}
        autoSize={false}
        maxShadowOpacity={0.4}
        showCover={mode === 'double'}
        mobileScrollSupport
        clickEventForward
        useMouseEvents
        swipeDistance={30}
        showPageCorners
        disableFlipByClick={false}
        renderOnlyPageLengthChange
        onInit={onInit}
        onFlip={({ data }: { data: number }) => live.current?.handleFlip(data)}
        onChangeState={onChangeState}
      >
        {pages}
      </HTMLFlipBook>
    </div>
  );
}
