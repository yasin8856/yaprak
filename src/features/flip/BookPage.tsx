import { forwardRef, memo, useEffect, useRef, useState } from 'react';
import { releaseCanvas } from '../../core/book/canvas';
import type { PageSize } from '../../core/book/types';
import { useT } from '../../shared/i18n';
import type { ViewMode } from '../../shared/settings';
import { AnnotationLayer } from '../annotate/AnnotationLayer';
import { renderPriority } from '../viewer/layout';
import { useViewer, type OpenBook } from '../viewer/store';
import { SearchMarks } from './SearchMarks';
import { usePageWidth } from './pageWidth';

interface Props {
  book: OpenBook;
  page: number;
  mode: ViewMode;
}

/**
 * One leaf of the book. All leaves exist as empty shells because StPageFlip needs the full
 * page list up front, but only leaves inside the render window hold a canvas and text.
 */
export const BookPage = memo(
  forwardRef<HTMLDivElement, Props>(function BookPage({ book, page, mode }, ref) {
    const priority = useViewer((s) => renderPriority(page, s.page, mode, s.zoom));
    return (
      <div ref={ref} className="leaf" data-page={page + 1}>
        {priority !== null && <PageContent book={book} page={page} priority={priority} />}
      </div>
    );
  }),
);

function PageContent({ book, page, priority }: { book: OpenBook; page: number; priority: number }) {
  const t = useT();
  const cssWidth = usePageWidth();
  const canvasHost = useRef<HTMLDivElement>(null);
  const textHost = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<PageSize | null>(null);
  const [failed, setFailed] = useState(false);

  // Read through a ref: a priority change alone must not restart a finished render.
  const latestPriority = useRef(priority);
  useEffect(() => {
    latestPriority.current = priority;
  }, [priority]);

  useEffect(() => {
    let alive = true;
    book.source.pageSize(page).then(
      (next) => alive && setSize(next),
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [book, page]);

  const width = size ? sheetWidth(size, book.pageSize, cssWidth) : 0;

  useEffect(() => {
    if (!width) return;
    const controller = new AbortController();
    book.source
      .render({
        page,
        cssWidth: width,
        devicePixelRatio: window.devicePixelRatio || 1,
        priority: latestPriority.current,
        signal: controller.signal,
      })
      .then((canvas) => {
        const host = canvasHost.current;
        if (controller.signal.aborted || !host) return releaseCanvas(canvas);
        // The previous canvas stays (stretched) until its sharper replacement is ready.
        host.querySelectorAll('canvas').forEach(releaseCanvas);
        host.replaceChildren(canvas);
        setFailed(false);
      })
      .catch(() => !controller.signal.aborted && setFailed(true));
    return () => controller.abort();
  }, [book, page, width]);

  useEffect(() => {
    const host = canvasHost.current;
    return () => host?.querySelectorAll('canvas').forEach(releaseCanvas);
  }, []);

  const onScreen = priority === 0;
  useEffect(() => {
    const host = textHost.current;
    if (!onScreen || !host || !size) return;
    const controller = new AbortController();
    book.source.renderTextLayer(page, host, controller.signal).catch(() => undefined);
    return () => {
      controller.abort();
      host.replaceChildren();
    };
  }, [book, page, onScreen, size]);

  return (
    <div
      className="sheet"
      style={{
        width: size ? `${(width / cssWidth) * 100}%` : '100%',
        aspectRatio: size ? `${size.width} / ${size.height}` : undefined,
      }}
    >
      <div ref={canvasHost} className="sheet-canvas" />
      {size && (
        <div
          ref={textHost}
          className="textLayer"
          aria-label={t('pageLabel', { page: page + 1 })}
          role="group"
          style={{ '--total-scale-factor': width / size.width } as React.CSSProperties}
        />
      )}
      {size && <AnnotationLayer book={book} page={page} size={size} active={onScreen} />}
      {size && onScreen && <SearchMarks page={page} size={size} />}
      {failed && <p className="sheet-error">{t('renderFailed')}</p>}
    </div>
  );
}

/** Pages with a different format are letterboxed inside the book's common page size. */
function sheetWidth(size: PageSize, bookSize: PageSize, cssWidth: number): number {
  const leafHeight = (cssWidth * bookSize.height) / bookSize.width;
  return Math.min(cssWidth, (leafHeight * size.width) / size.height);
}
