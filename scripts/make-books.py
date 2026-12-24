"""Generates the books used by the E2E tests.

Usage: python3 scripts/make-books.py [--epub | --large OUT.pdf PAGES | --large-epub OUT.epub CHAPTERS]
Needs: pip install reportlab pypdf, and the DejaVu Sans Mono font (Turkish glyphs).
"""

import sys
import zipfile
from base64 import b64decode
from pathlib import Path

from pypdf import PdfReader, PdfWriter
from reportlab.lib.pagesizes import A5
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas

ROOT = Path(__file__).resolve().parent.parent
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"
SIZE, LEADING, MARGIN = 6.0, 9.6, 30
LINES_PER_PAGE = 52
SOURCES = [
    "src/core/book/renderQueue.ts",
    "src/core/text/lines.ts",
    "src/core/text/search.ts",
    "src/features/flip/FlipController.ts",
    "src/features/viewer/layout.ts",
]


def cover(pdf: Canvas) -> None:
    width, height = A5
    pdf.setFillColorRGB(0.09, 0.13, 0.11)
    pdf.rect(0, 0, width, height, stroke=0, fill=1)
    for i in range(9):
        pdf.setFillColorRGB(0.13, 0.19, 0.16)
        pdf.rect(0, height * (i * 2) / 18, width, height / 18, stroke=0, fill=1)
    pdf.setFillColorRGB(0.95, 0.97, 0.95)
    pdf.setFont("Mono", 30)
    pdf.drawString(MARGIN, height * 0.62, "Yaprak")
    pdf.setFont("Mono", 10)
    pdf.drawString(MARGIN, height * 0.62 - 26, "Kendi kaynak kodundan seçmeler")
    pdf.showPage()


def listing(pdf: Canvas, name: str, page_number: int) -> int:
    lines = (ROOT / name).read_text(encoding="utf-8").rstrip().split("\n")
    width, height = A5
    pdf.bookmarkPage(name)
    pdf.addOutlineEntry(name.removeprefix("src/"), name, level=0)
    for start in range(0, len(lines), LINES_PER_PAGE):
        page_number += 1
        pdf.setFillColorRGB(0.35, 0.42, 0.38)
        pdf.setFont("Mono", 7)
        pdf.drawString(MARGIN, height - 26, name)
        pdf.drawCentredString(width / 2, 20, str(page_number))
        pdf.setFillColorRGB(0.09, 0.13, 0.11)
        pdf.setFont("Mono", SIZE)
        for i, line in enumerate(lines[start : start + LINES_PER_PAGE]):
            pdf.drawString(MARGIN, height - 48 - i * LEADING, line)
        pdf.showPage()
    return page_number


def build(target: Path, minimum_pages: int = 0) -> None:
    pdfmetrics.registerFont(TTFont("Mono", FONT))
    # `invariant` keeps the output byte-identical between runs.
    pdf = Canvas(str(target), pagesize=A5, invariant=1, pageCompression=1)
    pdf.setTitle("Yaprak: örnek kitap")
    cover(pdf)
    page = 1
    while True:
        for name in SOURCES:
            page = listing(pdf, name, page)
        if page >= minimum_pages:
            break
    pdf.save()


PARAGRAPH = (
    "Sabah ışığı pencereden süzülürken Elif eski defteri açtı. Sayfaların arasında "
    "kurumuş bir çınar yaprağı duruyordu; dedesinin el yazısı hâlâ okunuyordu. "
    "<em>Her yaprak bir gün döner,</em> diye yazmıştı kenara. "
)
RED_PIXEL = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC"


