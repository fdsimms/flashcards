import { Stack, useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { RefreshControl, View } from 'react-native';
import { ApiError, type Api, type StoryListItem } from '../../reader/api';
import { storyName, storyNext, storyPlace, storyWriting } from '../../reader/stories';
import { Ghost } from '../Ghost';
import { EmptyState, ErrorNote, Group, NavRow, Screen, SectionTitle } from '../kit';
import { GhostRows } from '../Skeleton';
import { SheetScroll } from '../SheetScroll';
import { space } from '../theme';
import { BookThumb } from './Cover';

// While an episode is being written, check back this often.
const POLL_MS = 10_000;

/**
 * Every story in the language being read (docs/read-and-listen/architecture.md, Stories), from the
 * home's Your stories row: running ones, then ended. A row opens the story's page, which plays its
 * next episode and pins, ends or continues it. The + has a new one written.
 */
export function ReadStories({ api, onStory, onNew }: {
  api: Api;
  /** A story's own page. */
  onStory: (storyId: number) => void;
  /** Starts a new story (the + sheet, on Story). */
  onNew: () => void;
}) {
  const [stories, setStories] = useState<StoryListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setStories((await api.stories()).stories);
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't load your series. Pull down to try again.");
    }
  }, [api]);
  // On focus too: a story changed on its page, or an episode read, changes its row.
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const writing = !!stories?.some((s) => s.writing);
  useEffect(() => {
    if (!writing) return;
    const id = setTimeout(load, POLL_MS);
    return () => clearTimeout(id);
  }, [stories, writing, load]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const running = stories?.filter((s) => s.running) ?? [];
  const ended = stories?.filter((s) => !s.running) ?? [];

  return (
    <Screen
      title="Series"
      toolbar={(
        <Stack.Toolbar placement="right">
          <Stack.Toolbar.Button icon="plus" accessibilityLabel="Start a new series" onPress={onNew} />
        </Stack.Toolbar>
      )}
    >
      <SheetScroll gap={space.s} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}>
        {error ? <ErrorNote message={error} onRetry={refresh} /> : null}
        {!stories && !error ? (
          <Ghost style={{ gap: space.s }}>
            <SectionTitle>Running</SectionTitle>
            <GhostRows count={2} row={(i) => ({ leading: <BookThumb of={`story:${i}`} />, detail: 'Season 1\nEpisode 4 of 10\nEpisode 4 is ready' })} />
            <View style={{ gap: space.s, paddingTop: space.m }}>
              <SectionTitle>Ended</SectionTitle>
              <GhostRows count={5} row={(i) => ({ leading: <BookThumb of={`story:${i}`} />, detail: '10 episodes read' })} />
            </View>
          </Ghost>
        ) : null}
        {stories ? (
          <>
            <SectionTitle>Running</SectionTitle>
            {running.length > 0 ? (
              <Group>
                {running.map((s, i) => <StoryRow key={s.id} story={s} first={i === 0} onPress={() => onStory(s.id)} />)}
              </Group>
            ) : <EmptyState icon="books.vertical" title="No series is running" body="Tap + to start one." />}
            {ended.length > 0 ? (
              <View style={{ gap: space.s, paddingTop: space.m }}>
                <SectionTitle>Ended</SectionTitle>
                <Group>
                  {ended.map((s, i) => <StoryRow key={s.id} story={s} first={i === 0} onPress={() => onStory(s.id)} />)}
                </Group>
              </View>
            ) : null}
          </>
        ) : null}
      </SheetScroll>
    </Screen>
  );
}

function StoryRow({ story, first, onPress }: { story: StoryListItem; first: boolean; onPress: () => void }) {
  const name = storyName(story);
  const next = storyNext(story);
  const writing = storyWriting(story);
  const detail = [storyPlace(story), writing ?? next?.text].filter(Boolean).join('\n');
  return <NavRow first={first} leading={<BookThumb of={`story:${story.id}`} />} label={name} detail={detail} working={!!writing} onPress={onPress} />;
}
