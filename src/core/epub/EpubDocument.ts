import { renderScale } from '../book/canvas';
import { BookError } from '../book/errors';
import { RenderQueue } from '../book/renderQueue';
import type { BookSource, OutlineNode, PageSize, RenderRequest, TextRun } from '../book/types';
import { COLUMN_GAP, extractPages, type Mark, type PageFormat, type Word } from './extract';
import { assertNoDrm, readPackage, resolvePath, type EpubPackage, type TocEntry } from './package';
import { paintPage, type Pictures } from './paint';
import { chapterStyles, FONT_FACE, parseChapter, rewriteCss, sanitizeBody } from './sanitize';
import { ZipReader } from './zip';

interface Chapter {
  path: string;
  firstPage: number;
  pageCount: number;
}

/** Drawing instructions are small, but a long book should not keep all of them. */
const CACHED_CHAPTERS = 12;
const LOAD_TIMEOUT_MS = 8000;

/**
 * An EPUB cut into fixed pages. The browser lays out each chapter in a hidden frame whose
 * columns have page size; the result is read back as drawing instructions and painted to
 * canvases. From there on a page behaves exactly like a PDF page.
 */
export class EpubDocument implements BookSource {
  readonly queue = new RenderQueue(1);
  private readonly zip: ZipReader;
  private readonly info: EpubPackage;
  private readonly format: PageFormat;
  private readonly frame: HTMLIFrameElement;
  private readonly urls = new Map<string, string>();
  private readonly chapters: Chapter[] = [];
  private readonly cache = new Map<number, Mark[][]>();
  /** Pages of `path#fragment` targets that the table of contents points at. */
  private readonly targets = new Map<string, number>();
  /** The frame can hold one chapter at a time. */
  private layoutLock: Promise<unknown> = Promise.resolve();

  private constructor(zip: ZipReader, info: EpubPackage, format: PageFormat) {
    this.zip = zip;
    this.info = info;
    this.format = format;
    this.frame = document.createElement('iframe');
    // No allow-scripts: nothing in a book can ever execute.
    this.frame.setAttribute('sandbox', 'allow-same-origin');
    this.frame.setAttribute('aria-hidden', 'true');
    this.frame.tabIndex = -1;
    this.frame.style.cssText = `position:fixed;left:-20000px;top:0;border:0;visibility:hidden;width:${format.width}px;height:${format.height}px`;
  }

  static async open(file: Blob, format: PageFormat): Promise<EpubDocument> {
    const zip = await ZipReader.open(file);
    await assertNoDrm(zip);
    const book = new EpubDocument(zip, await readPackage(zip), format);
    try {
      await book.prepare();
      if (book.pageCount === 0) throw new BookError('corrupt');
      return book;
    } catch (error) {
      await book.destroy();
      throw error;
    }
  }

  get pageCount(): number {
    const last = this.chapters.at(-1);
    return last ? last.firstPage + last.pageCount : 0;
  }

  async pageSize(): Promise<PageSize> {
    return { width: this.format.width, height: this.format.height };
  }

  typicalPageSize(): Promise<PageSize> {
    return this.pageSize();
  }

