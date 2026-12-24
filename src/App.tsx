import { lazy, Suspense, useEffect } from 'react';
import { LibraryScreen } from './features/library/LibraryScreen';
import { useViewer } from './features/viewer/store';
import { useSettings } from './shared/settings';

const ViewerScreen = lazy(() => import('./features/viewer/ViewerScreen'));

export function App() {
  const status = useViewer((s) => s.status);
  const { theme, locale } = useSettings();

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.lang = locale;
    const desk = getComputedStyle(root).getPropertyValue('--desk').trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', desk);
  }, [theme, locale]);

  if (status.kind !== 'open') return <LibraryScreen />;
  return (
    <Suspense fallback={null}>
      <ViewerScreen key={status.book.id} book={status.book} />
    </Suspense>
  );
}
