// Books (docs/read-and-listen/architecture.md, "Books"): an EPUB read on the phone into its title,
// author, language and chapters, each chapter's text as paragraphs, for the server to keep. Only the
// text is read: images, styles and scripts are left out. A book with DRM can't be read, and is refused
// saying so. Pure, so it's tested (fflate unzips; the XML is read with patterns, as nothing here needs
// more than an EPUB's own few files).
import { strFromU8, unzipSync } from 'fflate';
import { Refusal } from '../core/failure';

export type EpubChapter = { title: string; text: string };
export type EpubBook = { title: string; author: string; language: string; chapters: EpubChapter[] };

/** A document with less text than this (a cover, a title page, a list of other books) isn't a chapter. */
export const MIN_CHAPTER_CHARS = 200;

const NAMED: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–', hellip: '…',
  laquo: '«', raquo: '»', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', bdquo: '„', shy: '',
};

/** Text with its character references read: &amp;, &#8212;, &#x2014;, and the common named ones. */
export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, ref: string) => {
    if (ref[0] === '#') {
      const code = ref[1] === 'x' || ref[1] === 'X' ? parseInt(ref.slice(2), 16) : parseInt(ref.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return NAMED[ref.toLowerCase()] ?? whole;
  });
}

const BLOCK = /<\/?(p|div|h[1-6]|li|blockquote|tr|section|article|br|hr|dt|dd|pre|figure|figcaption)\b[^>]*>/gi;

/** An XHTML document's text: its body's paragraphs, a blank line between each, with markup, scripts and styles left out. */
export function documentText(xhtml: string): string {
  const body = /<body\b[^>]*>([\s\S]*)<\/body>/i.exec(xhtml)?.[1] ?? xhtml;
  const plain = body
    .replace(/<(script|style|svg|math)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<rt\b[\s\S]*?<\/rt>|<rp\b[\s\S]*?<\/rp>/gi, '') // a Japanese ruby reading is the text above, not the text
    .replace(BLOCK, '\n')
    .replace(/<[^>]+>/g, '');
  return decodeEntities(plain)
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n\n');
}

const attr = (tag: string, name: string): string | undefined => new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i').exec(tag)?.slice(2).find((v) => v !== undefined);

/** A path inside the EPUB, from one relative to the file it's in (OEBPS/text/ch1.xhtml from ../text/ch1.xhtml). */
export function resolvePath(base: string, href: string): string {
  const parts = base.split('/').slice(0, -1);
  for (const seg of decodeURIComponent(href.split('#')[0]).split('/')) {
    if (seg === '..') parts.pop();
    else if (seg && seg !== '.') parts.push(seg);
  }
  return parts.join('/');
}

