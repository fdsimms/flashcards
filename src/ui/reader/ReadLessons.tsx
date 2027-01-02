import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Alert, ScrollView, View, type ScrollViewInstance } from 'react-native';
import { ApiError, type Api, type AudioLesson, type Language, type LessonReview } from '../../reader/api';
import { anyMaking, POLL_MS, reviewMinutes, reviewSource } from '../../reader/lessons';
import { ghostWords, nothing } from '../../core/ghost';
import { DEFAULT_LISTEN_COUNT, LISTEN_MIN, listenMinutes, listenSummary } from '../../core/listenWords';
import { Ghost } from '../Ghost';
import { EmptyState, ErrorNote, Group, Help, Screen, Section, SwipeAction, SwipeToReveal, Text } from '../kit';
import { SheetBody, TableSheet } from '../TableSheet';
import { LessonMakingRow } from './LessonMakingRow';
import type { NewLessonKind } from './LessonNew';
import { LessonRow } from './LessonRow';
import { NewLessonCards, type NewLesson } from './NewLessonCards';
import { useListenWords } from '../useListenWords';
import { useConnectionProblem } from '../connection';
import { useApp } from '../AppContext';
import { useLessonDownloads } from './useLessonDownloads';
import { lessonItem } from '../../reader/audioQueue';
import { useQueueMenu } from '../useQueueMenu';
import { space, readable, type, useTheme } from '../theme';
import { usePullToSearch } from '../spotlight/usePullToSearch';
import { PlayerRoom } from './tabPlayerStore';

/**
 * The Listen tab's Lessons page (ListenTab owns the tabs): audio lessons
 * (docs/read-and-listen/architecture.md, Audio lessons). New lesson's cards, on the table, each open their own screen
 * (LessonNew: the review on offer, Your words, a lesson on a topic), where a lesson is asked for and the
 * server writes and speaks it in the background; under them on the sheet, the lessons made so far. A lesson being made is asked
 * about every few seconds until it's ready or failed. Opening one plays it (ReadLesson.tsx).
 * Nothing here grades a card or writes a note.
 */
