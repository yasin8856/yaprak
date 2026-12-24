import { memo, useEffect, useRef, useState } from 'react';
import { releaseCanvas } from '../../core/book/canvas';
import { useT } from '../../shared/i18n';
import type { ViewMode } from '../../shared/settings';
import { visiblePages } from './layout';
import { useViewer, type OpenBook } from './store';

const THUMB_WIDTH = 84;
/** Lower than any page of the book itself. */
const THUMB_PRIORITY = 10;

export function ThumbnailStrip({ book, mode }: { book: OpenBook; mode: ViewMode }) {
  const t = useT();
  const strip = useRef<HTMLElement>(null);
  const page = useViewer((s) => s.page);
  const current = visiblePages(page, book.pageCount, mode);

  useEffect(() => {
    // Not scrollIntoView: that could also scroll the page itself on mobile.
    const element = strip.current;
    const thumb = element?.children[page] as HTMLElement | undefined;
    if (!element || !thumb) return;
    element.scrollTo({ left: thumb.offsetLeft - (element.clientWidth - thumb.offsetWidth) / 2 });
  }, [page]);

  return (
    <nav ref={strip} className="thumbs" aria-label={t('thumbnails')}>
      {Array.from({ length: book.pageCount }, (_, i) => (
        <Thumbnail key={i} book={book} page={i} current={current.includes(i)} />
      ))}
    </nav>
  );
}

interface ThumbnailProps {
  book: OpenBook;
  page: number;
  current: boolean;
}

const Thumbnail = memo(function Thumbnail({ book, page, current }: ThumbnailProps) {
  const t = useT();
  const goTo = useViewer((s) => s.goTo);
  const drawn = useViewer((s) => Boolean(s.annotations[page]?.length));
  const button = useRef<HTMLButtonElement>(null);
  const host = useRef<HTMLSpanElement>(null);
  const [near, setNear] = useState(false);

  useEffect(() => {
    if (!button.current) return;
    const observer = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), {
      root: button.current.parentElement,
      rootMargin: '0px 300px',
    });
    observer.observe(button.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const element = host.current;
    if (!near || !element) return;
    const controller = new AbortController();
    book.source
      .render({
        page,
        cssWidth: THUMB_WIDTH,
        devicePixelRatio: Math.min(2, window.devicePixelRatio || 1),
        priority: THUMB_PRIORITY,
        signal: controller.signal,
      })
      .then((canvas) => {
        if (controller.signal.aborted) releaseCanvas(canvas);
        else element.replaceChildren(canvas);
      })
      .catch(() => undefined);
    return () => {
      controller.abort();
      element.querySelectorAll('canvas').forEach(releaseCanvas);
      element.replaceChildren();
    };
  }, [book, page, near]);

  return (
    <button
      ref={button}
      type="button"
      className="thumb"
      aria-label={t('pageLabel', { page: page + 1 })}
      aria-current={current ? 'page' : undefined}
      onClick={() => goTo(page)}
    >
      <span
        ref={host}
        className="thumb-page"
        style={{ aspectRatio: `${book.pageSize.width} / ${book.pageSize.height}` }}
      />
      <span className="thumb-number" data-drawn={drawn}>
        {page + 1}
      </span>
    </button>
  );
});
