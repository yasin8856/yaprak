import type { FormatName } from '../../core/epub/extract';
import type { Annotation } from '../annotate/types';
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

export interface BookRecord {
  /** SHA-256 of the file, so re-adding the same PDF resumes instead of duplicating. */
  id: string;
  name: string;
  size: number;
  pageCount: number;
  lastPage: number;
  openedAt: number;
  /** EPUB only: the page format it was cut into. Must never change, drawings depend on it. */
  format?: FormatName;
}

export interface Bookmark {
  bookId: string;
  page: number;
  note: string;
  createdAt: number;
}

/** Drawings of one page. Kept apart from the file: the PDF is never modified. */
export interface PageAnnotations {
  bookId: string;
  page: number;
  items: Annotation[];
}

interface Schema extends DBSchema {
  books: { key: string; value: BookRecord; indexes: { openedAt: number } };
  /** Blobs live apart from metadata so that listing the shelf never loads file contents. */
  files: { key: string; value: Blob };
  bookmarks: { key: [string, number]; value: Bookmark; indexes: { bookId: string } };
  annotations: { key: [string, number]; value: PageAnnotations; indexes: { bookId: string } };
}

let connection: Promise<IDBPDatabase<Schema>> | null = null;

function db(): Promise<IDBPDatabase<Schema>> {
  connection ??= new Promise((resolve, reject) => {
    openDB<Schema>('yaprak', 2, {
      upgrade(database, oldVersion) {
        if (oldVersion < 1) {
          database
            .createObjectStore('books', { keyPath: 'id' })
            .createIndex('openedAt', 'openedAt');
          database.createObjectStore('files');
          database
            .createObjectStore('bookmarks', { keyPath: ['bookId', 'page'] })
            .createIndex('bookId', 'bookId');
        }
        database
          .createObjectStore('annotations', { keyPath: ['bookId', 'page'] })
          .createIndex('bookId', 'bookId');
      },
      // An older version is open in another tab. Report it instead of waiting forever.
      blocked: () => reject(new Error('Yaprak is open in another tab with an older version')),
      blocking: (_current, _next, event) => {
        (event.target as IDBDatabase).close();
        connection = null;
      },
    }).then(resolve, reject);
  });
  // Allow a retry after a failed open (e.g. storage permission granted later).
  connection.catch(() => (connection = null));
  return connection;
}

export async function fileId(file: Blob): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer());
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function listBooks(): Promise<BookRecord[]> {
  return (await (await db()).getAllFromIndex('books', 'openedAt')).reverse();
}

export async function getBook(id: string): Promise<BookRecord | undefined> {
  return (await db()).get('books', id);
}

export async function getFile(id: string): Promise<Blob | undefined> {
  return (await db()).get('files', id);
}

export async function saveBook(book: BookRecord, file: Blob): Promise<void> {
  const tx = (await db()).transaction(['books', 'files'], 'readwrite');
  await Promise.all([
    tx.objectStore('books').put(book),
    tx.objectStore('files').put(file, book.id),
    tx.done,
  ]);
}

export async function saveLastPage(id: string, lastPage: number): Promise<void> {
  const tx = (await db()).transaction('books', 'readwrite');
  const book = await tx.store.get(id);
  if (book) await tx.store.put({ ...book, lastPage });
  await tx.done;
}

export async function removeBook(id: string): Promise<void> {
  const tx = (await db()).transaction(['books', 'files', 'bookmarks', 'annotations'], 'readwrite');
  const keys = await tx.objectStore('bookmarks').index('bookId').getAllKeys(id);
  const drawings = await tx.objectStore('annotations').index('bookId').getAllKeys(id);
  await Promise.all([
    tx.objectStore('books').delete(id),
    tx.objectStore('files').delete(id),
    ...keys.map((key) => tx.objectStore('bookmarks').delete(key)),
    ...drawings.map((key) => tx.objectStore('annotations').delete(key)),
    tx.done,
  ]);
}

export async function listBookmarks(bookId: string): Promise<Bookmark[]> {
  // The compound key [bookId, page] already yields page order.
  return (await db()).getAllFromIndex('bookmarks', 'bookId', bookId);
}

export async function putBookmark(bookmark: Bookmark): Promise<void> {
  await (await db()).put('bookmarks', bookmark);
}

export async function deleteBookmark(bookId: string, page: number): Promise<void> {
  await (await db()).delete('bookmarks', [bookId, page]);
}

export async function listAnnotations(bookId: string): Promise<PageAnnotations[]> {
  return (await db()).getAllFromIndex('annotations', 'bookId', bookId);
}

export async function putAnnotations(record: PageAnnotations): Promise<void> {
  await (await db()).put('annotations', record);
}

export async function deleteAnnotations(bookId: string, page: number): Promise<void> {
  await (await db()).delete('annotations', [bookId, page]);
}
