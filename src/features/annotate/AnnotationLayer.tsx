import { useRef, useState, type PointerEvent } from 'react';
import type { PageSize } from '../../core/book/types';
import { useViewer, type OpenBook } from '../viewer/store';
import { changePage, usePens } from './annotations';
import { isHit, simplify, toPath } from './geometry';
import type { Annotation, DrawingTool } from './types';

const NONE: Annotation[] = [];
const MARKER_WIDTH = 11;
const STRIKE_WIDTH = 1.4;
const ERASER_RADIUS = 4;

interface Props {
  book: OpenBook;
  page: number;
  size: PageSize;
  /** Neighbouring pages show their annotations but cannot be drawn on. */
  active: boolean;
}

export function AnnotationLayer({ book, page, size, active }: Props) {
  const items = useViewer((s) => s.annotations[page] ?? NONE);
  const tool = useViewer((s) => s.tool);
  const [draft, setDraft] = useState<Annotation | null>(null);
  const [erased, setErased] = useState<ReadonlySet<string>>(new Set());
  /** Handlers of the running gesture; null while no button or finger is down. */
  const gesture = useRef<{
    move: (points: number[]) => void;
    end: () => void;
    cancel?: () => void;
  } | null>(null);

  const locate = (event: { clientX: number; clientY: number }, svg: Element) => {
    const box = svg.getBoundingClientRect();
    return [
      ((event.clientX - box.left) / box.width) * size.width,
      ((event.clientY - box.top) / box.height) * size.height,
    ];
  };

  const erase = () => {
    const gone = new Set<string>();
    return {
      move: (points: number[]) => {
        const before = gone.size;
        for (let i = 0; i < points.length; i += 2) {
          for (const item of items) {
            if (isHit(item, points[i], points[i + 1], ERASER_RADIUS)) gone.add(item.id);
          }
        }
        if (gone.size !== before) setErased(new Set(gone));
      },
      end: () => {
        if (gone.size) {
          changePage(
            page,
            items.filter((item) => !gone.has(item.id)),
          );
        }
        setErased(new Set());
      },
    };
  };

  const draw = (kind: DrawingTool) => {
    const { colors, width } = usePens.getState();
    const base = { id: crypto.randomUUID(), color: colors[kind] };
    const points: number[] = [];
    let latest: Annotation | null = null;
    /** Pending text lookups; the final result is committed once the last one is back. */
    let request = 0;
    let pending = Promise.resolve();

    let cancelled = false;
    const show = (next: Annotation | null) => {
      if (cancelled) return;
      latest = next;
      setDraft(next);
    };
    const freehand = (): Annotation =>
      kind === 'highlight'
        ? { ...base, kind: 'marker', width: MARKER_WIDTH, points: [...points] }
        : {
            ...base,
            kind: 'pen',
            width: kind === 'pen' ? width : STRIKE_WIDTH,
            points: [...points],
          };

    return {
      move: (added: number[]) => {
        points.push(...added);
        if (kind === 'pen') return show(freehand());
        const id = ++request;
        const [x, y] = points;
        const to = { x: points[points.length - 2], y: points[points.length - 1] };
        pending = book.text.call('textRange', page, { x, y }, to).then(
          (rects) => {
            // Without text under the start (scans, figures) the tool draws freely.
            if (id === request) show(rects ? { ...base, kind, rects } : freehand());
          },
          () => show(freehand()),
        );
      },
      cancel: () => {
        cancelled = true;
      },
      end: () => {
        void pending.then(() => {
          setDraft(null);
          if (!latest) return;
          const final =
            'points' in latest ? { ...latest, points: simplify(latest.points) } : latest;
          if ('rects' in final && final.rects.length === 0) return;
          changePage(page, [...(useViewer.getState().annotations[page] ?? []), final]);
        });
      },
    };
  };

  const onPointerDown = (event: PointerEvent<SVGSVGElement>) => {
    if (!event.isPrimary) {
      // A second finger means pinching: drop the stroke the first one began.
      gesture.current?.cancel?.();
      gesture.current = null;
      setDraft(null);
      setErased(new Set());
      return;
    }
    if (!tool || !active || event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = tool === 'eraser' ? erase() : draw(tool);
    gesture.current.move(locate(event, event.currentTarget));
  };
  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    if (!gesture.current || !event.isPrimary) return;
    const svg = event.currentTarget;
    // Coalesced events keep fast strokes round instead of angular.
    const events = event.nativeEvent.getCoalescedEvents?.() ?? [];
    const samples = events.length ? events : [event.nativeEvent];
    gesture.current.move(samples.flatMap((sample) => locate(sample, svg)));
  };
  const finish = (event: PointerEvent<SVGSVGElement>) => {
    if (!event.isPrimary) return;
    gesture.current?.end();
    gesture.current = null;
  };

  const visible = items.filter((item) => !erased.has(item.id));
  return (
    <svg
      className="annotations"
      viewBox={`0 0 ${size.width} ${size.height}`}
      preserveAspectRatio="none"
      data-tool={active ? (tool ?? undefined) : undefined}
      aria-hidden="true"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={finish}
      onPointerCancel={finish}
    >
      {[...visible, ...(draft ? [draft] : [])].map((item) => (
        <Shape key={item.id} item={item} />
      ))}
    </svg>
  );
}

function Shape({ item }: { item: Annotation }) {
  const color = `var(--ann-${item.color})`;
  if ('points' in item) {
    return (
      <path
        className={`ann-${item.kind}`}
        d={toPath(item.points)}
        stroke={color}
        strokeWidth={item.width}
      />
    );
  }
  return (
    <g className={`ann-${item.kind}`}>
      {item.rects.map((r, i) =>
        item.kind === 'highlight' ? (
          <rect key={i} x={r.x - 1} y={r.y} width={r.width + 2} height={r.height} fill={color} />
        ) : (
          <path
            key={i}
            d={`M${r.x} ${r.y + r.height * 0.52}h${r.width}`}
            stroke={color}
            strokeWidth={Math.max(0.8, r.height * 0.1)}
          />
        ),
      )}
    </g>
  );
}
