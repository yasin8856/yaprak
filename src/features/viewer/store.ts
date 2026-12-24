import { create } from 'zustand';
import type { BookErrorCode } from '../../core/book/errors';
import type { BookSource, OutlineNode, PageSize } from '../../core/book/types';
import type { TextClient } from '../../core/text/TextClient';
import type { SearchHit } from '../../core/text/search';
import type { Annotation, Tool } from '../annotate/types';
import type { Bookmark } from '../library/db';
import { clampPage, MAX_ZOOM, MIN_ZOOM } from './layout';

export type SidebarTab = 'outline' | 'bookmarks' | 'search';

export interface OpenBook {
  id: string;
  name: string;
  source: BookSource;
  text: TextClient;
  pageCount: number;
  pageSize: PageSize;
}

export type Status =
  | { kind: 'closed' }
  | { kind: 'opening'; name: string }
  | { kind: 'password'; name: string; wrong: boolean }
  | { kind: 'error'; code: BookErrorCode }
  | { kind: 'open'; book: OpenBook };

export interface SearchState {
  query: string;
  hits: SearchHit[];
  truncated: boolean;
  active: number;
}

export interface AnnotationChange {
  page: number;
  before: Annotation[];
  after: Annotation[];
}

/** Everything that belongs to one opened book; reset as a unit when another one opens. */
const freshBookState = {
  page: 0,
  zoom: 1,
  selectMode: false,
  tool: null as Tool | null,
  annotations: {} as Record<number, Annotation[]>,
  undo: [] as AnnotationChange[],
  redo: [] as AnnotationChange[],
  outline: [] as OutlineNode[],
  bookmarks: [] as Bookmark[],
  indexedPages: 0,
  /** Known once every page is indexed. */
  hasText: null as boolean | null,
  search: { query: '', hits: [], truncated: false, active: 0 } as SearchState,
};

type BookState = typeof freshBookState;

interface ViewerState extends BookState {
  status: Status;
  sidebar: SidebarTab | null;
  thumbnails: boolean;
  /** True once saving failed, so the reader learns that drawings will not survive. */
  storageFailed: boolean;
  set: (
    patch: Partial<BookState & Pick<ViewerState, 'sidebar' | 'thumbnails' | 'storageFailed'>>,
  ) => void;
  setTool: (tool: Tool | null) => void;
  setStatus: (status: Status) => void;
  goTo: (page: number) => void;
  setZoom: (zoom: number) => void;
}

export const useViewer = create<ViewerState>()((set) => ({
  ...freshBookState,
  status: { kind: 'closed' },
  sidebar: null,
  thumbnails: false,
  storageFailed: false,
  set,
  // Drawing and selecting text both claim the drag gesture.
  setTool: (tool) => set(tool ? { tool, selectMode: false } : { tool }),
  setStatus: (status) => set({ status, ...freshBookState }),
  goTo: (page) =>
    set(({ status }) =>
      status.kind === 'open' ? { page: clampPage(page, status.book.pageCount) } : {},
    ),
  setZoom: (zoom) => set({ zoom: Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom)) }),
}));

export const currentBook = (state: ViewerState): OpenBook | null =>
  state.status.kind === 'open' ? state.status.book : null;
