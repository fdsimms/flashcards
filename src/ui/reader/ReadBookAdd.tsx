import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { failureText } from '../../core/failure';
import { nothing } from '../../core/ghost';
import type { SharedItem } from '../../core/shareInbox';
import type { Api, GlossLanguage } from '../../reader/api';
import { bookLanguage, fitChapters } from '../../reader/books';
import { readEpub, type EpubBook } from '../../reader/epub';
import { flaggedName, TEXT_LANGUAGE_ORDER } from '../../reader/languages';
import { Form } from '../Ghost';
import { Button, Card, ErrorNote, Help, Loading, Screen, Select, Text } from '../kit';
import { SheetScroll, sheetFooter } from '../SheetScroll';
import { space, type, usePaper } from '../theme';

/**
 * Adding a book (src/reader/epub.ts, books.ts): an EPUB chosen in Files here, or shared to Franki
 * (`shared`), read on the phone into its chapters and sent to the server with nothing made yet. Its
 * language is the one the book says it's in, where that's one of the app's, and can be changed.
 */
export function ReadBookAdd({ api, language: readerLanguage, shared, onAdded, toolbar }: {
  api: Api;
  language: GlossLanguage;
  shared?: SharedItem;
  onAdded: (id: number) => void;
  toolbar: React.ReactNode;
}) {
  const c = usePaper();
  const [book, setBook] = useState<EpubBook | null>(null);
  const [language, setLanguage] = useState<GlossLanguage>(readerLanguage);
  const [busy, setBusy] = useState<'reading' | 'adding' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async (uri: string) => {
    setError(null);
    setBusy('reading');
    try {
      const read = readEpub(await new File(uri).bytes());
      setBook({ ...read, chapters: fitChapters(read.chapters) });
      setLanguage(bookLanguage(read.language, readerLanguage));
    } catch (e) {
      setError(failureText(e, { what: "Couldn't read the book.", next: 'Try another EPUB.' }));
    } finally {
      setBusy(null);
    }
  };

  useEffect(() => {
    if (shared?.file) void load(shared.file);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const choose = async () => {
    const picked = await DocumentPicker.getDocumentAsync({ type: ['application/epub+zip'], copyToCacheDirectory: true, multiple: false });
    if (picked.canceled || !picked.assets[0]) return;
    await load(picked.assets[0].uri);
  };

  const add = async () => {
    if (!book || busy) return;
    setError(null);
    setBusy('adding');
    try {
      const added = await api.addBook({ language, title: book.title, author: book.author, chapters: book.chapters });
      onAdded(added.id);
    } catch (e) {
      setError(failureText(e, { what: "Couldn't add the book.", next: 'Try again.' }));
      setBusy(null);
    }
  };

  const characters = book ? book.chapters.reduce((sum, ch) => sum + ch.text.length, 0) : 0;
  return (
    <Screen
      title="A book"
      largeTitle={false}
      toolbar={toolbar}
      {...sheetFooter(c, book ? <Button label="Add book" onPress={() => void add()} busy={busy === 'adding'} /> : null)}
    >
      <SheetScroll>
        <About />
        {busy === 'reading' ? <Loading /> : null}
        {!book && busy !== 'reading' ? <Button label="Choose an EPUB" variant="secondary" onPress={() => void choose()} /> : null}
        {error ? <ErrorNote message={error} /> : null}
        {book ? (
          <>
            <Card style={{ gap: space.xs }}>
              <Text style={{ ...type.headline, color: c.text }}>{book.title}</Text>
              {book.author ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{book.author}</Text> : null}
              <Text style={{ ...type.footnote, color: c.textSecondary }}>
                {`${book.chapters.length} ${book.chapters.length === 1 ? 'chapter' : 'chapters'}\n${characters.toLocaleString('en-US')} characters`}
              </Text>
            </Card>
            <Select
              label="Language"
              options={TEXT_LANGUAGE_ORDER.map(flaggedName)}
              value={flaggedName(language)}
              onChange={(v) => { const picked = TEXT_LANGUAGE_ORDER.find((l) => flaggedName(l) === v); if (picked) setLanguage(picked); }}
            />
            <View style={{ gap: space.xs }}>
              {book.chapters.slice(0, 6).map((ch, i) => (
                <Text key={i} numberOfLines={1} style={{ ...type.subhead, color: c.textSecondary }}>{`${i + 1}. ${ch.title}`}</Text>
              ))}
              {book.chapters.length > 6 ? <Text style={{ ...type.footnote, color: c.textTertiary }}>{`and ${book.chapters.length - 6} more`}</Text> : null}
            </View>
          </>
        ) : null}
      </SheetScroll>
    </Screen>
  );
}

const About = () => (
  <Help>
    Choose an EPUB without DRM, e.g. from Wolne Lektury, Project Gutenberg, Aozora Bunko or Standard Ebooks. Franki reads its chapters on your
    phone and keeps the book on your server. Nothing is translated or recorded until you open a chapter, and each one asks first with its price.
  </Help>
);

/** The page until the reader's language is known, which a book that doesn't say its own starts in. */
export function ReadBookAddSkeleton({ toolbar }: { toolbar: React.ReactNode }) {
  return (
    <Screen title="A book" largeTitle={false} toolbar={toolbar}>
      <SheetScroll>
        <Form loading gap={space.l}>
          <About />
          <Button label="Choose an EPUB" variant="secondary" onPress={nothing} />
        </Form>
      </SheetScroll>
    </Screen>
  );
}
