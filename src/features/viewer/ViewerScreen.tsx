import { useCallback, useEffect, useState } from 'react';
import { AnnotationBar } from '../annotate/AnnotationBar';
import { FlipBook } from '../flip/FlipBook';
import { HelpDialog } from './HelpDialog';
import { Sidebar } from './Sidebar';
import { useViewer, type OpenBook } from './store';
import { ThumbnailStrip } from './ThumbnailStrip';
import { Toolbar } from './Toolbar';
import { useShortcuts } from './useShortcuts';
import { useViewMode } from './useViewMode';

export default function ViewerScreen({ book }: { book: OpenBook }) {
  const { mode: bookMode, canDouble } = useViewMode();
  const tool = useViewer((s) => s.tool);
  const sidebar = useViewer((s) => s.sidebar);
  const thumbnails = useViewer((s) => s.thumbnails);
  const [help, setHelp] = useState(false);
  const openHelp = useCallback(() => setHelp(true), []);
  const mode = book.pageCount === 1 ? 'single' : bookMode;
  useShortcuts(mode, openHelp);

  useEffect(() => {
    const { title } = document;
    document.title = `${book.name} · Yaprak`;
    return () => {
      document.title = title;
    };
  }, [book]);

  return (
    <div className="viewer">
      <Toolbar book={book} mode={mode} canDouble={canDouble} openHelp={openHelp} />
      <div className="viewer-body">
        {sidebar && <Sidebar book={book} tab={sidebar} />}
        <main className="viewer-main">
          {tool && <AnnotationBar book={book} tool={tool} mode={mode} />}
          <FlipBook key={book.id} book={book} mode={mode} />
          {thumbnails && <ThumbnailStrip book={book} mode={mode} />}
        </main>
      </div>
      {help && <HelpDialog onClose={() => setHelp(false)} />}
    </div>
  );
}
