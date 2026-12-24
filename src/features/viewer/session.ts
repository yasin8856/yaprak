import type { BookSource } from '../../core/book/types';
import type { FormatName } from '../../core/epub/extract';
import { BookError, detectFormat, toBookError } from '../../core/book/errors';
import * as db from '../library/db';
import { quietly } from '../library/quietly';
import { DOUBLE_MIN_WIDTH } from './layout';
import { currentBook, useViewer, type OpenBook } from './store';

/**
 * Orchestrates one reading session: opening, persistence, background indexing, closing.
 * Kept out of React so the lifecycle does not depend on component mounts.
 */

interface Pending {
  file: Blob;
  name: string;
  id: string;
}

let pending: Pending | null = null;
/** Aborted whenever the user opens something else or closes the book. */
let session = new AbortController();
let flushProgress: () => void = () => undefined;

const store = useViewer.getState;
const isPhone = () => matchMedia(`(max-width: ${DOUBLE_MIN_WIDTH - 1}px)`).matches;

function startSession(): AbortSignal {
  flushProgress();
  flushProgress = () => undefined;
  session.abort();
  session = new AbortController();
  const book = currentBook(store());
  book?.text.destroy();
  void book?.source.destroy();
  pending = null;
  return session.signal;
}

export function closeBook(): void {
  startSession();
  store().setStatus({ kind: 'closed' });
}

export async function openFile(file: File): Promise<void> {
  const signal = startSession();
  store().setStatus({ kind: 'opening', name: file.name });
  try {
    await detectFormat(file); // Fails fast, before hashing a large file.
    const id = await db.fileId(file);
    await openPending({ file, name: file.name, id }, signal);
  } catch (error) {
    fail(error, signal);
  }
}

export async function openFromShelf(record: db.BookRecord): Promise<void> {
  const signal = startSession();
  store().setStatus({ kind: 'opening', name: record.name });
  try {
    const file = await db.getFile(record.id);
    if (!file) throw new BookError('unknown');
    await openPending({ file, name: record.name, id: record.id }, signal);
  } catch (error) {
    fail(error, signal);
  }
}

export async function submitPassword(password: string): Promise<void> {
  if (!pending) return;
  const { signal } = session;
  const request = pending;
  store().setStatus({ kind: 'opening', name: request.name });
  await openPending(request, signal, password).catch((error: unknown) => fail(error, signal));
}

function fail(error: unknown, signal: AbortSignal): void {
  if (signal.aborted) return;
  const { code } = toBookError(error);
  if (code === 'unknown') console.error(error);
  store().setStatus({ kind: 'error', code });
}

async function openPending(request: Pending, signal: AbortSignal, password?: string) {
  pending = request;
  // Loaded on demand: the landing screen needs neither the PDF nor the EPUB engine.
  const textClient = import('../../core/text/TextClient');
  const known = await quietly(db.getBook(request.id));
  const type = await detectFormat(request.file);
  /** Chosen once per book, so page numbers and drawings stay valid on this device. */
  let format: FormatName | undefined;
  let source: BookSource;
  if (type === 'epub') {
    const [{ EpubDocument }, { FORMATS }] = await Promise.all([
      import('../../core/epub/EpubDocument'),
      import('../../core/epub/extract'),
    ]);
    format = known?.format ?? (isPhone() ? 'phone' : 'book');
    source = await EpubDocument.open(request.file, FORMATS[format]);
  } else {
    const { PdfDocument } = await import('../../core/pdf/PdfDocument');
    try {
      source = await PdfDocument.open(request.file, password);
    } catch (error) {
      const { code } = toBookError(error);
      if (code !== 'password-required' && code !== 'password-wrong') throw error;
      if (!signal.aborted) {
        const wrong = code === 'password-wrong';
        store().setStatus({ kind: 'password', name: request.name, wrong });
      }
      return;
    }
  }

  const [drawings, pageSize] = await Promise.all([
    quietly(db.listAnnotations(request.id)),
    source.typicalPageSize(),
  ]);
  if (signal.aborted) return void source.destroy();

  const { id, name, file } = request;
  const { pageCount } = source;
  const { TextClient } = await textClient;
  const book: OpenBook = { id, name, source, pageCount, pageSize, text: new TextClient() };
  const lastPage = known?.lastPage ?? 0;
  store().setStatus({ kind: 'open', book });
  store().set({
    annotations: Object.fromEntries((drawings ?? []).map(({ page, items }) => [page, items])),
  });
  store().goTo(lastPage);
  // Asks the browser not to evict our data when the disk runs low.
  void navigator.storage?.persist?.().catch(() => false);

  void quietly(
    db.saveBook(
      { id, name, size: file.size, pageCount, lastPage, openedAt: Date.now(), format },
      file,
    ),
  );
  trackProgress(id, signal);
  void quietly(db.listBookmarks(id)).then((bookmarks) => {
    if (bookmarks && !signal.aborted) store().set({ bookmarks });
  });
  void source.outline().then(
    (outline) => !signal.aborted && store().set({ outline }),
    () => undefined,
  );
  void indexText(book, lastPage, signal);
}

