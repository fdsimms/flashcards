import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { Alert, RefreshControl, ScrollView, View, type ScrollViewInstance } from 'react-native';
import { ApiError, type Api, type AudioLesson, type Language, type LessonReview } from '../../reader/api';
import { anyMaking, lessonDetail, POLL_MS, reviewMinutes, reviewSource } from '../../reader/lessons';
import { DEFAULT_LISTEN_COUNT, LISTEN_MIN, listenMinutes, listenSummary } from '../../core/listenWords';
import { EmptyState, ErrorNote, Group, Help, Loading, NavRow, Screen, SectionTitle, SwipeAction, SwipeToReveal } from '../kit';
import { LessonMakingRow } from './LessonMakingRow';
import type { NewLessonKind } from './LessonNew';
import { useListenWords } from '../useListenWords';
import { useConnectionProblem } from '../connection';
import { useApp } from '../AppContext';
import { useLessonDownloads } from './useLessonDownloads';
import { lessonItem } from '../../reader/audioQueue';
import { useQueueMenu } from '../useQueueMenu';
import { space, readable, useTheme } from '../theme';

/**
 * The Listen tab's Lessons page (ListenTab owns the tabs): audio lessons
 * (docs/read-and-listen/architecture.md, Audio lessons). New lesson's rows each open their own screen
 * (LessonNew: the review on offer, Your words, a lesson on a topic), where a lesson is asked for and the
 * server writes and speaks it in the background; under them, the lessons made so far. A lesson being made is asked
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
  /** Drawn in place of the lessons when the tab is on another page, full width so its rows of covers run to the screen's edges. The lessons keep loading behind it. */
  page?: React.ReactNode;
  onOpen: (lesson: AudioLesson) => void;
}) {
  const c = useTheme();
  const [lessons, setLessons] = useState<AudioLesson[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const router = useRouter();
  // The review on offer.
  const [review, setReview] = useState<LessonReview | null>(null);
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
      setLessons(listed.lessons);
      setReview(listed.review ?? null);
      setError(null);
    } catch (e) {
      if (languageNow.current !== language) return;
      setError(e instanceof ApiError ? e.message : "Couldn't load your lessons.");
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

  const remove = async (lesson: AudioLesson) => {
    try {
      await api.deleteLesson(lesson.id);
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't delete the lesson. Try again.");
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
        contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingBottom: space.l, gap: space.m }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
      >
        {top}
        {page ? (
          // The covers run to the screen's edges, past the gutter the lessons keep.
          <View style={{ marginHorizontal: -space.l, paddingTop: space.s, paddingBottom: space.s }}>{page}</View>
        ) : (
        <>
        <SectionTitle>New lesson</SectionTitle>
        <Group>
          {review ? (
            <NavRow first icon={{ name: 'arrow.counterclockwise', color: c.accent }} label="Review" detail={reviewSource(review)} value={`${reviewMinutes(review.phrases)} min`} onPress={() => openNew('review')} />
          ) : null}
          {words ? (
            <NavRow first={!review} icon={{ name: 'rectangle.stack', color: c.accent }} label="Your words" detail={listenSummary(words)} value={`${listenMinutes(words)} min`} onPress={() => openNew('words')} />
          ) : null}
          <NavRow first={!review && !words} icon={{ name: 'bubble.left.and.bubble.right', color: c.accent }} label="On a topic" detail="A scene you choose, with about five new words" onPress={() => openNew('topic')} />
        </Group>
        {error ? <ErrorNote message={error} onRetry={load} /> : null}
        {lessons === null && !error ? <Loading /> : null}
        {problem ? <Help>{problem === 'offline' ? "You're offline, so only lessons on this iPhone are listed." : "Couldn't reach your server, so only lessons on this iPhone are listed."}</Help> : null}
        {lessons !== null && lessons.length === 0 && !problem ? <EmptyState icon="text.bubble" title="No lessons yet" body="Choose one of the New lesson rows above to make your first." /> : null}
        {lessons !== null && lessons.length > 0 ? (
          <View onLayout={(e) => { listTop.current = e.nativeEvent.layout.y; }} style={{ gap: space.s }}>
          <SectionTitle>Your lessons</SectionTitle>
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
                    <NavRow
                      first={i === 0}
                      label={l.title}
                      detail={lessonDetail(l)}
                      // Tapping a row that's slid open closes it, rather than opening the lesson.
                      onPress={() => (openLesson === l.id ? setOpenLesson(null) : l.state === 'ready' ? onOpen(l) : confirmDelete(l))}
                      onLongPress={l.state === 'ready' ? () => queueMenu(lessonItem(l)) : undefined}
                      action={l.state === 'failed' ? { icon: 'trash', label: `Delete "${l.title}"`, onPress: () => confirmDelete(l) } : l.state === 'ready' ? downloadButton(l) : undefined}
                    />
                  </SwipeToReveal>
                )}
              </View>
            ))}
          </Group>
          </View>
        ) : null}
        </>
        )}
      </ScrollView>
    </Screen>
  );
}
