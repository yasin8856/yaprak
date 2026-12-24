import type { TextRun } from '../book/types';

type Matrix = readonly number[];

interface RawItem {
  str: string;
  transform: Matrix;
  width: number;
}

function multiply(a: Matrix, b: Matrix): number[] {
  return [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ];
}

/**
 * Maps a pdf.js text item into display space. Text that is not horizontal on screen
 * (watermarks, rotated margin notes) is dropped because it would corrupt line detection.
 */
export function toTextRun(item: RawItem, viewportTransform: Matrix): TextRun | null {
  if (item.str === '') return null;
  const m = multiply(viewportTransform, item.transform);
  if (Math.abs(m[1]) > Math.abs(m[0]) * 0.05) return null;
  return {
    text: item.str,
    x: m[4],
    y: m[5],
    width: item.width,
    height: Math.hypot(m[2], m[3]),
  };
}
