/** Elements that could run code, load remote content or cannot be drawn on a page. */
const FORBIDDEN =
  'script, style, link, meta, base, title, iframe, object, embed, form, input, button, select, textarea, audio, video, source, template';

const VOID = new Set('area br col hr img input link meta source track wbr base embed'.split(' '));

/** Parses strictly first; broken books get the forgiving HTML parser instead. */
export function parseChapter(source: string): Document {
  const strict = new DOMParser().parseFromString(source, 'application/xhtml+xml');
  if (strict.getElementsByTagName('parsererror').length === 0 && strict.querySelector('body')) {
    return strict;
  }
  // HTML ignores `<a/>` self-closing, which would swallow the rest of the chapter.
  const expanded = source.replace(/<([a-zA-Z][\w:-]*)([^<>]*?)\/>/g, (raw, tag: string, rest) =>
    VOID.has(tag.toLowerCase()) ? raw : `<${tag}${rest}></${tag}>`,
  );
  return new DOMParser().parseFromString(expanded, 'text/html');
}

type StyleSource = { css: string } | { href: string };

/** Stylesheets of a chapter in document order: inline text or the href of a file. */
export function chapterStyles(chapter: Document): StyleSource[] {
  return [...chapter.querySelectorAll('style, link')].flatMap((element): StyleSource[] => {
    if (element.localName === 'style') return [{ css: element.textContent ?? '' }];
    const href = element.getAttribute('href');
    return href && /stylesheet/i.test(element.getAttribute('rel') ?? '') ? [{ href }] : [];
  });
}

/**
 * Strips everything active from the chapter body. The layout frame has scripting disabled
 * as well; this second barrier also keeps remote requests out.
 */
export function sanitizeBody(body: Element): void {
  for (const element of [...body.querySelectorAll(FORBIDDEN)]) element.remove();
  // Covers are usually an <svg> that wraps a single bitmap; a plain image scales better.
  for (const svg of [...body.querySelectorAll('svg')]) {
    const image = svg.querySelector('image');
    if (!image) continue;
    const plain = body.ownerDocument.createElementNS('http://www.w3.org/1999/xhtml', 'img');
    const href =
      image.getAttribute('href') ?? image.getAttributeNS('http://www.w3.org/1999/xlink', 'href');
    plain.setAttribute('src', href ?? '');
    svg.replaceWith(plain);
  }
  for (const element of [body, ...body.querySelectorAll('*')]) {
    for (const { name } of [...element.attributes]) {
      if (/^on/i.test(name) || /^(href|srcset|xlink:href|action|background|poster)$/i.test(name)) {
        element.removeAttribute(name);
      }
    }
  }
}

export const FONT_FACE = /@font-face\s*\{[^}]*\}/gi;

/** Replaces every url() through `resolve`; unresolved ones are emptied, imports dropped. */
export function rewriteCss(css: string, resolve: (href: string) => string | null): string {
  return css
    .replace(/@(?:import|charset|namespace)[^;]*;/gi, '')
    .replace(
      /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*?))\s*\)/gi,
      (_, double?: string, single?: string, bare?: string) =>
        `url("${resolve(double ?? single ?? bare ?? '') ?? 'data:,'}")`,
    );
}
