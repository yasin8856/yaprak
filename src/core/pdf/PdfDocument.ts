import * as pdfjs from 'pdfjs-dist';
import type { PDFDocumentLoadingTask, PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { releaseCanvas, renderScale } from '../book/canvas';
import { toBookError } from '../book/errors';
import { documentOptions, startWorkers } from './runtime';
import { RenderQueue } from '../book/renderQueue';
import { toTextRun } from './textRuns';
import type { BookSource, OutlineNode, PageSize, RenderRequest, TextRun } from '../book/types';

type RawOutline = Awaited<ReturnType<PDFDocumentProxy['getOutline']>>;

/** Framework-free facade over pdf.js. Page indices are zero-based everywhere in the app. */
export class PdfDocument implements BookSource {
  readonly pageCount: number;
  /** Shared by pages and thumbnails, so visible pages always win over thumbnails. */
  readonly queue = new RenderQueue(1);

  private readonly task: PDFDocumentLoadingTask;
  private readonly proxy: PDFDocumentProxy;
  private readonly stopWorkers: () => void;

  private constructor(
    task: PDFDocumentLoadingTask,
    proxy: PDFDocumentProxy,
    stopWorkers: () => void,
  ) {
    this.stopWorkers = stopWorkers;
    this.task = task;
    this.proxy = proxy;
    this.pageCount = proxy.numPages;
  }

  static async open(file: Blob, password?: string): Promise<PdfDocument> {
    // pdf.js transfers the buffer to its worker, so the main thread keeps no copy.
    const data = new Uint8Array(await file.arrayBuffer());
    const stopWorkers = startWorkers();
    const task = pdfjs.getDocument({ data, password, ...documentOptions });
    try {
      return new PdfDocument(task, await task.promise, stopWorkers);
    } catch (error) {
      void task.destroy().finally(stopWorkers);
      throw toBookError(error);
    }
  }

  async pageSize(page: number): Promise<PageSize> {
    const { width, height } = (await this.getPage(page)).getViewport({ scale: 1 });
    return { width, height };
  }

  /** The most common size among the first pages; covers are often a different format. */
  async typicalPageSize(): Promise<PageSize> {
    const sizes = await Promise.all(
      Array.from({ length: Math.min(5, this.pageCount) }, (_, i) => this.pageSize(i)),
    );
    const key = (s: PageSize) => `${Math.round(s.width)}x${Math.round(s.height)}`;
    const votes = Map.groupBy(sizes, key);
    return [...votes.values()].sort((a, b) => b.length - a.length)[0][0];
  }

  /** Renders into a fresh canvas so callers can swap it in without a blank flash. */
  render(request: RenderRequest): Promise<HTMLCanvasElement> {
    const { signal } = request;
    return this.queue.add(request.priority, signal, async () => {
      const page = await this.getPage(request.page);
      signal.throwIfAborted();
      const scale = renderScale(
        page.getViewport({ scale: 1 }),
        request.cssWidth,
        request.devicePixelRatio,
      );
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const task = page.render({ canvas, viewport });
      const cancel = () => task.cancel();
      signal.addEventListener('abort', cancel, { once: true });
      try {
        await task.promise;
        return canvas;
      } catch (error) {
        releaseCanvas(canvas);
        throw error;
      } finally {
        signal.removeEventListener('abort', cancel);
        // Drops the operator list; re-parsing a page is cheap, keeping 500 of them is not.
        page.cleanup();
      }
    });
  }

  async textRuns(page: number): Promise<TextRun[]> {
    const proxy = await this.getPage(page);
    const { transform } = proxy.getViewport({ scale: 1 });
    const content = await proxy.getTextContent();
    const runs = content.items.flatMap((item) => {
      const run = 'str' in item ? toTextRun(item, transform) : null;
      return run ? [run] : [];
    });
    proxy.cleanup();
    return runs;
  }

  /** Fills `container` with positioned, selectable and screen-reader accessible text. */
  async renderTextLayer(page: number, container: HTMLElement, signal: AbortSignal): Promise<void> {
    const proxy = await this.getPage(page);
    const textContentSource = await proxy.getTextContent();
    if (signal.aborted) return;
    const layer = new pdfjs.TextLayer({
      textContentSource,
      container,
      viewport: proxy.getViewport({ scale: 1 }),
    });
    signal.addEventListener('abort', () => layer.cancel(), { once: true });
    await layer.render();
  }

  async outline(): Promise<OutlineNode[]> {
    return this.resolveOutline(await this.proxy.getOutline());
  }

  destroy(): Promise<void> {
    return this.task.destroy().finally(this.stopWorkers);
  }

  private getPage(page: number): Promise<PDFPageProxy> {
    return this.proxy.getPage(page + 1);
  }

  private resolveOutline(items: RawOutline | undefined): Promise<OutlineNode[]> {
    return Promise.all(
      (items ?? []).map(async (item) => ({
        title: item.title.trim(),
        page: await this.resolveDestination(item.dest),
        children: await this.resolveOutline(item.items as RawOutline),
      })),
    );
  }

  private async resolveDestination(dest: string | unknown[] | null): Promise<number | null> {
    try {
      const explicit = typeof dest === 'string' ? await this.proxy.getDestination(dest) : dest;
      const target = explicit?.[0];
      if (typeof target === 'number') return target;
      if (!target) return null;
      return await this.proxy.getPageIndex(
        target as Parameters<PDFDocumentProxy['getPageIndex']>[0],
      );
    } catch {
      return null; // Broken bookmarks are common; keep the title, disable the link.
    }
  }
}
