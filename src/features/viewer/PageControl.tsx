import { useState } from 'react';
import { useT } from '../../shared/i18n';
import type { ViewMode } from '../../shared/settings';
import { IconButton } from '../../shared/ui/IconButton';
import { stepPage, visiblePages } from './layout';
import { useViewer } from './store';

export function PageControl({ pageCount, mode }: { pageCount: number; mode: ViewMode }) {
  const t = useT();
  const page = useViewer((s) => s.page);
  const goTo = useViewer((s) => s.goTo);
  /** Non-null while the reader is typing a page number. */
  const [draft, setDraft] = useState<string | null>(null);

  const shown = visiblePages(page, pageCount, mode)
    .map((p) => p + 1)
    .join('–');
  const previous = stepPage(page, pageCount, mode, -1);
  const next = stepPage(page, pageCount, mode, 1);

  return (
    <form
      className="page-control"
      onSubmit={(event) => {
        event.preventDefault();
        const number = Number.parseInt(draft ?? '', 10);
        if (Number.isFinite(number)) goTo(number - 1);
        setDraft(null);
        (document.activeElement as HTMLElement | null)?.blur();
      }}
    >
      <IconButton
        icon="prev"
        label={t('prevPage')}
        shortcut="←"
        disabled={previous === page}
        onClick={() => goTo(previous)}
      />
      <input
        aria-label={t('goToPage')}
        inputMode="numeric"
        autoComplete="off"
        value={draft ?? shown}
        style={{ width: `${Math.max(3, String(pageCount).length * 2 + 1) + 2}ch` }}
        onFocus={(event) => {
          setDraft(String(page + 1));
          const input = event.currentTarget;
          requestAnimationFrame(() => input.select());
        }}
        onChange={(event) => setDraft(event.target.value.replace(/\D/g, ''))}
        onBlur={() => setDraft(null)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') event.currentTarget.blur();
        }}
      />
      <span className="page-total">/ {pageCount}</span>
      <IconButton
        icon="next"
        label={t('nextPage')}
        shortcut="→"
        disabled={next === page}
        onClick={() => goTo(next)}
      />
      <span className="visually-hidden" role="status">
        {t('pageAnnounce', { page: shown, total: pageCount })}
      </span>
    </form>
  );
}
