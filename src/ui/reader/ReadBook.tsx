import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import { Stack } from 'expo-router';
import { failureText } from '../../core/failure';
import type { Api, BookDetail, ChapterPreview } from '../../reader/api';
import { chapterDetail, nextChapter } from '../../reader/books';
import { costText } from '../../reader/ownText';
import { haptic } from '../haptics';
import { Button, Card, Divider, ErrorNote, Group, Help, Icon, Loading, Meter, Screen, Tappable, Text } from '../kit';
import { SheetScroll } from '../SheetScroll';
import { space, type, usePaper, useTheme } from '../theme';
import { BookShape, useCoverColor } from './Cover';

/** While a chapter is being made, the book is asked again this often. */
const MAKING_POLL_MS = 5000;

type Asking = { index: number; preview: ChapterPreview | null; busy: boolean };

/**
 * A book (src/reader/books.ts): its chapters, each with how much of it the deck knows now and how long
 * it takes, ticked once read, the next one marked. A chapter opened already opens in the reader; one
 * not opened yet shows what opening it gives and costs, read only (translated and glossed) or read and
 * listen (recorded too), and is made into texts in the background.
 */
export function ReadBook({ api, bookId, onOpenText, onRemoved }: {
  api: Api;
  bookId: number;
  /** Opens a chapter's text in the reader, with the chapter's texts after it for Next. */
  onOpenText: (textId: number, after: number[]) => void;
  onRemoved: () => void;
}) {
  const c = usePaper();
  const color = useCoverColor(`book:${bookId}`);
  const [book, setBook] = useState<BookDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState<Asking | null>(null);
  const latest = useRef(0);

  const load = useCallback(async () => {
    const mine = ++latest.current;
    try {
      const got = await api.book(bookId);
      if (mine === latest.current) { setBook(got); setError(null); }
    } catch (e) {
      if (mine === latest.current) setError(failureText(e, { what: "Couldn't open the book.", next: 'Try again.' }));
    }
  }, [api, bookId]);
  useEffect(() => { void load(); }, [load]);

  // A chapter being made is ready in a few minutes: the book is asked again until none is.
  const making = !!book?.chapters.some((ch) => ch.state === 'making');
  useEffect(() => {
    if (!making) return;
    const timer = setInterval(() => void load(), MAKING_POLL_MS);
    return () => clearInterval(timer);
  }, [making, load]);

  const tap = async (index: number) => {
    const chapter = book?.chapters[index];
    if (!chapter) return;
    haptic.tap();
    if ((chapter.state === 'ready' || chapter.state === 'read') && chapter.text_id !== null) {
      onOpenText(chapter.text_id, chapter.unread.filter((t) => t !== chapter.text_id));
      return;
    }
    if (chapter.state !== 'new') return;
    setError(null);
    setAsking({ index, preview: null, busy: false });
    try {
      const preview = await api.chapterPreview(bookId, index);
      setAsking((a) => (a && a.index === index ? { ...a, preview } : a));
    } catch (e) {
      setAsking(null);
      setError(failureText(e, { what: "Couldn't count the chapter.", next: 'Try again.' }));
    }
  };

  const open = async (listen: boolean) => {
    if (!asking || asking.busy) return;
    setAsking({ ...asking, busy: true });
    try {
      await api.openChapter(bookId, asking.index, listen);
      haptic.success();
      setAsking(null);
      await load();
    } catch (e) {
      setAsking((a) => (a ? { ...a, busy: false } : a));
      setError(failureText(e, { what: "Couldn't open the chapter.", next: 'Try again.' }));
    }
  };

  const remove = () => {
    Alert.alert('Remove this book?', "The chapters you've opened stay in Your texts.", [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          api.removeBook(bookId).then(onRemoved, (e: unknown) => setError(failureText(e, { what: "Couldn't remove the book.", next: 'Try again.' })));
        },
      },
    ]);
  };

  const following = book ? nextChapter(book) : null;
  const chapter = asking && book ? book.chapters[asking.index] : null;
  return (
    <Screen
      title={book?.title ?? 'Book'}
      largeTitle={false}
      toolbar={(
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Button icon="trash" accessibilityLabel="Remove this book" onPress={remove} />
        </Stack.Toolbar>
      )}
    >
      <SheetScroll top={book ? <BookShape color={color} size="large"><BookFace book={book} /></BookShape> : undefined}>
        {error ? <ErrorNote message={error} onRetry={book ? undefined : () => void load()} /> : null}
        {!book ? (error ? null : <Loading />) : (
          <>
            {asking && chapter ? (
              <Card style={{ gap: space.s }}>
                <Text style={{ ...type.headline, color: c.text }}>{chapter.title}</Text>
                {asking.preview ? (
                  <>
                    <Text style={{ ...type.subhead, color: c.textSecondary }}>
                      {`${asking.preview.characters.toLocaleString('en-US')} characters\n${Math.round(asking.preview.coverage * 100)}% of its words known\n${asking.preview.new_count} you don't know yet`}
                    </Text>
                    <Meter value={asking.preview.coverage} color={c.good} label={`${Math.round(asking.preview.coverage * 100)}% known`} />
                    <Help>{`Read only translates and glosses it (${costText(asking.preview.read_usd).toLowerCase()}). Read and listen records it too (${costText(asking.preview.listen_usd).toLowerCase()}). It's added to Your texts as this book's chapter.`}</Help>
                    <View style={{ flexDirection: 'row', gap: space.s }}>
                      <View style={{ flex: 1 }}><Button label="Read only" variant="secondary" disabled={asking.busy} onPress={() => void open(false)} /></View>
                      <View style={{ flex: 1 }}><Button label="Read and listen" busy={asking.busy} onPress={() => void open(true)} /></View>
                    </View>
                    <Button label="Cancel" variant="tinted" disabled={asking.busy} onPress={() => setAsking(null)} />
                  </>
                ) : <Loading />}
              </Card>
            ) : null}
            <Group>
              {book.chapters.map((ch, i) => (
                <Tappable
                  key={ch.index}
                  onPress={() => void tap(ch.index)}
                  accessibilityRole="button"
                  accessibilityLabel={`${ch.title}. ${chapterDetail(ch)}${ch.index === following ? '. Next' : ''}`}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.m, paddingHorizontal: space.l }}
                >
                  {i === 0 ? null : <Divider inset={space.l + 22 + space.m} />}
                  <View style={{ width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: ch.state === 'read' ? c.good : 'transparent', borderWidth: 2, borderColor: ch.state === 'read' ? c.good : c.border }}>
                    {ch.state === 'read' ? <Icon name="checkmark" size={11} color={c.onRating} weight="bold" /> : null}
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text numberOfLines={2} style={{ ...type.subhead, fontWeight: '500', color: c.text }}>{ch.title}</Text>
                    <Text style={{ ...type.footnote, color: c.textSecondary }}>{chapterDetail(ch)}</Text>
                  </View>
                  {ch.index === following ? <Text style={{ ...type.caption, fontWeight: '700', color: c.accentInk }}>Next</Text> : <Icon name="chevron.right" size={13} color={c.textTertiary} />}
                </Tappable>
              ))}
            </Group>
            <Help>This is based on your deck today, so it goes up as you learn more words.</Help>
          </>
        )}
      </SheetScroll>
    </Screen>
  );
}

function BookFace({ book }: { book: BookDetail }) {
  const c = useTheme();
  return (
    <View style={{ paddingVertical: space.xl, paddingHorizontal: space.l, gap: space.s }}>
      <Text accessibilityRole="header" style={{ ...type.heroLong, color: c.text }}>{book.title}</Text>
      {book.author ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{book.author}</Text> : null}
      <Text style={{ ...type.subhead, fontWeight: '600', color: c.text }}>{`${book.chapters.length} ${book.chapters.length === 1 ? 'chapter' : 'chapters'}`}</Text>
    </View>
  );
}
