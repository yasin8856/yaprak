import { useT } from '../../shared/i18n';
import { IconButton } from '../../shared/ui/IconButton';
import { setBookmarkNote, toggleBookmark } from './session';
import { useViewer } from './store';

export function BookmarksPanel() {
  const t = useT();
  const bookmarks = useViewer((s) => s.bookmarks);
  const goTo = useViewer((s) => s.goTo);
  if (bookmarks.length === 0) return <p className="panel-note">{t('bookmarksEmpty')}</p>;
  return (
    <ul className="bookmark-list">
      {bookmarks.map(({ page, note }) => (
        <li key={page}>
          <button type="button" className="bookmark-page" onClick={() => goTo(page)}>
            {t('pageLabel', { page: page + 1 })}
          </button>
          <IconButton
            icon="trash"
            label={t('removeBookmark')}
            onClick={() => toggleBookmark(page)}
          />
          <textarea
            rows={2}
            aria-label={t('bookmarkNote', { page: page + 1 })}
            placeholder={t('bookmarkPlaceholder')}
            defaultValue={note}
            onBlur={(event) => setBookmarkNote(page, event.target.value.trim())}
          />
        </li>
      ))}
    </ul>
  );
}
