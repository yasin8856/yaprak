import type { Mark, Word } from './extract';

/** Decoded pictures by URL, or null for files the browser cannot decode. */
export type Pictures = Map<string, HTMLImageElement | null>;

export function paintPage(ctx: CanvasRenderingContext2D, marks: Mark[], pictures: Pictures): void {
  ctx.textBaseline = 'alphabetic';
  if ('textRendering' in ctx) ctx.textRendering = 'geometricPrecision';
  for (const mark of marks) {
    if (mark.kind === 'word') {
      paintWord(ctx, mark);
    } else if (mark.kind === 'image') {
      const picture = pictures.get(mark.src);
      if (picture) ctx.drawImage(picture, mark.x, mark.y, mark.width, mark.height);
    } else {
      const { x, y, width, height, background, borders } = mark;
      if (background) {
        ctx.fillStyle = background;
        ctx.fillRect(x, y, width, height);
      }
      const [top, right, bottom, left] = borders;
      const edge = (color: string, ...area: [number, number, number, number]) => {
        ctx.fillStyle = color;
        ctx.fillRect(...area);
      };
      if (top) edge(top.color, x, y, width, top.width);
      if (bottom) edge(bottom.color, x, y + height - bottom.width, width, bottom.width);
      if (left) edge(left.color, x, y, left.width, height);
      if (right) edge(right.color, x + width - right.width, y, right.width, height);
    }
  }
}

function paintWord(ctx: CanvasRenderingContext2D, word: Word): void {
  ctx.font = word.font;
  if ('letterSpacing' in ctx) ctx.letterSpacing = word.letterSpacing;
  ctx.fillStyle = word.color;
  const metrics = ctx.measureText(word.text);
  // The rectangle spans the font's ascent plus descent; split it in the same proportion.
  const { fontBoundingBoxAscent: ascent, fontBoundingBoxDescent: descent } = metrics;
  const baseline = word.y + (word.height * ascent) / (ascent + descent);
  ctx.fillText(word.text, word.x, baseline);
  if (word.underline) {
    ctx.fillRect(word.x, baseline + word.height * 0.09, word.width, word.height * 0.05);
  }
}
