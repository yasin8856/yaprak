import { Blob as NodeBlob } from 'node:buffer';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { assertNoDrm, parseNcx, readPackage, resolvePath } from './package';
import { parseChapter, rewriteCss, sanitizeBody } from './sanitize';
import { ZipReader } from './zip';

const fixture = (name: string) =>
  // jsdom's Blob has no stream().
  new NodeBlob([readFileSync(`e2e/fixtures/${name}`)]) as unknown as Blob;

describe('ZipReader', () => {
  it('reads stored and deflated entries', async () => {
    const zip = await ZipReader.open(fixture('roman.epub'));
    expect(await zip.text('mimetype')).toBe('application/epub+zip');
    expect(await zip.text('META-INF/container.xml')).toContain('OEBPS/kitap.opf');
    expect(zip.has('OEBPS/resim/kare kırmızı.png')).toBe(true);
  });

  it('rejects truncated files', async () => {
    const whole = fixture('roman.epub');
    await expect(ZipReader.open(whole.slice(0, whole.size / 2))).rejects.toMatchObject({
      code: 'corrupt',
    });
  });
});

describe('package', () => {
  it('reads reading order, language and nested contents', async () => {
    const info = await readPackage(await ZipReader.open(fixture('roman.epub')));
    expect(info.spine).toHaveLength(4);
    expect(info.language).toBe('tr');
    expect(info.toc.map((e) => e.title)).toEqual(['Bölüm 1', 'Bölüm 2', 'Bölüm 3']);
    expect(info.toc[0].children[0]).toMatchObject({
      path: 'OEBPS/metin/bolum1.xhtml',
      fragment: 'liste',
    });
  });

  it('detects copy protection', async () => {
    const zip = await ZipReader.open(fixture('korumali.epub'));
    await expect(assertNoDrm(zip)).rejects.toMatchObject({ code: 'drm' });
  });

  it('resolves links inside the book only', () => {
    expect(resolvePath('../a%20b.png', 'OEBPS/text/1.xhtml')?.path).toBe('OEBPS/a b.png');
    expect(resolvePath('http://example.com/x.png', 'a.xhtml')).toBeNull();
    expect(resolvePath('javascript:alert(1)', 'a.xhtml')).toBeNull();
  });

  it('reads EPUB 2 contents', () => {
    const ncx =
      '<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/"><navMap><navPoint><navLabel><text> Bir </text></navLabel><content src="1.html#a"/><navPoint><navLabel><text>İç</text></navLabel><content src="2.html"/></navPoint></navPoint></navMap></ncx>';
    expect(parseNcx(ncx, 'x/toc.ncx')).toEqual([
      {
        title: 'Bir',
        path: 'x/1.html',
        fragment: 'a',
        children: [{ title: 'İç', path: 'x/2.html', fragment: '', children: [] }],
      },
    ]);
  });
});

describe('sanitizing', () => {
  it('removes everything active', () => {
    const { body } = parseChapter(
      '<html xmlns="http://www.w3.org/1999/xhtml"><head><title/></head><body onload="x()"><p onclick="x()">a</p><script>x()</script><iframe src="x"/><a href="javascript:x()">b</a></body></html>',
    );
    sanitizeBody(body);
    expect(body.textContent).toBe('ab');
    expect(body.querySelectorAll('script, iframe')).toHaveLength(0);
    expect([body, ...body.querySelectorAll('*')].flatMap((e) => [...e.attributes])).toEqual([]);
  });

  it('recovers chapters that are not valid XML', () => {
    const { body } = parseChapter(
      '<html><head><title/></head><body><a id="x"/>a&nbsp;b</body></html>',
    );
    expect(body.textContent).toBe('a\u00a0b');
    expect(body.querySelector('a')?.textContent).toBe('');
  });

  it('neutralises remote URLs and imports in styles', () => {
    const css = rewriteCss(
      '@import url(http://x/a.css);a{background:url("http://x/b.png")}b{src:url(c.png)}',
      (href) => (href === 'c.png' ? 'blob:c' : null),
    );
    expect(css).toBe('a{background:url("data:,")}b{src:url("blob:c")}');
  });
});
