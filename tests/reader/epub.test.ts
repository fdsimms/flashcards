import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { decodeEntities, documentText, readEpub, resolvePath } from '../../src/reader/epub';

const LONG = 'Pan Wokulski stał przy oknie i patrzył na ulicę, po której przechodzili ludzie. '.repeat(5);

function epub(files: Record<string, string>): Uint8Array {
  return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])));
}

const CONTAINER = '<?xml version="1.0"?><container><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>';
const OPF = `<?xml version="1.0"?><package><metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:title>Lalka</dc:title><dc:creator opf:role="aut">Bolesław Prus</dc:creator><dc:language>PL</dc:language></metadata>
<manifest>
<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
<item id="cover" href="text/cover.xhtml" media-type="application/xhtml+xml"/>
<item id="c1" href="text/ch1.xhtml" media-type="application/xhtml+xml"/>
<item id="c2" href="text/ch2.xhtml" media-type="application/xhtml+xml"/>
<item id="img" href="img/a.jpg" media-type="image/jpeg"/>
</manifest>
<spine><itemref idref="cover"/><itemref idref="c1"/><itemref idref="c2"/></spine></package>`;
const NAV = `<html><body><nav epub:type="toc"><ol>
<li><a href="text/ch1.xhtml">I. Jak wygląda firma</a></li><li><a href="text/ch2.xhtml#start">II. Rządy  starego subiekta</a></li>
</ol></nav></body></html>`;
const doc = (body: string) => `<?xml version="1.0"?><html><head><title>x</title><style>p{}</style></head><body>${body}</body></html>`;

const BOOK = {
  'mimetype': 'application/epub+zip',
  'META-INF/container.xml': CONTAINER,
  'OEBPS/content.opf': OPF,
  'OEBPS/nav.xhtml': NAV,
  'OEBPS/text/cover.xhtml': doc('<img src="../img/a.jpg"/><h1>Lalka</h1>'),
  'OEBPS/text/ch1.xhtml': doc(`<h1>I</h1><p>${LONG}</p><p>Drugi&nbsp;akapit &amp; więcej &#8212; koniec.</p><script>bad()</script>`),
  'OEBPS/text/ch2.xhtml': doc(`<h2>II</h2><p>${LONG}</p>`),
};

describe('reading an EPUB', () => {
  it('reads the title, author, language and chapters in reading order, with the contents titles', () => {
    const book = readEpub(epub(BOOK));
    expect(book).toMatchObject({ title: 'Lalka', author: 'Bolesław Prus', language: 'pl' });
    expect(book.chapters.map((c) => c.title)).toEqual(['I. Jak wygląda firma', 'II. Rządy starego subiekta']);
    // The cover has too little text to be a chapter; paragraphs keep a blank line between them.
    expect(book.chapters[0].text).toBe(`I\n\n${LONG.trim()}\n\nDrugi akapit & więcej — koniec.`);
  });

  it("takes a chapter's title from an EPUB 2 contents, else its heading, else its number", () => {
    const ncx = '<ncx><navMap><navPoint id="a"><navLabel><text>Rozdział pierwszy</text></navLabel><content src="text/ch1.xhtml"/></navPoint></navMap></ncx>';
    const opf = OPF.replace('<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>', '<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>');
    const book = readEpub(epub({ ...BOOK, 'OEBPS/content.opf': opf, 'OEBPS/toc.ncx': ncx }));
    expect(book.chapters.map((c) => c.title)).toEqual(['Rozdział pierwszy', 'II']);
    const bare = readEpub(epub({ ...BOOK, 'OEBPS/content.opf': opf, 'OEBPS/text/ch2.xhtml': doc(`<p>${LONG}</p>`) }));
    expect(bare.chapters[1].title).toBe('Chapter 2');
  });

  it('refuses a book with DRM, but not one whose fonts are only obscured', () => {
    const encrypted = (algorithm: string) => `<encryption><EncryptedData><EncryptionMethod Algorithm="${algorithm}"/></EncryptedData></encryption>`;
    expect(() => readEpub(epub({ ...BOOK, 'META-INF/encryption.xml': encrypted('http://www.w3.org/2001/04/xmlenc#aes128-cbc') }))).toThrow(/DRM/);
    expect(() => readEpub(epub({ ...BOOK, 'META-INF/rights.xml': '<rights/>' }))).toThrow(/DRM/);
    expect(readEpub(epub({ ...BOOK, 'META-INF/encryption.xml': encrypted('http://www.idpf.org/2008/embedding') })).chapters).toHaveLength(2);
  });

  it("refuses a file that isn't an EPUB, or has no chapters", () => {
    expect(() => readEpub(strToU8('not a zip'))).toThrow(/isn't an EPUB/);
    expect(() => readEpub(epub({ 'mimetype': 'x' }))).toThrow(/isn't an EPUB/);
    expect(() => readEpub(epub({ ...BOOK, 'OEBPS/text/ch1.xhtml': doc('<p>x</p>'), 'OEBPS/text/ch2.xhtml': doc('<p>y</p>') }))).toThrow(/any chapters/);
  });

  it('reads text as text: references, ruby readings left out, relative paths', () => {
    expect(decodeEntities('a &lt;b&gt; &#x41; &unknown;')).toBe('a <b> A &unknown;');
    expect(documentText('<body><p><ruby>漢<rt>かん</rt>字</ruby>です</p></body>')).toBe('漢字です');
    expect(resolvePath('OEBPS/text/ch1.xhtml', '../img/a.jpg#x')).toBe('OEBPS/img/a.jpg');
    expect(resolvePath('OEBPS/content.opf', 'text/rozdzia%C5%82.xhtml')).toBe('OEBPS/text/rozdział.xhtml');
  });
});