export function ReadLessons({ api, language, toolbar, top, page, onOpen }: {
  api: Api;
  language: Language;
  /** The header's language menu. */
  toolbar?: React.ReactNode;
  /** The segments that switch pages, drawn first on every page. */
  top?: React.ReactNode;
  /** Drawn in place of the lessons when the tab is on another page, with its own sheet. The lessons keep loading behind it. */
  page?: React.ReactNode;
  onOpen: (lesson: AudioLesson) => void;
}) {
  const c = useTheme();
  // What was read last, and in which language: after a new flag, nothing of the old one's is listed.
  const [read, setRead] = useState<{ language: Language; lessons: AudioLesson[]; review: LessonReview | null } | null>(null);
  const shown = read?.language === language ? read : null;
  const lessons = shown?.lessons ?? null;
  // The review on offer.
  const review = shown?.review ?? null;
  const [failed, setFailed] = useState<{ language: Language; message: string } | null>(null);
  const error = failed?.language === language ? failed.message : null;
  const pullToSearch = usePullToSearch();
  const router = useRouter();
  // The row slid open on its Delete action; one at a time.
  const [openLesson, setOpenLesson] = useState<number | null>(null);
  // The language's deck, which Your words picks from; missing from a server older than the deck setting.
  const deck = useApp().reader.settings?.decks?.[language];
  const yourWords = useListenWords(deck, DEFAULT_LISTEN_COUNT);
  const downloadButton = useLessonDownloads(api);
  const queueMenu = useQueueMenu();
  const problem = useConnectionProblem();
  const scroller = useRef<ScrollViewInstance>(null);
  // Where the list of lessons starts in the scroll view, and which lessons were being made at the last load.
  const listTop = useRef(0);
  const wasMaking = useRef<Set<number>>(new Set());
  const headerHeight = useHeaderHeight();

  // The language shown now: a load for another one (a poll in flight as the language changed) is dropped.
  const languageNow = useRef(language);
  languageNow.current = language;
  const load = useCallback(async () => {
    try {
      const listed = await api.lessons(language);
      if (languageNow.current !== language) return;
      setRead({ language, lessons: listed.lessons, review: listed.review ?? null });
      setFailed(null);
    } catch (e) {
      if (languageNow.current !== language) return;
      setFailed({ language, message: e instanceof ApiError ? e.message : "Couldn't load your lessons." });
    }
  }, [api, language]);
  // Read again each time the tab comes back into view: a lesson asked for on a New lesson screen shows being made.
  const reloadWords = yourWords.reload;
  useFocusEffect(useCallback(() => { load(); reloadWords(); }, [load, reloadWords]));

  // Checked again while one is being made, and not otherwise.
  const making = lessons !== null && anyMaking(lessons);
  useEffect(() => {
    if (!making) return;
    const timer = setInterval(load, POLL_MS);
    return () => clearInterval(timer);
  }, [making, load]);

  // When a lesson being made turns ready, bring the list to the top of the screen so it's in view.
  // (iOS insets the content by the header, so the offset is taken from below it.)
  useEffect(() => {
    if (lessons === null) return;
    const finished = lessons.some((l) => l.state === 'ready' && wasMaking.current.has(l.id));
    wasMaking.current = new Set(lessons.filter((l) => l.state === 'making').map((l) => l.id));
    if (finished) requestAnimationFrame(() => scroller.current?.scrollTo({ y: listTop.current - headerHeight - space.m, animated: true }));
  }, [lessons, headerHeight]);

  const openNew = (kind: NewLessonKind) => router.push({ pathname: '/lesson-new', params: { kind, language, ...(kind === 'review' && review ? { review: JSON.stringify(review) } : {}) } });
  const words = yourWords.words && yourWords.words.length >= LISTEN_MIN ? yourWords.words : null;
  const reading = lessons === null && !error;
  const newLessons: NewLesson[] = [
    // Most days have both, so their cards are there while it's found out what's in them.
    ...(reading ? [{ kind: 'review' as const, icon: 'arrow.counterclockwise' as const, title: 'Review', detail: ghostWords(24), minutes: 8, loading: true }] : review ? [{ kind: 'review' as const, icon: 'arrow.counterclockwise' as const, title: 'Review', detail: reviewSource(review), minutes: reviewMinutes(review.phrases) }] : []),
    ...(deck && !yourWords.words ? [{ kind: 'words' as const, icon: 'rectangle.stack' as const, title: 'Your words', detail: ghostWords(24), minutes: 8, loading: true }] : words ? [{ kind: 'words' as const, icon: 'rectangle.stack' as const, title: 'Your words', detail: listenSummary(words), minutes: listenMinutes(words) }] : []),
    { kind: 'topic', icon: 'bubble.left.and.bubble.right', title: 'On a topic', detail: 'A scene you choose' },
  ];

  const remove = async (lesson: AudioLesson) => {
    try {
      await api.deleteLesson(lesson.id);
      await load();
    } catch (e) {
      setFailed({ language, message: e instanceof ApiError ? e.message : "Couldn't delete the lesson. Try again." });
    }
  };

  // A lesson that failed has nothing to play, so tapping it offers to delete it; swiping a row does too.
  const confirmDelete = (lesson: AudioLesson) => {
    const why = lesson.state === 'failed' ? `"${lesson.title}" didn't finish, so there's nothing to play.` : `"${lesson.title}" will be deleted from your server and this iPhone. This can't be undone.`;
    Alert.alert('Delete this lesson?', why, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => remove(lesson) },
    ]);
  };

  return (
    <Screen title="Listen" toolbar={toolbar}>
      <ScrollView
        ref={scroller}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ ...readable, paddingTop: space.s }}
        refreshControl={pullToSearch}
      >
        {top}
        {page ?? (
        <>
        <View style={{ paddingHorizontal: space.l, paddingTop: space.s, paddingBottom: space.l, gap: space.m }}>
          <Text accessibilityRole="header" style={{ ...type.sheetTitle, color: c.text, paddingHorizontal: space.xs }}>New lesson</Text>
          <NewLessonCards lessons={newLessons} onOpen={openNew} />
        </View>
        <View onLayout={(e) => { listTop.current = e.nativeEvent.layout.y; }}>
        <TableSheet><SheetBody>
        {error ? <ErrorNote message={error} onRetry={load} /> : null}
        {reading ? (
          <Ghost>
            <Section title="Your lessons">
              <Group>
                {[20, 28, 16, 24, 30].map((n, i) => <LessonRow key={i} first={i === 0} lesson={{ id: i, language, scene: '', title: ghostWords(n), state: 'ready', error: '', duration_ms: 540_000, created_at: '2026-01-10T12:00:00', phrases: [], dialogue: [] }} action={{ icon: 'arrow.down.circle', label: '', onPress: nothing }} onPress={nothing} />)}
              </Group>
            </Section>
          </Ghost>
        ) : null}
        {problem ? <Help>{problem === 'offline' ? "You're offline, so only lessons on this iPhone are listed." : "Couldn't reach your server, so only lessons on this iPhone are listed."}</Help> : null}
        {lessons !== null && lessons.length === 0 && !problem ? <EmptyState icon="text.bubble" title="No lessons yet" body="Choose one of the New lesson cards above to make your first." /> : null}
        {lessons !== null && lessons.length > 0 ? (
          <Section title="Your lessons">
          <Group>
            {lessons.map((l, i) => (
              <View key={l.id}>
                {l.state === 'making' ? (
                  <LessonMakingRow lesson={l} first={i === 0} />
                ) : (
                  <SwipeToReveal
                    open={openLesson === l.id}
                    onOpenChange={(open) => setOpenLesson(open ? l.id : null)}
                    onFullSwipe={() => confirmDelete(l)}
                    action={<SwipeAction destructive icon="trash" label="Delete" accessibilityLabel={`Delete "${l.title}"`} onPress={() => { setOpenLesson(null); confirmDelete(l); }} />}
                  >
                    <LessonRow
                      lesson={l}
                      first={i === 0}
                      // Tapping a row that's slid open closes it, rather than opening the lesson.
                      onPress={() => (openLesson === l.id ? setOpenLesson(null) : l.state === 'ready' ? onOpen(l) : confirmDelete(l))}
                      onLongPress={l.state === 'ready' ? () => queueMenu(lessonItem(l)) : undefined}
                      action={l.state === 'failed' ? { icon: 'trash', label: `Delete "${l.title}"`, onPress: () => confirmDelete(l) } : downloadButton(l)}
                    />
                  </SwipeToReveal>
                )}
              </View>
            ))}
          </Group>
          </Section>
        ) : null}
        </SheetBody></TableSheet>
        </View>
        </>
        )}
        <PlayerRoom />
      </ScrollView>
    </Screen>
  );
}
