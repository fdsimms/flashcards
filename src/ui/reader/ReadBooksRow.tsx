import { useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import type { Api, BookListItem, GlossLanguage } from '../../reader/api';
import { bookProgress } from '../../reader/books';
import { AddCover, Cover, CoverRow, useCoverColor } from './Cover';

/**
 * The shelf's Your books row (src/reader/books.ts): each book in the language, at the chapter it's on,
 * with how far it's read as a bar under it, and a place to add another. Read again each time the shelf comes back into view, since a chapter is
 * read in the reader. Nothing shows until the language has a book.
 */
export function ReadBooksRow({ api, language, onBook, onAdd }: {
  api: Api;
  language: GlossLanguage;
  onBook: (id: number) => void;
  onAdd: () => void;
}) {
  const [books, setBooks] = useState<BookListItem[]>([]);
  useFocusEffect(useCallback(() => {
    let live = true;
    api.books(language).then((got) => { if (live) setBooks(got); }, () => undefined);
    return () => { live = false; };
  }, [api, language]));
  if (!books.length) return null;
  return (
    <CoverRow bars title="Your books">
      {books.map((b) => <BookCover key={b.id} book={b} onPress={() => onBook(b.id)} />)}
      <AddCover overBar label="Add a book" onPress={onAdd} />
    </CoverRow>
  );
}

function BookCover({ book, onPress }: { book: BookListItem; onPress: () => void }) {
  return (
    <Cover
      color={useCoverColor(`book:${book.id}`)}
      kind={book.author || 'Book'}
      title={book.title}
      meta={bookProgress(book)}
      progress={book.chapters ? book.read / book.chapters : null}
      onPress={onPress}
    />
  );
}
