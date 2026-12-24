import type { RenderQueue } from './renderQueue';

export interface PageSize {
  width: number;
  height: number;
}

export interface OutlineNode {
  title: string;
  /** Zero-based page index, or null when the destination cannot be resolved. */
  page: number | null;
  children: OutlineNode[];
}

/** A text run in display space: origin top-left, y grows downwards, unit = PDF point. */
export interface TextRun {
  text: string;
  x: number;
  /** Baseline position. */
  y: number;
  width: number;
  height: number;
  /** Spaces before this run, when the format knows them; otherwise derived from the gap. */
  spaces?: number;
}

export interface RenderRequest {
  /** Zero-based page index. */
  page: number;
  cssWidth: number;
  devicePixelRatio: number;
  priority: number;
  signal: AbortSignal;
}

/** What the reader needs from a book, whatever its file format is. */
export interface BookSource {
  readonly pageCount: number;
  /** Shared by pages and thumbnails, so visible pages always win over thumbnails. */
  readonly queue: RenderQueue;
  pageSize(page: number): Promise<PageSize>;
  /** The page size the book is laid out for; single pages may differ. */
  typicalPageSize(): Promise<PageSize>;
  /** Renders into a fresh canvas so callers can swap it in without a blank flash. */
  render(request: RenderRequest): Promise<HTMLCanvasElement>;
  textRuns(page: number): Promise<TextRun[]>;
  /** Fills `container` with positioned, selectable and screen-reader accessible text. */
  renderTextLayer(page: number, container: HTMLElement, signal: AbortSignal): Promise<void>;
  outline(): Promise<OutlineNode[]>;
  destroy(): Promise<void>;
}