  render({ page, cssWidth, devicePixelRatio, priority, signal }: RenderRequest) {
    return this.queue.add(priority, signal, async () => {
      const marks = await this.marks(page);
      const pictures = await this.loadPictures(marks);
      const fonts = new Set(marks.flatMap((mark) => (mark.kind === 'word' ? [mark.font] : [])));
      await Promise.all([...fonts].map((font) => this.doc.fonts.load(font).catch(() => [])));
      signal.throwIfAborted();

      const { width, height } = this.format;
      const scale = renderScale(this.format, cssWidth, devicePixelRatio);
      // Embedded fonts only exist in the frame's document, so painting happens there.
      const scratch = this.doc.createElement('canvas');
      const canvas = document.createElement('canvas');
      canvas.width = scratch.width = Math.max(1, Math.floor(width * scale));
      canvas.height = scratch.height = Math.max(1, Math.floor(height * scale));
      const ctx = scratch.getContext('2d');
      const output = canvas.getContext('2d');
      if (!ctx || !output) throw new BookError('unknown');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, scratch.width, scratch.height);
      ctx.scale(scale, scale);
      paintPage(ctx, marks, pictures);
      output.drawImage(scratch, 0, 0);
      scratch.width = scratch.height = 0;
      return canvas;
    });
  }

  async textRuns(page: number): Promise<TextRun[]> {
    return (await this.words(page)).map((word) => ({
      text: word.text,
      x: word.x,
      y: word.y + word.height * 0.8,
      width: word.width,
      height: word.height * 0.85,
      spaces: word.spaces,
    }));
  }

  async renderTextLayer(page: number, container: HTMLElement, signal: AbortSignal): Promise<void> {
    const words = await this.words(page);
    if (signal.aborted) return;
    const { width, height } = this.format;
    container.append(
      ...words.map((word) => {
        const span = document.createElement('span');
        span.textContent = `${word.text} `;
        span.style.left = `${(word.x / width) * 100}%`;
        span.style.top = `${(word.y / height) * 100}%`;
        span.style.setProperty('--font-height', `${word.height * 0.85}px`);
        return span;
      }),
    );
  }

  async outline(): Promise<OutlineNode[]> {
    const convert = (entries: TocEntry[]): OutlineNode[] =>
      entries.map(({ title, path, fragment, children }) => ({
        title,
        page:
          this.targets.get(`${path}#${fragment}`) ??
          this.chapters.find((chapter) => chapter.path === path)?.firstPage ??
          null,
        children: convert(children),
      }));
    return convert(this.info.toc);
  }

  async destroy(): Promise<void> {
    this.frame.remove();
    this.cache.clear();
    for (const url of this.urls.values()) URL.revokeObjectURL(url);
    this.urls.clear();
  }

  private get doc(): Document {
    const { contentDocument } = this.frame;
    if (!contentDocument) throw new DOMException('Book closed', 'AbortError');
    return contentDocument;
  }

  /** Lays out every chapter once to learn how many pages it needs. */
  private async prepare(): Promise<void> {
    document.body.append(this.frame);
    this.doc.open();
    // The doctype matters: quirks mode would change the layout.
    this.doc.write('<!doctype html><html><head></head><body></body></html>');
    this.doc.close();

    const wanted = new Map<string, Set<string>>();
    const collect = (entries: TocEntry[]) => {
      for (const { path, fragment, children } of entries) {
        if (path && fragment) wanted.set(path, (wanted.get(path) ?? new Set()).add(fragment));
        collect(children);
      }
    };
    collect(this.info.toc);

    // Fonts are shared by all chapters and must outlive the chapter that is being laid out.
    const faces = await Promise.all(
      this.info.styles.map(async (path) => {
        const rules = (await this.zip.text(path)).match(FONT_FACE) ?? [];
        return this.localizeCss(rules.join('\n'), path);
      }),
    );
    const fonts = this.doc.createElement('style');
    fonts.textContent = faces.join('\n');
    this.doc.head.append(fonts);

    let firstPage = 0;
    for (const path of this.info.spine) {
      if (!this.zip.has(path)) continue;
      const body = await this.layOut(path);
      const hasContent = body.textContent?.trim() !== '' || body.querySelector('img, svg, hr');
      if (!hasContent) continue;
      const end = body.lastElementChild as Element;
      const pageCount = this.columnOf(end) + 1;
      for (const fragment of wanted.get(path) ?? []) {
        const target = this.doc.getElementById(fragment);
        const column = target ? this.columnOf(target) : 0;
        this.targets.set(`${path}#${fragment}`, firstPage + Math.min(column, pageCount - 1));
      }
      this.chapters.push({ path, firstPage, pageCount });
      firstPage += pageCount;
    }
  }

  private columnOf(element: Element): number {
    const left = element.getBoundingClientRect().left - this.doc.body.getBoundingClientRect().left;
    return Math.max(0, Math.floor((left + 1) / (this.columnWidth + COLUMN_GAP)));
  }

  private get columnWidth(): number {
    return this.format.width - 2 * this.format.margin;
  }

  private async words(page: number): Promise<Word[]> {
    return (await this.marks(page)).filter((mark) => mark.kind === 'word');
  }

  private marks(page: number): Promise<Mark[]> {
    const index = this.chapters.findLastIndex((chapter) => chapter.firstPage <= page);
    const { path, firstPage, pageCount } = this.chapters[index];
    const task = this.layoutLock.then(async () => {
      let pages = this.cache.get(index);
      if (!pages) {
        const body = await this.layOut(path);
        pages = extractPages(body, pageCount, this.format, this.info.language);
      }
      this.cache.delete(index);
      this.cache.set(index, pages); // Re-inserting keeps the map in least-recently-used order.
      if (this.cache.size > CACHED_CHAPTERS) {
        this.cache.delete(this.cache.keys().next().value as number);
      }
      return pages[page - firstPage] ?? [];
    });
    this.layoutLock = task.catch(() => undefined);
    return task;
  }

  /** Puts a chapter into the frame and waits until fonts and images have their final size. */
  private async layOut(path: string): Promise<HTMLElement> {
    const chapter = parseChapter(await this.zip.text(path));
    const styles: string[] = [];
    for (const style of chapterStyles(chapter)) {
      if ('css' in style) {
        styles.push(await this.localizeCss(style.css, path));
        continue;
      }
      const target = resolvePath(style.href, path)?.path;
      if (target && this.zip.has(target)) {
        styles.push(await this.localizeCss(await this.zip.text(target), target));
      }
    }

    const source = chapter.querySelector('body') ?? chapter.documentElement;
    sanitizeBody(source);
    for (const element of [source, ...source.querySelectorAll('[style]')]) {
      const css = element.getAttribute('style');
      if (css) element.setAttribute('style', await this.localizeCss(css, path));
    }
    for (const image of source.querySelectorAll('img')) {
      const target = resolvePath(image.getAttribute('src') ?? '', path)?.path;
      const url = target ? await this.url(target) : null;
      if (url) image.setAttribute('src', url);
      else image.remove();
    }

    const { doc } = this;
    for (const old of doc.head.querySelectorAll('style[data-chapter]')) old.remove();
    const root = doc.documentElement;
    root.lang = chapter.documentElement.getAttribute('lang') || this.info.language;
    const [before, after] = this.baseCss();
    for (const css of [before, ...styles, after]) {
      const element = doc.createElement('style');
      element.dataset.chapter = '';
      element.textContent = css.replace(FONT_FACE, '');
      doc.head.append(element);
    }
    const { body } = doc;
    body.className = source.getAttribute('class') ?? '';
    body.id = source.getAttribute('id') ?? '';
    body.replaceChildren(...[...source.childNodes].map((node) => doc.importNode(node, true)));
    addListMarkers(body);
    const end = doc.createElement('div');
    end.style.cssText = 'height:0;margin:0;padding:0;clear:both';
    body.append(end);

    await settle([...body.querySelectorAll('img')], doc);
    return body;
  }

  private baseCss(): [before: string, after: string] {
    const { height, margin, fontSize } = this.format;
    const pageHeight = height - 2 * margin;
    return [
      `body { font-family: Georgia, 'Iowan Old Style', 'Noto Serif', serif; line-height: 1.5; color: #1a1a1a }
       a { color: inherit }
       pre, code { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: .85em }`,
      `html { margin: 0 !important; padding: 0 !important; font-size: ${fontSize}px !important }
       body { margin: 0 !important; padding: 0 !important; border: 0 !important; box-sizing: content-box !important;
         width: ${this.columnWidth}px !important; min-width: 0 !important; max-width: none !important;
         height: ${pageHeight}px !important; min-height: 0 !important; max-height: none !important;
         display: block !important; position: static !important; float: none !important; overflow: visible !important;
         font-size: 1rem !important; columns: ${this.columnWidth}px auto !important;
         column-gap: ${COLUMN_GAP}px !important; column-fill: auto !important; overflow-wrap: break-word }
       * { hyphens: manual !important; animation: none !important; transition: none !important }
       img, svg { max-width: 100% !important; max-height: ${pageHeight - 2}px !important; object-fit: contain; break-inside: avoid }
       pre { white-space: pre-wrap !important; overflow-wrap: anywhere }
       h1, h2, h3, h4, h5, h6 { break-after: avoid; break-inside: avoid }`,
    ];
  }

  private async localizeCss(css: string, from: string): Promise<string> {
    const urls = new Map<string, string | null>();
    rewriteCss(css, (href) => {
      urls.set(href, null);
      return null;
    });
    for (const href of urls.keys()) {
      const path = resolvePath(href, from)?.path;
      if (path) urls.set(href, await this.url(path));
    }
    return rewriteCss(css, (href) => urls.get(href) ?? null);
  }

  /** Blob URL of a file inside the book. */
  private async url(path: string): Promise<string | null> {
    const known = this.urls.get(path);
    if (known) return known;
    if (!this.zip.has(path)) return null;
    const data = await this.zip.bytes(path);
    const url = URL.createObjectURL(new Blob([data], { type: this.info.types.get(path) ?? '' }));
    this.urls.set(path, url);
    return url;
  }

  private async loadPictures(marks: Mark[]): Promise<Pictures> {
    const pictures: Pictures = new Map();
    await Promise.all(
      marks.map(async (mark) => {
        if (mark.kind !== 'image') return;
        const image = new Image();
        image.src = mark.src;
        pictures.set(
          mark.src,
          await image.decode().then(
            () => image,
            () => null,
          ),
        );
      }),
    );
    return pictures;
  }
}

