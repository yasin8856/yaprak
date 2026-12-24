import { useT } from '../../shared/i18n';
import { useSettings, type ViewMode } from '../../shared/settings';
import { IconButton } from '../../shared/ui/IconButton';
import { Preferences } from '../../shared/ui/Preferences';
import { MAX_ZOOM, MIN_ZOOM, stepZoom, visiblePages } from './layout';
import { PageControl } from './PageControl';
import { closeBook, toggleBookmark } from './session';
import { useViewer, type OpenBook } from './store';

interface Props {
  book: OpenBook;
  mode: ViewMode;
  canDouble: boolean;
  openHelp: () => void;
}

export function Toolbar({ book, mode, canDouble, openHelp }: Props) {
  const t = useT();
  const { zoom, selectMode, tool, setTool, sidebar, thumbnails, page, bookmarks, set, setZoom } =
    useViewer();
  const { sound, set: setSettings } = useSettings();
  const onScreen = visiblePages(page, book.pageCount, mode);
  const marked = bookmarks.find((mark) => onScreen.includes(mark.page));

  return (
    <header className="toolbar" role="toolbar" aria-label={t('toolbar')}>
      <div className="toolbar-group toolbar-start">
        <IconButton icon="back" label={t('back')} onClick={closeBook} />
        <IconButton
          icon="panel"
          label={t('sidebar')}
          pressed={sidebar !== null}
          onClick={() => set({ sidebar: sidebar ? null : 'outline' })}
        />
        <h1 className="book-title" title={book.name}>
          {book.name.replace(/\.(pdf|epub)$/i, '')}
        </h1>
      </div>

      <PageControl pageCount={book.pageCount} mode={mode} />

      <div className="toolbar-group toolbar-end">
        <div className="toolbar-group">
          <IconButton
            icon="bookmark"
            label={marked ? t('removeBookmark') : t('addBookmark')}
            shortcut="B"
            pressed={marked !== undefined}
            onClick={() => toggleBookmark(marked?.page)}
          />
          <IconButton
            icon="search"
            label={t('search')}
            shortcut="/"
            onClick={() => set({ sidebar: 'search' })}
          />
          <IconButton
            icon="pen"
            label={t('annotate')}
            shortcut="P"
            pressed={tool !== null}
            onClick={() => setTool(tool ? null : 'pen')}
          />
        </div>
        <div className="toolbar-group">
          <IconButton
            icon="zoomOut"
            label={t('zoomOut')}
            shortcut="-"
            disabled={zoom <= MIN_ZOOM}
            onClick={() => setZoom(stepZoom(zoom, -1))}
          />
          <button
            type="button"
            className="zoom-value"
            aria-label={`${t('zoomReset')} (%${Math.round(zoom * 100)})`}
            title={`${t('zoomReset')} (0)`}
            onClick={() => setZoom(1)}
          >
            %{Math.round(zoom * 100)}
          </button>
          <IconButton
            icon="zoomIn"
            label={t('zoomIn')}
            shortcut="+"
            disabled={zoom >= MAX_ZOOM}
            onClick={() => setZoom(stepZoom(zoom, 1))}
          />
        </div>
        <div className="toolbar-group">
          <IconButton
            icon={mode === 'double' ? 'double' : 'single'}
            label={
              !canDouble
                ? t('doubleNeedsWidth')
                : mode === 'double'
                  ? t('doublePage')
                  : t('singlePage')
            }
            shortcut="D"
            disabled={!canDouble}
            onClick={() => setSettings({ viewMode: mode === 'double' ? 'single' : 'double' })}
          />
          <IconButton
            icon="select"
            label={t('selectText')}
            shortcut="T"
            pressed={selectMode}
            onClick={() => set({ selectMode: !selectMode, tool: null })}
          />
          <IconButton
            icon="thumbs"
            label={t('thumbnails')}
            shortcut="K"
            pressed={thumbnails}
            onClick={() => set({ thumbnails: !thumbnails })}
          />
          <IconButton
            icon={sound ? 'soundOn' : 'soundOff'}
            label={sound ? t('soundOn') : t('soundOff')}
            shortcut="S"
            onClick={() => setSettings({ sound: !sound })}
          />
          <IconButton icon="help" label={t('help')} shortcut="?" onClick={openHelp} />
        </div>
        <Preferences />
      </div>
    </header>
  );
}
