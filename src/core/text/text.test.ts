import { describe, expect, it } from 'vitest';
import type { TextRun } from '../book/types';
import { DocumentText } from './DocumentText';
import { buildPageText, rangeRect } from './lines';
import { fold, MAX_HITS, searchPages } from './search';

const CHAR = 6;
const PITCH = 12;

/** Lays out source text the way pdf.js reports it: no leading blanks, indentation as x. */
function layout(source: string, { x = 50, y = 100 } = {}): TextRun[] {
  return source.split('\n').flatMap((line, i) => {
    const text = line.trim();
    if (!text) return [];
    const indent = line.search(/\S/);
    return [
      { text, x: x + indent * CHAR, y: y + i * PITCH, width: text.length * CHAR, height: 10 },
    ];
  });
}

const doc = (...pages: string[]) => {
  const text = new DocumentText();
  pages.forEach((page, i) => text.addPage(i, layout(page)));
  return text;
};

describe('buildPageText', () => {
  it('joins runs on one baseline and restores the gaps between them', () => {
    const { lines } = buildPageText([
      { text: '= 1', x: 50 + 4 * CHAR, y: 100.4, width: 18, height: 10 },
      { text: 'foo', x: 50, y: 100, width: 18, height: 10 },
      { text: 'bar', x: 50, y: 112, width: 18, height: 10 },
    ]);
    expect(lines.map((l) => l.text)).toEqual(['foo = 1', 'bar']);
  });

  it('locates a substring on the page', () => {
    const { lines } = buildPageText(layout('hello world'));
    expect(rangeRect(lines[0], 6, 11)).toMatchObject({ x: 50 + 6 * CHAR, width: 5 * CHAR });
  });
});

describe('DocumentText', () => {
  it('copes with pages that have not been indexed yet', () => {
    const text = new DocumentText();
    text.addPage(2, layout('son sayfa'));
    expect(text.textRange(0, { x: 50, y: 100 }, { x: 60, y: 100 })).toBeNull();
    expect(text.search('sayfa').hits).toMatchObject([{ page: 2 }]);
  });

  it('tells scans from text', () => {
    const text = new DocumentText();
    text.addPage(0, []);
    expect(text.hasText()).toBe(false);
    text.addPage(1, layout('metin'));
    expect(text.hasText()).toBe(true);
  });
});

describe('search', () => {
  it('folds case, accents and all Turkish i variants without changing length', () => {
    const text = 'IĞDIR İzmir ışık Sayaç';
    expect(fold(text)).toBe('igdir izmir isik sayac');
    expect(fold(text)).toHaveLength(text.length);
  });

  it('returns every hit with page and context', () => {
    const { hits } = doc('index = INDEX', 'son').search('Index');
    expect(hits.map((h) => [h.page, h.match, h.before])).toEqual([
      [0, 'index', ''],
      [0, 'INDEX', 'index = '],
    ]);
  });

  it('finds phrases that continue on the next line', () => {
    const { hits } = doc('bir çınar\nyaprağı düştü').search('çınar yaprağı');
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ match: 'çınar yaprağı', before: 'bir ', after: ' düştü' });
    expect(hits[0].rects).toHaveLength(2);
  });

  it('ignores blank queries and caps huge result sets', () => {
    expect(doc('a').search('  ').hits).toEqual([]);
    const page = buildPageText(layout('a'.repeat(MAX_HITS + 5)));
    expect(searchPages([page], 'a')).toMatchObject({ truncated: true });
  });
});