/** Markers are not part of the DOM and could not be read back, so they become real text. */
function addListMarkers(body: HTMLElement): void {
  const view = body.ownerDocument.defaultView as Window;
  const bullets: Record<string, string> = { disc: '•', circle: '◦', square: '▪' };
  const items = [...body.querySelectorAll<HTMLElement>('li')].map((item) => {
    const type = view.getComputedStyle(item).listStyleType;
    if (type === 'none') return null;
    const siblings = [...(item.parentElement?.children ?? [])].filter((e) => e.localName === 'li');
    const start = Number(item.parentElement?.getAttribute('start') ?? 1) || 1;
    const ordinal = start + siblings.indexOf(item);
    const label = type.endsWith('alpha')
      ? String.fromCharCode(96 + (((ordinal - 1) % 26) + 1))
      : ordinal;
    return { item, text: bullets[type] ?? `${label}.` };
  });
  for (const entry of items) {
    if (!entry) continue;
    entry.item.style.setProperty('list-style', 'none', 'important');
    const marker = body.ownerDocument.createElement('span');
    marker.textContent = entry.text;
    marker.style.cssText =
      'display:inline-block;width:1.6em;margin-left:-1.6em;text-indent:0;white-space:nowrap';
    // Inside the first block child, otherwise the marker would get a line of its own.
    const first = entry.item.firstElementChild;
    const host = first && /^(p|div)$/.test(first.localName) ? first : entry.item;
    // A first-line indent meant for prose would push the marker to the right.
    (host as HTMLElement).style.setProperty('text-indent', '0', 'important');
    host.prepend(marker);
  }
}

/** Broken resources must not block a book forever, hence the timeout. */
async function settle(images: HTMLImageElement[], doc: Document): Promise<void> {
  const loaded = images.map((image) =>
    image.complete
      ? undefined
      : new Promise((resolve) => {
          image.addEventListener('load', resolve, { once: true });
          image.addEventListener('error', resolve, { once: true });
        }),
  );
  // Reading a layout property starts the font downloads that `fonts.ready` waits for.
  void doc.body.offsetHeight;
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    Promise.all([...loaded, doc.fonts.ready]),
    new Promise((resolve) => (timer = setTimeout(resolve, LOAD_TIMEOUT_MS))),
  ]);
  clearTimeout(timer);
}