/** Debounced "resume where I left off", flushed when the book closes or the tab is hidden. */
function trackProgress(id: string, signal: AbortSignal): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let unsaved: number | null = null;
  const flush = () => {
    clearTimeout(timer);
    if (unsaved !== null) void quietly(db.saveLastPage(id, unsaved));
    unsaved = null;
  };
  const unsubscribe = useViewer.subscribe((state, previous) => {
    if (state.page === previous.page || currentBook(state)?.id !== id) return;
    unsaved = state.page;
    clearTimeout(timer);
    timer = setTimeout(flush, 150);
  });
  flushProgress = flush;
  document.addEventListener('visibilitychange', flush, { signal });
  signal.addEventListener('abort', unsubscribe);
}

/** Extracts text page by page, starting at the open page so highlighting works there first. */
async function indexText(book: OpenBook, startPage: number, signal: AbortSignal): Promise<void> {
  const { source, text, pageCount } = book;
  try {
    for (let i = 0; i < pageCount; i++) {
      const page = (startPage + i) % pageCount;
      const runs = await source.textRuns(page).catch(() => []);
      if (signal.aborted) return;
      await text.call('addPage', page, runs);
      if (signal.aborted) return;
      // Batch the progress updates; hundreds of re-renders would compete with page turns.
      if (i % 10 === 0 || i === pageCount - 1) store().set({ indexedPages: i + 1 });
    }
    const hasText = await text.call('hasText');
    if (!signal.aborted) store().set({ hasText });
  } catch (error) {
    if (!signal.aborted) console.error('Text indexing failed', error);
  }
}

export async function runSearch(query: string): Promise<void> {
  const book = currentBook(store());
  if (!book) return;
  store().set({ search: { ...store().search, query } });
  const { hits, truncated } = await book.text.call('search', query);
  // A newer query or another book may have replaced this one meanwhile.
  if (store().search.query !== query || currentBook(store()) !== book) return;
  // Start from the reader's position, like Ctrl+F does.
  const ahead = hits.findIndex((hit) => hit.page >= store().page);
  store().set({ search: { query, hits, truncated, active: Math.max(0, ahead) } });
}

export function goToHit(index: number): void {
  const { search, set, goTo } = store();
  if (search.hits.length === 0) return;
  const active = (index + search.hits.length) % search.hits.length;
  set({ search: { ...search, active } });
  goTo(search.hits[active].page);
}

export async function toggleBookmark(page = store().page): Promise<void> {
  const book = currentBook(store());
  if (!book) return;
  const { bookmarks, set } = store();
  if (bookmarks.some((mark) => mark.page === page)) {
    set({ bookmarks: bookmarks.filter((mark) => mark.page !== page) });
    await quietly(db.deleteBookmark(book.id, page));
  } else {
    const mark: db.Bookmark = { bookId: book.id, page, note: '', createdAt: Date.now() };
    set({ bookmarks: [...bookmarks, mark].sort((a, b) => a.page - b.page) });
    await quietly(db.putBookmark(mark));
  }
}

export async function setBookmarkNote(page: number, note: string): Promise<void> {
  const { bookmarks, set } = store();
  const mark = bookmarks.find((m) => m.page === page);
  if (!mark || mark.note === note) return;
  const updated = { ...mark, note };
  set({ bookmarks: bookmarks.map((m) => (m === mark ? updated : m)) });
  await quietly(db.putBookmark(updated));
}