def epub(target: Path, chapters: int = 3, drm: bool = False) -> None:
    """A small novel that also tries the things a hostile or broken book would."""

    def page(title: str, body: str) -> str:
        return (
            '<?xml version="1.0" encoding="utf-8"?><!DOCTYPE html>'
            '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="tr">'
            f'<head><title>{title}</title><link rel="stylesheet" href="../stil/kitap.css"/></head>'
            f"<body>{body}</body></html>"
        )

    names = [f"bolum{i}" for i in range(1, chapters + 1)]
    items = "".join(
        f'<item id="{n}" href="metin/{n}.xhtml" media-type="application/xhtml+xml"/>' for n in names
    )
    files = {
        "META-INF/container.xml": '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/kitap.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
        "OEBPS/kitap.opf": '<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id">'
        '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">yaprak-test</dc:identifier><dc:title>Çınar Yaprağı</dc:title><dc:language>tr</dc:language></metadata>'
        '<manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>'
        '<item id="css" href="stil/kitap.css" media-type="text/css"/><item id="img" href="resim/kare%20k%C4%B1rm%C4%B1z%C4%B1.png" media-type="image/png"/>'
        f'<item id="kapak" href="metin/kapak.xhtml" media-type="application/xhtml+xml"/>{items}</manifest>'
        f'<spine><itemref idref="kapak"/>{"".join(f"""<itemref idref="{n}"/>""" for n in names)}</spine></package>',
        "OEBPS/nav.xhtml": page(
            "İçindekiler",
            '<nav epub:type="toc"><ol>'
            + "".join(f'<li><a href="metin/{n}.xhtml">Bölüm {i}</a>' + ('<ol><li><a href="metin/bolum1.xhtml#liste">Liste ve tablo</a></li></ol>' if i == 1 else "") + "</li>" for i, n in enumerate(names, 1))
            + "</ol></nav>",
        ),
        "OEBPS/stil/kitap.css": "@import url(http://example.com/uzak.css); p { text-align: justify; text-indent: 1.2em; margin: 0 }"
        " h1 { text-align: center; text-transform: uppercase; color: #a02020 } .kutu { background: #e4efe6; border-left: 4px solid #2f7d4f; padding: 8px }"
        " td, th { border: 1px solid #777; padding: 4px } body { background: url('http://example.com/iz.png') }",
        "OEBPS/metin/kapak.xhtml": page("Kapak", '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1 1" width="100%" height="100%"><image width="1" height="1" xlink:href="../resim/kare%20k%C4%B1rm%C4%B1z%C4%B1.png"/></svg>'),
    }
    for i, name in enumerate(names, 1):
        body = f"<h1>Bölüm {i}: istasyon</h1>" + f"<p>{PARAGRAPH * 3}</p>" * 12
        if i == 1:
            body += (
                '<h2 id="liste">Liste ve tablo</h2><ul><li>çınar</li><li><p>ıhlamur</p></li></ul><ol start="3"><li>üçüncü</li></ol>'
                '<div class="kutu">Kutu içinde <a href="http://example.com">bağlantı</a></div>'
                "<table><tr><th>Ağaç</th><th>Yaş</th></tr><tr><td>Çınar</td><td>300</td></tr></table>"
                "<pre>def topla(a, b):\n    return a + b</pre>"
                '<img src="../resim/kare%20k%C4%B1rm%C4%B1z%C4%B1.png" alt="" width="80" height="40" onload="window.top.hacked=1"/>'
                "<script>window.top.hacked = 1; parent.hacked = 1</script>"
                '<img src="http://example.com/izleyici.png" alt="" onerror="window.top.hacked=1"/>'
            )
        # Chapter 2 uses an undeclared entity and `<a/>`: invalid XML that readers accept.
        if i == 2:
            body = f'<a id="bos"/>Bozuk&nbsp;ama okunur.{body}'
        files[f"OEBPS/metin/{name}.xhtml"] = page(f"Bölüm {i}", body)
    if drm:
        files["META-INF/encryption.xml"] = '<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:enc="http://www.w3.org/2001/04/xmlenc#"><enc:EncryptedData><enc:EncryptionMethod Algorithm="http://www.w3.org/2001/04/xmlenc#aes128-cbc"/></enc:EncryptedData></encryption>'

    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as archive:
        # A fixed timestamp keeps the output reproducible.
        def add(name: str, data: str | bytes, method: int = zipfile.ZIP_DEFLATED) -> None:
            info = zipfile.ZipInfo(name, (2026, 1, 1, 0, 0, 0))
            info.compress_type = method
            archive.writestr(info, data)

        add("mimetype", "application/epub+zip", zipfile.ZIP_STORED)
        for name, data in files.items():
            add(name, data)
        add("OEBPS/resim/kare kırmızı.png", b64decode(RED_PIXEL))


def main() -> None:
    if sys.argv[1:2] == ["--large"]:
        build(Path(sys.argv[2]), int(sys.argv[3]))
        return
    if sys.argv[1:2] == ["--large-epub"]:
        epub(Path(sys.argv[2]), int(sys.argv[3]))
        return
    fixtures = ROOT / "e2e" / "fixtures"
    fixtures.mkdir(parents=True, exist_ok=True)
    epub(fixtures / "roman.epub")
    epub(fixtures / "korumali.epub", drm=True)
    if sys.argv[1:2] == ["--epub"]:
        return
    # The PDFs follow the current sources: page numbers in the E2E tests may need an update.
    sample = fixtures / "ornek-kod.pdf"
    build(sample)
    writer = PdfWriter(clone_from=PdfReader(sample))
    writer.encrypt("yaprak", algorithm="AES-256")
    writer.write(fixtures / "sifreli.pdf")
    (fixtures / "bozuk.pdf").write_bytes(b"%PDF-1.7\n" + b"garbage " * 64)
    build(fixtures / "buyuk.pdf", 600)


if __name__ == "__main__":
    main()
