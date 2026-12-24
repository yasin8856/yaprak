import { describe, expect, it } from 'vitest';
import * as db from './db';

const book = (id: string, openedAt: number): db.BookRecord => ({
  id,
  name: `${id}.pdf`,
  size: 3,
  pageCount: 10,
  lastPage: 0,
  openedAt,
});

describe('library database', () => {
  it('lists books by most recently opened and resumes the last page', async () => {
    await db.saveBook(book('old', 1), new Blob(['a']));
    await db.saveBook(book('new', 2), new Blob(['b']));
    await db.saveLastPage('old', 7);
    expect((await db.listBooks()).map((b) => b.id)).toEqual(['new', 'old']);
    expect((await db.getBook('old'))?.lastPage).toBe(7);
  });

  it('ignores progress for books that were removed meanwhile', async () => {
    await db.saveLastPage('ghost', 3);
    expect(await db.getBook('ghost')).toBeUndefined();
  });

  it('keeps bookmarks in page order and deletes them with their book', async () => {
    await db.saveBook(book('b', 3), new Blob(['c']));
    for (const page of [12, 2]) {
      await db.putBookmark({ bookId: 'b', page, note: '', createdAt: 0 });
    }
    await db.putBookmark({ bookId: 'other', page: 1, note: '', createdAt: 0 });
    expect((await db.listBookmarks('b')).map((m) => m.page)).toEqual([2, 12]);
    await db.removeBook('b');
    expect(await db.listBookmarks('b')).toEqual([]);
    expect(await db.getFile('b')).toBeUndefined();
    expect(await db.listBookmarks('other')).toHaveLength(1);
  });

  it('derives the id from the file contents', async () => {
    const id = await db.fileId(new File(['x'], 'a.pdf'));
    expect(await db.fileId(new File(['x'], 'b.pdf'))).toBe(id);
    expect(await db.fileId(new File(['y'], 'a.pdf'))).not.toBe(id);
  });
});
