import type { PageSize } from '../../core/book/types';
import { useViewer } from '../viewer/store';

export function SearchMarks({ page, size }: { page: number; size: PageSize }) {
  const { hits, active } = useViewer((s) => s.search);
  return hits.flatMap((hit, i) =>
    hit.page === page
      ? hit.rects.map((rect, k) => (
          <span
            key={`${i}-${k}`}
            className={i === active ? 'mark mark-active' : 'mark'}
            style={{
              left: `${(rect.x / size.width) * 100}%`,
              top: `${(rect.y / size.height) * 100}%`,
              width: `${(rect.width / size.width) * 100}%`,
              height: `${(rect.height / size.height) * 100}%`,
            }}
          />
        ))
      : [],
  );
}
