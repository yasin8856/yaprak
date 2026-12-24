import { create } from 'zustand';
import { deleteAnnotations, putAnnotations } from '../library/db';
import { quietly } from '../library/quietly';
import { currentBook, useViewer } from '../viewer/store';
import { COLORS, PEN_WIDTHS, type Annotation, type Color, type DrawingTool } from './types';

/** The chosen pen settings; kept for the session, independent of the open book. */
export const usePens = create<{ colors: Record<DrawingTool, Color>; width: number }>()(() => ({
  colors: { pen: COLORS.pen[0], highlight: COLORS.highlight[0], strike: COLORS.strike[0] },
  width: PEN_WIDTHS[1],
}));

/** Writes one page. The PDF file itself is stored separately and never touched. */
function apply(page: number, items: Annotation[]): void {
  const { annotations, set } = useViewer.getState();
  const book = currentBook(useViewer.getState());
  if (!book) return;
  set({ annotations: { ...annotations, [page]: items } });
  void quietly(
    items.length
      ? putAnnotations({ bookId: book.id, page, items })
      : deleteAnnotations(book.id, page),
  );
}

export function changePage(page: number, after: Annotation[]): void {
  const { annotations, undo, set } = useViewer.getState();
  const before = annotations[page] ?? [];
  set({ undo: [...undo, { page, before, after }], redo: [] });
  apply(page, after);
}

export function undoAnnotation(): void {
  const { undo, redo, set, goTo } = useViewer.getState();
  const change = undo.at(-1);
  if (!change) return;
  set({ undo: undo.slice(0, -1), redo: [...redo, change] });
  apply(change.page, change.before);
  goTo(change.page);
}

export function redoAnnotation(): void {
  const { undo, redo, set, goTo } = useViewer.getState();
  const change = redo.at(-1);
  if (!change) return;
  set({ redo: redo.slice(0, -1), undo: [...undo, change] });
  apply(change.page, change.after);
  goTo(change.page);
}
