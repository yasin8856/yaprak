import { rangeRect, type PageText, type Rect } from './lines';

export interface SearchHit {
  page: number;
  /** One rectangle per line; phrases may continue on the next line. */
  rects: Rect[];
  before: string;
  match: string;
  after: string;
}

export interface SearchResult {
  hits: SearchHit[];
  truncated: boolean;
}

export const MAX_HITS = 1000;
const CONTEXT = 28;

/**
 * Case- and accent-insensitive folding that maps every UTF-16 unit to exactly one unit, so
 * match offsets stay valid. All four Turkish i's fold together: with locale lowercasing
 * "INDEX" becomes "ındex" and would never match "index".
 */
export function fold(text: string): string {
  let out = '';
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === 'ı') out += 'i';
    else if (char < '\u0080') out += char.toLowerCase();
    else out += char.normalize('NFD')[0].toLowerCase()[0];
  }
  return out;
}

export function searchPages(pages: (PageText | undefined)[], query: string): SearchResult {
  const needle = fold(query.trim());
  const hits: SearchHit[] = [];
  if (!needle) return { hits, truncated: false };

  for (const [page, content] of pages.entries()) {
    const lines = content?.lines ?? [];
    // Lines are joined with a space, so a phrase is found even where the line breaks.
    const text = lines.map((line) => line.text).join(' ');
    const starts: number[] = [];
    let offset = 0;
    for (const line of lines) {
      starts.push(offset);
      offset += line.text.length + 1;
    }
    const haystack = fold(text);
    for (let at = haystack.indexOf(needle); at !== -1;) {
      if (hits.length === MAX_HITS) return { hits, truncated: true };
      const end = at + needle.length;
      const first = starts.findLastIndex((start) => start <= at);
      const last = starts.findLastIndex((start) => start < end);
      const rects = lines.slice(first, last + 1).flatMap((line, i) => {
        const start = starts[first + i];
        const from = Math.max(0, at - start);
        const to = Math.min(line.text.length, end - start);
        return to > from ? [rangeRect(line, from, to)] : [];
      });
      hits.push({
        page,
        rects,
        before: text.slice(Math.max(starts[first], at - CONTEXT), at).trimStart(),
        match: text.slice(at, end),
        after: text.slice(end, Math.min(end + CONTEXT, starts[last] + lines[last].text.length)),
      });
      at = haystack.indexOf(needle, end);
    }
  }
  return { hits, truncated: false };
}
