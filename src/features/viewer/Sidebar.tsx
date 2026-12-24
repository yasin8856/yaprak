import type { ComponentType } from 'react';
import { useT } from '../../shared/i18n';
import type { IconName } from '../../shared/ui/Icon';
import { IconButton } from '../../shared/ui/IconButton';
import { BookmarksPanel } from './BookmarksPanel';
import { OutlinePanel } from './OutlinePanel';
import { SearchPanel } from './SearchPanel';
import { useViewer, type OpenBook, type SidebarTab } from './store';

const TABS: [SidebarTab, IconName, ComponentType<{ book: OpenBook }>][] = [
  ['outline', 'outline', OutlinePanel],
  ['bookmarks', 'bookmark', BookmarksPanel],
  ['search', 'search', SearchPanel],
];

export function Sidebar({ book, tab }: { book: OpenBook; tab: SidebarTab }) {
  const t = useT();
  const set = useViewer((s) => s.set);
  const Panel = TABS.find(([id]) => id === tab)?.[2] ?? OutlinePanel;
  return (
    <aside className="sidebar" aria-label={t('sidebar')}>
      <div className="sidebar-tabs">
        {TABS.map(([id, icon]) => (
          <IconButton
            key={id}
            icon={icon}
            label={t(id)}
            className="tab"
            aria-current={id === tab}
            onClick={() => set({ sidebar: id })}
          />
        ))}
        <IconButton
          icon="close"
          label={t('close')}
          className="sidebar-close"
          onClick={() => set({ sidebar: null })}
        />
      </div>
      <section className="panel" aria-label={t(tab)}>
        <h2>{t(tab)}</h2>
        <Panel book={book} />
      </section>
    </aside>
  );
}
