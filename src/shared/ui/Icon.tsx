const PATHS = {
  prev: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  up: 'M5 15l7-7 7 7',
  down: 'M5 9l7 7 7-7',
  back: 'M20 12H5m6-6l-6 6 6 6',
  zoomIn: 'M12 5v14M5 12h14',
  zoomOut: 'M5 12h14',
  fit: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5',
  single: 'M7 4h10v16H7z',
  double: 'M12 5v15M3 5h18v15H3z',
  soundOn: 'M4 10v4h4l5 4V6L8 10zM16.5 9a4.5 4.5 0 010 6M19 6.5a8 8 0 010 11',
  soundOff: 'M4 10v4h4l5 4V6L8 10zM17 10l4 4m0-4l-4 4',
  select: 'M9 4h6M9 20h6M12 4v16',
  thumbs: 'M4 5h4v6H4zM10 5h4v6h-4zM16 5h4v6h-4zM4 15h16v4H4z',
  panel: 'M3 5h18v14H3zM9 5v14',
  outline: 'M4 6h16M8 12h12M8 18h12M4 12h.01M4 18h.01',
  bookmark: 'M7 4h10v16l-5-4-5 4z',
  search: 'M11 4a7 7 0 100 14 7 7 0 000-14zM16 16l5 5',
  pen: 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3',
  highlight: 'M8 15l-3-3 9-9 6 6-9 9zM8 15l-3 3M4 21h16',
  strike:
    'M4 12h16M16.5 7c-.5-2-2.300-3-4.500-3-2.700 0-4.500 1.400-4.500 3.500M7.500 17c.5 2 2.300 3 4.500 3 2.700 0 4.500-1.400 4.500-3.500',
  eraser: 'M9 19l-5-5L14 4l6 6-9 9zM9 9l6 6M9 19h11',
  undo: 'M8 5L4 9l4 4M4 9h10a5 5 0 010 10h-4',
  redo: 'M16 5l4 4-4 4M20 9H10a5 5 0 000 10h4',
  help: 'M9 9a3 3 0 115 2c-1.500 1-2 1.500-2 3M12 18h.01',
  close: 'M6 6l12 12M18 6L6 18',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, filled = false }: { name: IconName; filled?: boolean }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} fill={filled ? 'currentColor' : 'none'} />
    </svg>
  );
}
