import { useT } from '../../shared/i18n';
import type { IconName } from '../../shared/ui/Icon';
import { IconButton } from '../../shared/ui/IconButton';
import type { ViewMode } from '../../shared/settings';
import { visiblePages } from '../viewer/layout';
import { useViewer, type OpenBook } from '../viewer/store';
import { changePage, redoAnnotation, undoAnnotation, usePens } from './annotations';
import { COLORS, PEN_WIDTHS, TOOLS, type Tool } from './types';

const LOOK: Record<Tool, { icon: IconName; key: string }> = {
  pen: { icon: 'pen', key: 'P' },
  highlight: { icon: 'highlight', key: 'H' },
  strike: { icon: 'strike', key: 'X' },
  eraser: { icon: 'eraser', key: 'E' },
};

export function AnnotationBar({
  book,
  tool,
  mode,
}: {
  book: OpenBook;
  tool: Tool;
  mode: ViewMode;
}) {
  const t = useT();
  const { colors, width } = usePens();
  const { page, annotations, undo, redo, storageFailed, setTool } = useViewer();
  const drawn = visiblePages(page, book.pageCount, mode).filter((p) => annotations[p]?.length);

  return (
    <div className="annotation-bar" role="toolbar" aria-label={t('annotate')}>
      <div className="toolbar-group">
        {TOOLS.map((id) => (
          <IconButton
            key={id}
            icon={LOOK[id].icon}
            label={t(`tool.${id}`)}
            shortcut={LOOK[id].key}
            pressed={id === tool}
            onClick={() => setTool(id)}
          />
        ))}
      </div>
      {tool !== 'eraser' && (
        <div className="toolbar-group" role="group" aria-label={t('color')}>
          {COLORS[tool].map((color) => (
            <button
              key={color}
              type="button"
              className="swatch"
              aria-label={t(`color.${color}`)}
              title={t(`color.${color}`)}
              aria-pressed={colors[tool] === color}
              onClick={() => usePens.setState({ colors: { ...colors, [tool]: color } })}
            >
              <span style={{ background: `var(--ann-${color})` }} />
            </button>
          ))}
        </div>
      )}
      {tool === 'pen' && (
        <div className="toolbar-group" role="group" aria-label={t('penWidth')}>
          {PEN_WIDTHS.map((value, i) => (
            <button
              key={value}
              type="button"
              className="swatch"
              aria-label={`${t('penWidth')} ${i + 1}`}
              aria-pressed={width === value}
              onClick={() => usePens.setState({ width: value })}
            >
              <span className="pen-dot" style={{ width: 4 + i * 5, height: 4 + i * 5 }} />
            </button>
          ))}
        </div>
      )}
      <div className="toolbar-group">
        <IconButton
          icon="undo"
          label={t('undo')}
          shortcut="Ctrl+Z"
          disabled={undo.length === 0}
          onClick={undoAnnotation}
        />
        <IconButton
          icon="redo"
          label={t('redo')}
          shortcut="Ctrl+Y"
          disabled={redo.length === 0}
          onClick={redoAnnotation}
        />
        <IconButton
          icon="trash"
          label={t('clearPage')}
          disabled={drawn.length === 0}
          onClick={() => drawn.forEach((p) => changePage(p, []))}
        />
      </div>
      <p className={storageFailed ? 'error-text' : 'panel-note'}>
        {t(storageFailed ? 'annotateUnsaved' : 'annotateNote')}
      </p>
      <button type="button" className="button" onClick={() => setTool(null)}>
        {t('done')}
      </button>
    </div>
  );
}
