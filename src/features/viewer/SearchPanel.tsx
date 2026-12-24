import { useEffect, useRef, useState } from 'react';
import { useT } from '../../shared/i18n';
import { IconButton } from '../../shared/ui/IconButton';
import { goToHit, runSearch } from './session';
import { useViewer, type OpenBook } from './store';

const DEBOUNCE_MS = 200;
/** The list is for orientation; next/previous still walks through every hit. */
const LISTED_HITS = 200;

export function SearchPanel({ book }: { book: OpenBook }) {
  const t = useT();
  const { query, hits, truncated, active } = useViewer((s) => s.search);
  const indexedPages = useViewer((s) => s.indexedPages);
  const hasText = useViewer((s) => s.hasText);
  const [draft, setDraft] = useState(query);
  const input = useRef<HTMLInputElement>(null);
  const indexing = indexedPages < book.pageCount;

  useEffect(() => input.current?.focus(), []);
  // Re-runs once indexing completes, so early searches do not stay incomplete.
  useEffect(() => {
    const timer = setTimeout(() => void runSearch(draft), DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [draft, indexing]);

  return (
    <>
      <form
        role="search"
        className="search-form"
        onSubmit={(event) => {
          event.preventDefault();
          goToHit(active);
        }}
      >
        <input
          ref={input}
          type="search"
          aria-label={t('searchPlaceholder')}
          placeholder={t('searchPlaceholder')}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
            event.preventDefault();
            goToHit(active + (event.key === 'ArrowDown' ? 1 : -1));
          }}
        />
        <IconButton
          icon="up"
          label={t('searchPrev')}
          disabled={!hits.length}
          onClick={() => goToHit(active - 1)}
        />
        <IconButton
          icon="down"
          label={t('searchNext')}
          disabled={!hits.length}
          onClick={() => goToHit(active + 1)}
        />
      </form>
      <p className="panel-note" role="status">
        {indexing && t('searchIndexing', { done: indexedPages, total: book.pageCount })}
        {!indexing && hasText === false && t('noText')}
        {!indexing && hasText !== false && query.trim() !== '' && (
          <>
            {hits.length === 0
              ? t('searchNone', { query })
              : t(truncated ? 'searchTruncated' : 'searchCount', { count: hits.length })}
          </>
        )}
      </p>
      <ol className="hit-list">
        {hits.slice(0, LISTED_HITS).map((hit, i) => (
          <li key={i}>
            <button type="button" aria-current={i === active} onClick={() => goToHit(i)}>
              <span className="hit-text">
                {hit.before}
                <mark>{hit.match}</mark>
                {hit.after}
              </span>
              <span className="nav-page">{hit.page + 1}</span>
            </button>
          </li>
        ))}
      </ol>
    </>
  );
}
