import type { Rect } from '../../core/text/lines';

export const TOOLS = ['pen', 'highlight', 'strike', 'eraser'] as const;
export type Tool = (typeof TOOLS)[number];
export type DrawingTool = Exclude<Tool, 'eraser'>;

/** Names, not values: each theme maps them to a colour that is readable on its paper. */
export const COLORS = {
  pen: ['ink', 'red', 'blue', 'green'],
  highlight: ['yellow', 'lime', 'pink', 'sky'],
  strike: ['red', 'ink', 'blue', 'green'],
} as const satisfies Record<DrawingTool, readonly string[]>;
export type Color = (typeof COLORS)[DrawingTool][number];

export const PEN_WIDTHS = [1, 2.2, 4.5] as const;

/** Geometry is in page units (PDF points, origin top-left), so it fits every zoom level. */
export type Annotation = { id: string; color: Color } & (
  | { kind: 'pen' | 'marker'; width: number; points: number[] }
  | { kind: 'highlight' | 'strike'; rects: Rect[] }
);
