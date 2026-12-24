import type { Annotation } from './types';

const round = (value: number) => Math.round(value * 10) / 10;

function distanceToSegment(points: number[], i: number, j: number, x: number, y: number): number {
  const [ax, ay, bx, by] = [points[i], points[i + 1], points[j], points[j + 1]];
  const length = (bx - ax) ** 2 + (by - ay) ** 2;
  const t = length === 0 ? 0 : ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / length;
  const clamped = Math.min(1, Math.max(0, t));
  return Math.hypot(x - ax - clamped * (bx - ax), y - ay - clamped * (by - ay));
}

/** Douglas-Peucker on a flat [x, y, x, y...] list: far fewer points, same visible line. */
export function simplify(points: number[], tolerance = 0.3): number[] {
  const keep = new Set([0, points.length - 2]);
  const stack: [number, number][] = [[0, points.length - 2]];
  for (let range = stack.pop(); range; range = stack.pop()) {
    const [first, last] = range;
    let farthest = -1;
    let distance = tolerance;
    for (let i = first + 2; i < last; i += 2) {
      const d = distanceToSegment(points, first, last, points[i], points[i + 1]);
      if (d > distance) [farthest, distance] = [i, d];
    }
    if (farthest < 0) continue;
    keep.add(farthest);
    stack.push([first, farthest], [farthest, last]);
  }
  return [...keep].sort((a, b) => a - b).flatMap((i) => [round(points[i]), round(points[i + 1])]);
}

/** Smooth SVG path: quadratic curves through the midpoints of the recorded points. */
export function toPath(points: number[]): string {
  const [x, y] = points;
  // A zero-length line with round caps is drawn as a dot.
  if (points.length <= 2) return `M${x} ${y}l0 0`;
  let path = `M${x} ${y}`;
  for (let i = 2; i < points.length - 2; i += 2) {
    const [cx, cy, nx, ny] = points.slice(i, i + 4);
    path += `Q${cx} ${cy} ${round((cx + nx) / 2)} ${round((cy + ny) / 2)}`;
  }
  return `${path}L${points.at(-2)} ${points.at(-1)}`;
}

export function isHit(annotation: Annotation, x: number, y: number, radius: number): boolean {
  if ('rects' in annotation) {
    return annotation.rects.some(
      (r) =>
        x >= r.x - radius &&
        x <= r.x + r.width + radius &&
        y >= r.y - radius &&
        y <= r.y + r.height + radius,
    );
  }
  const { points, width } = annotation;
  const reach = radius + width / 2;
  for (let i = 0; i < points.length; i += 2) {
    const next = Math.min(i + 2, points.length - 2);
    if (distanceToSegment(points, i, next, x, y) <= reach) return true;
  }
  return false;
}
