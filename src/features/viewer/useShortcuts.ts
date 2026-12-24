import { useEffect } from 'react';
import { useSettings, type ViewMode } from '../../shared/settings';
import { redoAnnotation, undoAnnotation } from '../annotate/annotations';
import { stepPage, stepZoom } from './layout';
import { toggleBookmark } from './session';
import { currentBook, useViewer } from './store';

const isTyping = (target: EventTarget | null) =>
  target instanceof HTMLElement && target.closest('input, textarea, select') !== null;

export function useShortcuts(mode: ViewMode, openHelp: () => void): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const state = useViewer.getState();
      const settings = useSettings.getState();
      const book = currentBook(state);
      if (!book || event.defaultPrevented || document.querySelector('dialog[open]')) return;

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f') {
        event.preventDefault();
        state.set({ sidebar: 'search' });
        return;
      }
      const key = event.key.toLowerCase();
      if ((event.ctrlKey || event.metaKey) && !isTyping(event.target) && 'zy'.includes(key)) {
        event.preventDefault();
        if (key === 'y' || event.shiftKey) redoAnnotation();
        else undoAnnotation();
        return;
      }
      if (event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target)) return;

      const step = (direction: 1 | -1) =>
        state.goTo(stepPage(state.page, book.pageCount, mode, direction));
      const actions: Record<string, () => unknown> = {
        ArrowRight: () => step(1),
        ArrowLeft: () => step(-1),
        PageDown: () => step(1),
        PageUp: () => step(-1),
        Home: () => state.goTo(0),
        End: () => state.goTo(book.pageCount - 1),
        '+': () => state.setZoom(stepZoom(state.zoom, 1)),
        '=': () => state.setZoom(stepZoom(state.zoom, 1)),
        '-': () => state.setZoom(stepZoom(state.zoom, -1)),
        '0': () => state.setZoom(1),
        '/': () => state.set({ sidebar: 'search' }),
        '?': openHelp,
        b: () => toggleBookmark(),
        d: () => settings.set({ viewMode: settings.viewMode === 'double' ? 'single' : 'double' }),
        k: () => state.set({ thumbnails: !state.thumbnails }),
        s: () => settings.set({ sound: !settings.sound }),
        t: () => state.set({ selectMode: !state.selectMode, tool: null }),
        p: () => state.setTool(state.tool === 'pen' ? null : 'pen'),
        h: () => state.setTool(state.tool === 'highlight' ? null : 'highlight'),
        x: () => state.setTool(state.tool === 'strike' ? null : 'strike'),
        e: () => state.setTool(state.tool === 'eraser' ? null : 'eraser'),
        ...(state.tool && { Escape: () => state.setTool(null) }),
      };
      // Space must keep activating a focused button.
      if (event.key === ' ' && !(event.target as HTMLElement).closest('button, a')) {
        actions[' '] = () => step(event.shiftKey ? -1 : 1);
      }
      const action = actions[event.key] ?? actions[event.key.toLowerCase()];
      if (!action) return;
      event.preventDefault();
      action();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, openHelp]);
}
