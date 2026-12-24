import type { TextRun } from '../book/types';

interface Segment {
  /** Index of the segment's first character inside `RawLine.text`. */
  start: number;
  length: number;
  x: number;
  width: number;
}

export interface RawLine {
  text: string;
  x: number;
  y: number;
  height: number;
  segments: Segment[];
}

export interface PageText {
  lines: RawLine[];
  charWidth: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[sorted.length >> 1];
}

/** Groups positioned text runs into visual lines, restoring the spaces between runs. */
export function buildPageText(runs: TextRun[]): PageText {
  const inked = runs.filter((run) => run.text.trim() !== '');
  const charWidth = median(inked.map((run) => run.width / run.text.length)) || 1;

  const rows: TextRun[][] = [];
  for (const run of [...inked].sort((a, b) => a.y - b.y)) {
    const row = rows.at(-1);
    if (row && run.y - row[0].y < Math.max(run.height, row[0].height) * 0.5) row.push(run);
    else rows.push([run]);
  }

  const lines = rows.map((row) => {
    row.sort((a, b) => a.x - b.x);
    let text = '';
    let end = row[0].x;
    const segments: Segment[] = [];
    for (const run of row) {
      const gap = (run.x - end) / charWidth;
      const derived = gap > 0.3 ? Math.max(1, Math.round(gap)) : 0;
      if (text) text += ' '.repeat(run.spaces ?? derived);
      segments.push({ start: text.length, length: run.text.length, x: run.x, width: run.width });
      text += run.text;
      end = run.x + run.width;
    }
    const height = Math.max(...row.map((run) => run.height));
    return { text: text.trimEnd(), x: row[0].x, y: row[0].y, height, segments };
  });
  return { lines, charWidth };
}

/** Bounding box of `line.text.slice(start, end)`, interpolated inside each run. */
export function rangeRect(line: RawLine, start: number, end: number): Rect {
  const xAt = (index: number): number => {
    const segment = line.segments.findLast((s) => s.start <= index) ?? line.segments[0];
    const ratio = Math.min(1, Math.max(0, (index - segment.start) / segment.length));
    return segment.x + segment.width * ratio;
  };
  const x = xAt(start);
  // Measure the end from the last character, so a range ending at a gap stays tight.
  const lastStart = xAt(end - 1);
  const segment = line.segments.findLast((s) => s.start <= end - 1) ?? line.segments[0];
  const right = lastStart + segment.width / segment.length;
  return { x, y: line.y - line.height * 0.85, width: right - x, height: line.height * 1.15 };
}

/** Index of the character closest to `x`. */
function characterAt(line: RawLine, x: number): number {
  let best = 0;
  let distance = Infinity;
  for (let i = 0; i < line.text.length; i++) {
    const rect = rangeRect(line, i, i + 1);
    const d = Math.abs(x - rect.x - rect.width / 2);
    if (d < distance) [best, distance] = [i, d];
  }
  return best;
}

/**
 * One rectangle per line for the text between two points, like a text selection. Returns
 * null when the drag did not start on text, so the caller can fall back to free drawing.
 */
export function textRange({ lines }: PageText, from: Point, to: Point): Rect[] | null {
  const middle = (line: RawLine) => line.y - line.height * 0.35;
  const nearest = (y: number) =>
    lines.reduce(
      (best, line, i) =>
        Math.abs(middle(line) - y) < Math.abs(middle(lines[best]) - y) ? i : best,
      0,
    );
  const first = nearest(from.y);
  const line = lines[first];
  if (!line) return null;
  const extent = rangeRect(line, 0, line.text.length);
  const outside =
    Math.abs(middle(line) - from.y) > line.height ||
    from.x < extent.x - line.height * 2 ||
    from.x > extent.x + extent.width + line.height * 2;
  if (outside) return null;

  const ends = [
    { line: first, char: characterAt(line, from.x) },
    { line: nearest(to.y), char: 0 },
  ];
  ends[1].char = characterAt(lines[ends[1].line], to.x);
  const [start, end] = ends.sort((a, b) => a.line - b.line || a.char - b.char);
  return lines.slice(start.line, end.line + 1).map((current, i, all) => {
    const begin = i === 0 ? start.char : current.text.search(/\S/);
    const stop = i === all.length - 1 ? end.char + 1 : current.text.length;
    return rangeRect(current, Math.min(begin, stop - 1), stop);
  });
}