function metadata(opf: string, name: string): string {
  const found = new RegExp(`<dc:${name}\\b[^>]*>([\\s\\S]*?)</dc:${name}>`, 'i').exec(opf)?.[1] ?? '';
  return decodeEntities(found.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
}

/** Each chapter's title by its file, from the table of contents: EPUB 3's nav document, else EPUB 2's NCX. */
function tocTitles(files: Record<string, string>, opfPath: string, manifest: { href: string; type: string; properties: string }[]): Map<string, string> {
  const titles = new Map<string, string>();
  const add = (file: string, href: string, label: string) => {
    const path = resolvePath(file, href);
    const title = decodeEntities(label.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
    if (title && !titles.has(path)) titles.set(path, title);
  };
  const nav = manifest.find((m) => /\bnav\b/.test(m.properties));
  const navPath = nav && resolvePath(opfPath, nav.href);
  if (navPath && files[navPath]) {
    const toc = /<nav\b[^>]*epub:type\s*=\s*["']toc["'][^>]*>([\s\S]*?)<\/nav>/i.exec(files[navPath])?.[1] ?? files[navPath];
    for (const m of toc.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
      const href = attr(m[1], 'href');
      if (href) add(navPath, href, m[2]);
    }
  }
  const ncx = manifest.find((m) => m.type === 'application/x-dtbncx+xml');
  const ncxPath = ncx && resolvePath(opfPath, ncx.href);
  if (ncxPath && files[ncxPath]) {
    for (const m of files[ncxPath].matchAll(/<navPoint\b[\s\S]*?<text>([\s\S]*?)<\/text>[\s\S]*?<content\b([^>]*)\/?>/gi)) {
      const src = attr(m[2], 'src');
      if (src) add(ncxPath, src, m[1]);
    }
  }
  return titles;
}

const DRM = new Refusal("This book is protected with DRM, so Franki can't read its text. Use a DRM-free EPUB, e.g. from Wolne Lektury, Project Gutenberg or Standard Ebooks.");
const NOT_EPUB = new Refusal("This file isn't an EPUB Franki can read. Choose an .epub book.");

// The two ways EPUBs obscure embedded fonts, which isn't DRM: the book's text is still readable.
const FONT_OBFUSCATION = ['http://www.idpf.org/2008/embedding', 'http://ns.adobe.com/pdf/enc#RC'];

/** An EPUB file's book: its title, author, language and chapters in reading order. Throws a Refusal saying why when it can't be read. */
export function readEpub(bytes: Uint8Array): EpubBook {
  let raw: Record<string, Uint8Array>;
  try {
    // Only the text files are unpacked: images can be most of a book's size.
    raw = unzipSync(bytes, { filter: (f) => /\.(xml|opf|ncx|x?html?)$/i.test(f.name) || f.name === 'META-INF/container.xml' });
  } catch {
    throw NOT_EPUB;
  }
  const files: Record<string, string> = {};
  for (const [name, data] of Object.entries(raw)) files[name] = strFromU8(data);
  if (files['META-INF/rights.xml']) throw DRM;
  const encryption = files['META-INF/encryption.xml'];
  if (encryption) {
    const methods = [...encryption.matchAll(/<(?:\w+:)?EncryptionMethod\b([^>]*)>/gi)].map((m) => attr(m[1], 'Algorithm') ?? '');
    if (methods.some((m) => !FONT_OBFUSCATION.includes(m))) throw DRM;
  }
  const container = files['META-INF/container.xml'];
  const opfPath = container ? attr(/<rootfile\b[^>]*>/i.exec(container)?.[0] ?? '', 'full-path') : undefined;
  const opf = opfPath ? files[opfPath] : undefined;
  if (!opfPath || !opf) throw NOT_EPUB;

  const manifest = [...opf.matchAll(/<item\b([^>]*?)\/?>/gi)].map((m) => ({
    id: attr(m[1], 'id') ?? '',
    href: attr(m[1], 'href') ?? '',
    type: attr(m[1], 'media-type') ?? '',
    properties: attr(m[1], 'properties') ?? '',
  }));
  const byId = new Map(manifest.map((m) => [m.id, m]));
  const titles = tocTitles(files, opfPath, manifest);
  const spine = [...opf.matchAll(/<itemref\b([^>]*?)\/?>/gi)]
    .filter((m) => attr(m[1], 'linear') !== 'no')
    .map((m) => byId.get(attr(m[1], 'idref') ?? ''))
    .filter((m): m is NonNullable<typeof m> => !!m && /html/.test(m.type));

  const chapters: EpubChapter[] = [];
  for (const item of spine) {
    const path = resolvePath(opfPath, item.href);
    const doc = files[path];
    if (!doc) continue;
    const text = documentText(doc);
    if (text.replace(/\s/g, '').length < MIN_CHAPTER_CHARS) continue;
    const heading = /<h[1-3]\b[^>]*>([\s\S]*?)<\/h[1-3]>/i.exec(doc)?.[1];
    const fromHeading = heading ? decodeEntities(heading.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim() : '';
    chapters.push({ title: titles.get(path) || fromHeading || `Chapter ${chapters.length + 1}`, text });
  }
  if (!chapters.length) throw new Refusal("Couldn't find any chapters with text in this book.");
  return { title: metadata(opf, 'title') || 'Untitled book', author: metadata(opf, 'creator'), language: metadata(opf, 'language').toLowerCase(), chapters };
}
