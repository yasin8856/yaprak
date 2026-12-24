import { useEffect, useRef, useState, type DragEvent } from 'react';
import { useT } from '../../shared/i18n';
import { Icon } from '../../shared/ui/Icon';
import { IconButton } from '../../shared/ui/IconButton';
import { Preferences } from '../../shared/ui/Preferences';
import { openFile, openFromShelf } from '../viewer/session';
import { useViewer } from '../viewer/store';
import { listBooks, removeBook, type BookRecord } from './db';
import { PasswordForm } from './PasswordForm';

type Shelf = BookRecord[] | 'loading' | 'unavailable';

export function LibraryScreen() {
  const t = useT();
  const status = useViewer((s) => s.status);
  const picker = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [shelf, setShelf] = useState<Shelf>('loading');
  /** Removing a book also deletes the reader's drawings, so it takes a second click. */
  const [removing, setRemoving] = useState<string | null>(null);
  const opening = status.kind === 'opening';

  useEffect(() => {
    listBooks().then(setShelf, () => setShelf('unavailable'));
  }, []);

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    const [file] = event.dataTransfer.files;
    if (file && !opening) void openFile(file);
  };

  const remove = async (id: string) => {
    await removeBook(id);
    setShelf(await listBooks());
  };

  return (
    <div
      className="library"
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={onDrop}
    >
      <header className="library-head">
        <span className="brand">Yaprak</span>
        <Preferences />
      </header>
      <main>
        <section className="printout" data-dragging={dragging} aria-busy={opening}>
          <div className="printout-body">
            {status.kind === 'password' ? (
              <PasswordForm key={String(status.wrong)} name={status.name} wrong={status.wrong} />
            ) : (
              <>
                <h1>{dragging ? t('dropActive') : t('tagline')}</h1>
                <p>{t('dropHint')}</p>
                {status.kind === 'error' && (
                  <p role="alert" className="error-text">
                    {t(`error.${status.code}`)}
                  </p>
                )}
                <div className="printout-actions">
                  <button
                    type="button"
                    className="button button-primary"
                    disabled={opening}
                    onClick={() => picker.current?.click()}
                  >
                    {opening ? t('opening') : t('chooseFile')}
                  </button>
                </div>
              </>
            )}
            <input
              ref={picker}
              type="file"
              hidden
              accept="application/pdf,.pdf,application/epub+zip,.epub"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = ''; // Allows choosing the same file again after an error.
                if (file) void openFile(file);
              }}
            />
          </div>
        </section>

        <section className="shelf" aria-labelledby="shelf-title">
          <h2 id="shelf-title">{t('shelf')}</h2>
          {shelf === 'unavailable' && <p className="panel-note">{t('shelfUnavailable')}</p>}
          {Array.isArray(shelf) && shelf.length === 0 && (
            <p className="panel-note">{t('shelfEmpty')}</p>
          )}
          {Array.isArray(shelf) && shelf.length > 0 && (
            <ul>
              {shelf.map((book) => (
                <li key={book.id}>
                  <button
                    type="button"
                    className="shelf-book"
                    disabled={opening}
                    onClick={() => openFromShelf(book)}
                  >
                    <Icon name="bookmark" />
                    <span className="shelf-name">{book.name}</span>
                    <span className="shelf-page">
                      {t('pageOf', { page: book.lastPage + 1, total: book.pageCount })}
                    </span>
                    <progress aria-hidden="true" value={book.lastPage + 1} max={book.pageCount} />
                  </button>
                  {removing === book.id ? (
                    <div className="remove-confirm" role="group" aria-label={book.name}>
                      <span>{t('removeBookConfirm')}</span>
                      <button
                        type="button"
                        className="button button-primary"
                        autoFocus
                        onClick={() => remove(book.id)}
                      >
                        {t('removeBookYes')}
                      </button>
                      <button type="button" className="button" onClick={() => setRemoving(null)}>
                        {t('cancel')}
                      </button>
                    </div>
                  ) : (
                    <IconButton
                      icon="trash"
                      label={t('removeBook', { name: book.name })}
                      onClick={() => setRemoving(book.id)}
                    />
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
