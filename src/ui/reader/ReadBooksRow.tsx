import { useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { Text } from 'react-native';
import type { Api, BookListItem, GlossLanguage } from '../../reader/api';
import { bookProgress } from '../../reader/books';
import { haptic } from '../haptics';
import { Icon, Tappable } from '../kit';
import { space, type, useTheme } from '../theme';
import { Cover, CoverRow, placeholderCover, useCoverTint } from './Cover';

/**
 * The shelf's Your books row (src/reader/books.ts): each book in the language, at the chapter it's on,
 * and a tile to add another. Read again each time the shelf comes back into view, since a chapter is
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
    <CoverRow title="Your books">
      {books.map((b) => <BookCover key={b.id} book={b} onPress={() => onBook(b.id)} />)}
      <AddBookCover onPress={onAdd} />
    </CoverRow>
  );
}

function BookCover({ book, onPress }: { book: BookListItem; onPress: () => void }) {
  return (
    <Cover
      tint={useCoverTint(`book:${book.id}`)}
      kind={book.author || 'Book'}
      title={book.title}
      meta={bookProgress(book)}
      progress={book.chapters ? book.read / book.chapters : null}
      width={160}
      onPress={() => { haptic.tap(); onPress(); }}
    />
  );
}

function AddBookCover({ onPress }: { onPress: () => void }) {
  const c = useTheme();
  return (
    <Tappable
      onPress={() => { haptic.tap(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel="Add a book"
      style={{ ...placeholderCover(c), width: 160, alignItems: 'center', justifyContent: 'center', gap: space.s }}
    >
      <Icon name="plus" size={24} color={c.textSecondary} />
      <Text style={{ ...type.subhead, fontWeight: '600', color: c.textSecondary, textAlign: 'center' }}>A book</Text>
    </Tappable>
  );
}
