import { BookError } from '../book/errors';
import type { ZipReader } from './zip';

export interface TocEntry {
  title: string;
  path: string | null;
  fragment: string;
  children: TocEntry[];
}

export interface EpubPackage {
  /** Archive paths of the chapters in reading order. */
  spine: string[];
  styles: string[];
  types: Map<string, string>;
  language: string;
  toc: TocEntry[];
}

/** Resolves a link relative to the file it appears in; null when it leaves the book. */
export function resolvePath(href: string, from: string): { path: string; fragment: string } | null {
  try {
    const base = new URL(encodeURI(from), 'http://book.invalid/');
    const url = new URL(href, base);
    if (url.host !== base.host || url.protocol !== base.protocol) return null;
    return {
      path: decodeURIComponent(url.pathname.slice(1)),
      fragment: decodeURIComponent(url.hash.slice(1)),
    };
  } catch {
    return null;
  }
}

const parseXml = (source: string) => new DOMParser().parseFromString(source, 'application/xml');
/** Matches by local name, because books use arbitrary namespace prefixes. */
const all = (root: Document | Element, name: string) => [...root.getElementsByTagNameNS('*', name)];
const childrenNamed = (root: Element, name: string) =>
  [...root.children].filter((child) => child.localName === name);
const tidy = (text: string | null | undefined) => (text ?? '').replace(/\s+/g, ' ').trim();

/** Obfuscated fonts are listed as "encrypted" too, but the book itself stays readable. */
const FONT_OBFUSCATION = new Set([
  'http://www.idpf.org/2008/embedding',
  'http://ns.adobe.com/pdf/enc#RC',
]);

export async function assertNoDrm(zip: ZipReader): Promise<void> {
  if (!zip.has('META-INF/encryption.xml')) return;
  const methods = all(parseXml(await zip.text('META-INF/encryption.xml')), 'EncryptionMethod');
  if (methods.some((m) => !FONT_OBFUSCATION.has(m.getAttribute('Algorithm') ?? ''))) {
    throw new BookError('drm');
  }
}

export async function readPackage(zip: ZipReader): Promise<EpubPackage> {
  if (!zip.has('META-INF/container.xml')) throw new BookError('not-book');
  const container = parseXml(await zip.text('META-INF/container.xml'));
  const root = all(container, 'rootfile')[0]?.getAttribute('full-path');
  if (!root) throw new BookError('corrupt');
  const opf = parseXml(await zip.text(root));

  const items = new Map<string, { path: string; type: string; properties: string }>();
  const types = new Map<string, string>();
  for (const item of all(opf, 'item')) {
    const path = resolvePath(item.getAttribute('href') ?? '', root)?.path;
    if (!path || !zip.has(path)) continue;
    const type = item.getAttribute('media-type') ?? '';
    types.set(path, type);
    items.set(item.getAttribute('id') ?? '', {
      path,
      type,
      properties: item.getAttribute('properties') ?? '',
    });
  }

  const spine = all(opf, 'itemref').flatMap((ref) => {
    const item = items.get(ref.getAttribute('idref') ?? '');
    return item && /html|xml/.test(item.type) ? [item.path] : [];
  });
  if (spine.length === 0) throw new BookError('corrupt');

  const values = [...items.values()];
  const nav = values.find((item) => /\bnav\b/.test(item.properties));
  const ncx = values.find((item) => item.type === 'application/x-dtbncx+xml');
  let toc: TocEntry[] = [];
  if (nav) toc = parseNav(await zip.text(nav.path), nav.path);
  if (ncx && toc.length === 0) toc = parseNcx(await zip.text(ncx.path), ncx.path);

  return {
    spine,
    types,
    toc,
    styles: values.filter((item) => item.type === 'text/css').map((item) => item.path),
    language: tidy(all(opf, 'language')[0]?.textContent) || 'tr',
  };
}

function entry(title: string, href: string | null, from: string, children: TocEntry[]): TocEntry {
  const target = href ? resolvePath(href, from) : null;
  return { title, path: target?.path ?? null, fragment: target?.fragment ?? '', children };
}

export function parseNav(source: string, path: string): TocEntry[] {
  const document = parseXml(source);
  const navs = all(document, 'nav');
  const nav = navs.find((n) => /\btoc\b/.test(n.getAttribute('epub:type') ?? '')) ?? navs[0];
  const readList = (parent: Element): TocEntry[] =>
    childrenNamed(parent, 'ol').flatMap((list) =>
      childrenNamed(list, 'li').map((item) => {
        const label = childrenNamed(item, 'a')[0] ?? childrenNamed(item, 'span')[0];
        const href = label?.getAttribute('href') ?? null;
        return entry(tidy(label?.textContent), href, path, readList(item));
      }),
    );
  return nav ? readList(nav) : [];
}

export function parseNcx(source: string, path: string): TocEntry[] {
  const readPoints = (parent: Element): TocEntry[] =>
    childrenNamed(parent, 'navPoint').map((point) => {
      const label = childrenNamed(point, 'navLabel')[0];
      const href = childrenNamed(point, 'content')[0]?.getAttribute('src') ?? null;
      return entry(tidy(label?.textContent), href, path, readPoints(point));
    });
  const map = all(parseXml(source), 'navMap')[0];
  return map ? readPoints(map) : [];
}
