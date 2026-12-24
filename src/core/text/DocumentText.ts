import type { TextRun } from '../book/types';
import { buildPageText, textRange, type PageText, type Point, type Rect } from './lines';
import { searchPages, type SearchResult } from './search';

/** All text of one book. Pure and synchronous; the worker is only a thin shell around it. */
export class DocumentText {
  private readonly pages: (PageText | undefined)[] = [];

  addPage(page: number, runs: TextRun[]): void {
    this.pages[page] = buildPageText(runs);
  }

  /** False for scans, which consist of images only. */
  hasText(): boolean {
    return this.pages.some((page) => page !== undefined && page.lines.length > 0);
  }

  search(query: string): SearchResult {
    return searchPages(this.pages, query);
  }

  textRange(page: number, from: Point, to: Point): Rect[] | null {
    const content = this.pages[page];
    return content ? textRange(content, from, to) : null;
  }
}
