// Books (docs/read-and-listen/architecture.md, "Books"): the small decisions about a book read from an
// EPUB (src/reader/epub.ts) and kept on the server. Pure, so it's tested; the screens are
// src/ui/reader/ReadBook.tsx and ReadBookAdd.tsx.
import type { BookDetail, BookListItem, GlossLanguage } from './api';
import type { EpubChapter } from './epub';
import { isKnownLanguage } from './languages';

/** The longest chapter the server takes (routes/books.py MAX_CHAPTER_CHARS); a longer one is split. */
export const MAX_CHAPTER_CHARS = 150_000;

/** The language a book says it's in (its dc:language: "pl", "pl-PL", "no"), where it's one of the app's; else `fallback`. */
export function bookLanguage(declared: string, fallback: GlossLanguage): GlossLanguage {
  const code = declared.trim().toLowerCase().split(/[-_]/)[0];
  const known = code === 'no' || code === 'nn' ? 'nb' : code;
  return known && isKnownLanguage(known) ? known : fallback;
}

/** The chapters with any longer than `MAX_CHAPTER_CHARS` split at a paragraph into parts of their own ("II (1 of 2)"). */
export function fitChapters(chapters: readonly EpubChapter[], max = MAX_CHAPTER_CHARS): EpubChapter[] {
  return chapters.flatMap((chapter) => {
    if (chapter.text.length <= max) return [chapter];
    const pieces: string[] = [];
    let current = '';
    for (const paragraph of chapter.text.split('\n\n')) {
      // A paragraph longer than the limit on its own is cut where it's full.
      for (let at = 0; at < paragraph.length; at += max) {
        const piece = paragraph.slice(at, at + max);
        if (current && current.length + 2 + piece.length > max) {
          pieces.push(current);
          current = '';
        }
        current = current ? `${current}\n\n${piece}` : piece;
      }
    }
    if (current) pieces.push(current);
    return pieces.map((text, i) => ({ title: `${chapter.title} (${i + 1} of ${pieces.length})`, text }));
  });
}

/** What a chapter's row says under its title. */
export function chapterDetail(chapter: BookDetail['chapters'][number]): string {
  const known = chapter.coverage === null ? null : `${Math.round(chapter.coverage * 100)}% known`;
  const time = chapter.minutes === null ? null : `${chapter.minutes} min`;
  if (chapter.state === 'read') return ['Read', known].filter(Boolean).join(' · ');
  if (chapter.state === 'making') return 'Being made, ready in a few minutes';
  return [known, time].filter(Boolean).join(' · ') || 'Counting how much you know';
}

/** The chapter to read next: the first one not read to the end; null once every one is. */
export function nextChapter(book: Pick<BookDetail, 'chapters'>): number | null {
  return book.chapters.find((c) => c.state !== 'read')?.index ?? null;
}

/** What a book's cover says at its foot. */
export function bookProgress(book: BookListItem): string {
  if (book.next === null) return `All ${book.chapters} chapters read`;
  return `Chapter ${book.next + 1} of ${book.chapters}`;
}
