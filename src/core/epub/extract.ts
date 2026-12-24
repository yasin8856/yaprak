import type { PageSize } from '../book/types';

export interface PageFormat extends PageSize {
  margin: number;
  fontSize: number;
}

/** Fixed page formats. Text sizes are chosen for reading without zoom on that device. */
export const FORMATS = {
  book: { width: 440, height: 660, margin: 46, fontSize: 16 },
  phone: { width: 360, height: 600, margin: 26, fontSize: 18 },
} as const satisfies Record<string, PageFormat>;
export type FormatName = keyof typeof FORMATS;

export const COLUMN_GAP = 40;

interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Word extends Area {
  kind: 'word';
  text: string;
  /** Spaces in the source before this word; undefined at the start of a line. */
  spaces: number;
  font: string;
  color: string;
  letterSpacing: string;
  underline: boolean;
}

interface Box extends Area {
  kind: 'box';
  background: string | null;
  /** Top, right, bottom, left. */
  borders: ({ width: number; color: string } | null)[];
}

interface Picture extends Area {
  kind: 'image';
  src: string;
}

/** Drawing instructions in page units; pages are painted from these at any resolution. */
export type Mark = Word | Box | Picture;

const TRANSPARENT = /^(transparent|rgba\(.*, 0\))$/;
const SIDES = ['Top', 'Right', 'Bottom', 'Left'] as const;

function boxOf(style: CSSStyleDeclaration): Pick<Box, 'background' | 'borders'> | null {
  const background = TRANSPARENT.test(style.backgroundColor) ? null : style.backgroundColor;
  const borders = SIDES.map((side) => {
    const width = parseFloat(style[`border${side}Width`]);
    const color = style[`border${side}Color`];
    const visible = !['none', 'hidden'].includes(style[`border${side}Style`]);
    return width > 0 && visible && !TRANSPARENT.test(color) ? { width, color } : null;
  });
  return background || borders.some(Boolean) ? { background, borders } : null;
}

const CASES: Record<string, (text: string, language: string) => string> = {
  uppercase: (text, language) => text.toLocaleUpperCase(language),
  lowercase: (text, language) => text.toLocaleLowerCase(language),
  capitalize: (text, language) => text.replace(/\p{L}/u, (c) => c.toLocaleUpperCase(language)),
};

function isUnderlined(element: Element, view: Window): boolean {
  // Decorations are painted by the declaring ancestor and not inherited by its children.
  for (let e: Element | null = element; e; e = e.parentElement) {
    const style = view.getComputedStyle(e);
    if (style.textDecorationLine.includes('underline')) return true;
    if (!style.display.startsWith('inline')) return false;
  }
  return false;
}

/**
 * Reads the finished layout of a chapter. The body is a multi-column container whose
 * columns are the pages, so the horizontal position of a rectangle tells its page.
 */
export function extractPages(
  body: HTMLElement,
  count: number,
  format: PageFormat,
  language: string,
) {
  const view = body.ownerDocument.defaultView as Window;
  const pages: Mark[][] = Array.from({ length: count }, () => []);
  const origin = body.getBoundingClientRect();
  const stride = format.width - 2 * format.margin + COLUMN_GAP;

  const place = (rect: DOMRect): { page: Mark[]; area: Area } | null => {
    if (rect.width === 0 && rect.height === 0) return null;
    const left = rect.left - origin.left;
    const index = Math.floor((left + 1) / stride);
    const page = pages[index];
    if (!page) return null;
    const x = left - index * stride + format.margin;
    const y = rect.top - origin.top + format.margin;
    return { page, area: { x, y, width: rect.width, height: rect.height } };
  };

  const range = body.ownerDocument.createRange();
  let spaces = 0;

  const readText = (node: Text) => {
    const parent = node.parentElement as Element;
    const style = view.getComputedStyle(parent);
    if (style.visibility === 'hidden') return;
    const preformatted = style.whiteSpace.startsWith('pre');
    const common = {
      kind: 'word' as const,
      font: `${style.fontStyle} ${style.fontVariantCaps === 'small-caps' ? 'small-caps ' : ''}${style.fontWeight} ${style.fontSize} ${style.fontFamily}`,
      color: style.color,
      letterSpacing: style.letterSpacing === 'normal' ? '0px' : style.letterSpacing,
      underline: isUnderlined(parent, view),
    };
    const transform = CASES[style.textTransform];
    const add = (raw: string, rect: DOMRect) => {
      const target = place(rect);
      // A soft hyphen only shows where the line actually broke at it.
      const visible = raw.replace(/\u00ad$/, '-').replaceAll('\u00ad', '');
      const text = transform ? transform(visible, language) : visible;
      target?.page.push({ ...common, ...target.area, text, spaces });
      spaces = 0;
    };

    const source = node.data;
    let last = 0;
    for (const match of source.matchAll(/[^ \t\r\n\f]+/g)) {
      const gap = match.index - last;
      if (gap > 0) spaces = preformatted ? gap : 1;
      last = match.index + match[0].length;
      range.setStart(node, match.index);
      range.setEnd(node, last);
      const rects = range.getClientRects();
      if (rects.length === 0) continue;
      if (rects.length === 1) {
        add(match[0], rects[0]);
        continue;
      }
      // The word is broken across lines (long URLs, languages without spaces).
      let start = match.index;
      let previous: DOMRect | null = null;
      for (let i = match.index; i <= last; i++) {
        let rect: DOMRect | null = null;
        if (i < last) {
          range.setStart(node, i);
          range.setEnd(node, i + 1);
          rect = range.getBoundingClientRect();
        }
        const newLine =
          previous && rect && (rect.top > previous.top + 2 || rect.left < previous.left - 2);
        if (i === last || newLine) {
          range.setStart(node, start);
          range.setEnd(node, i);
          add(source.slice(start, i), range.getBoundingClientRect());
          start = i;
        }
        previous = rect;
      }
    }
    if (last < source.length) spaces = preformatted ? source.length - last : 1;
  };

  const readElement = (element: Element) => {
    const style = view.getComputedStyle(element);
    if (style.visibility === 'hidden') return;
    if (!style.display.startsWith('inline')) spaces = 0;
    const box = boxOf(style);
    if (box) {
      for (const rect of element.getClientRects()) {
        const target = place(rect);
        target?.page.push({ kind: 'box', ...target.area, ...box });
      }
    }
    if (element.localName === 'img') {
      const target = place(element.getBoundingClientRect());
      const src = element.getAttribute('src');
      if (src) target?.page.push({ kind: 'image', ...target.area, src });
    }
  };

  const walker = body.ownerDocument.createTreeWalker(body, 5 /* elements and text */);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === 3) readText(node as Text);
    else readElement(node as Element);
  }
  return pages;
}
