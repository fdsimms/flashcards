import { describe, expect, it } from 'vitest';
import type { BookDetail } from '../../src/reader/api';
import { bookLanguage, bookProgress, chapterDetail, fitChapters, nextChapter } from '../../src/reader/books';

type Ch = BookDetail['chapters'][number];
const ch = (over: Partial<Ch>): Ch => ({ index: 0, title: 'I', characters: 6000, coverage: 0.912, minutes: 14, state: 'new', text_id: null, unread: [], ...over });

describe('books', () => {
  it("reads the book's language where it's one of the app's, else keeps the reader's", () => {
    expect(bookLanguage('pl', 'th')).toBe('pl');
    expect(bookLanguage('PL-pl', 'th')).toBe('pl');
    expect(bookLanguage('no', 'th')).toBe('nb');
    expect(bookLanguage('fi', 'pl')).toBe('pl');
    expect(bookLanguage('', 'pl')).toBe('pl');
  });

  it('splits a chapter too long for the server at its paragraphs', () => {
    const para = 'a'.repeat(40);
    const long = { title: 'II', text: Array(5).fill(para).join('\n\n') };
    const split = fitChapters([{ title: 'I', text: 'short' }, long], 100);
    expect(split.map((c) => c.title)).toEqual(['I', 'II (1 of 3)', 'II (2 of 3)', 'II (3 of 3)']);
    expect(split.slice(1).every((c) => c.text.length <= 100)).toBe(true);
    expect(split.slice(1).map((c) => c.text).join('\n\n')).toBe(long.text);
    // A paragraph longer than the limit is cut where it's full.
    expect(fitChapters([{ title: 'X', text: 'b'.repeat(250) }], 100).map((c) => c.text.length)).toEqual([100, 100, 50]);
  });

  it("says what each chapter's row shows, and which is next", () => {
    expect(chapterDetail(ch({}))).toBe('91% known · 14 min');
    expect(chapterDetail(ch({ state: 'read' }))).toBe('Read · 91% known');
    expect(chapterDetail(ch({ state: 'making' }))).toBe('Being made, ready in a few minutes');
    expect(chapterDetail(ch({ coverage: null, minutes: null }))).toBe('Counting how much you know');
    expect(nextChapter({ chapters: [ch({ state: 'read' }), ch({ index: 1, state: 'ready' })] })).toBe(1);
    expect(nextChapter({ chapters: [ch({ state: 'read' })] })).toBeNull();
    expect(bookProgress({ id: 1, title: 'Lalka', author: '', chapters: 48, read: 0, next: 1 })).toBe('Chapter 2 of 48');
    expect(bookProgress({ id: 1, title: 'Lalka', author: '', chapters: 3, read: 3, next: null })).toBe('All 3 chapters read');
  });
});
