import { Redirect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import React, { useCallback } from 'react';
import { isKnownLanguage } from '../reader/languages';
import { watchTarget, type QueueItem } from '../reader/watchPlaylist';
import { useApp } from '../ui/AppContext';
import { leaveScreen } from '../ui/leaveScreen';
import { OnTable } from '../ui/look';
import { ReadWatch } from '../ui/reader/ReadWatch';
import { WatchVideo } from '../ui/reader/WatchVideo';
import { LESSONS_PATH } from '../ui/tabPaths';
import { useMiningFor } from '../ui/useMiningFor';
import { useWordAudio } from '../ui/useWordAudio';

/**
 * Watch: a video's or an episode's text read under it as it plays, from its cover on Listen (or today's
 * plan); or a playlist's video with no text yet (`video`, in `language`), which plays without one.
 */
export default function WatchRoute() {
  return <OnTable><Watch /></OnTable>;
}

function Watch() {
  const router = useRouter();
  const { reader, repo } = useApp();
  const miningFor = useMiningFor();
  const playWord = useWordAudio(repo);
  // `at`: where it starts, in seconds, from a show's page, a video whose lines came ready while it played, or the mini player's way back to a video.
  // `list`: the playlist or channel list it was opened from (watchList.ts), which gives Watch its playlist bar. `play`: starts the video at once (the next one of a list).
  const { text, video, language, at, list, play } = useLocalSearchParams<{ text?: string; video?: string; language?: string; at?: string; list?: string; play?: string }>();
  const navigation = useNavigation();
  // Sets the params of this screen even while the list sheet over it is still closing, which `router.setParams` would set on the sheet.
  const onSwitch = useCallback((item: QueueItem, autoplay: boolean) => {
    const target = watchTarget(item);
    navigation.setParams({ text: undefined, video: undefined, ...target, at: undefined, play: autoplay ? '1' : undefined } as never);
  }, [navigation]);
  const onReady = useCallback((textId: number, from: number, playing: boolean) => {
    navigation.setParams({ text: String(textId), video: undefined, at: from > 1 ? String(Math.floor(from)) : undefined, play: playing ? '1' : undefined } as never);
  }, [navigation]);
  const onOpenList = () => router.push('/watch-list');
  // The player moved on: to the next episode's text, or to Now Playing for something with none.
  const onFollow = useCallback((next: number | null) => {
    if (next !== null) navigation.setParams({ text: String(next), video: undefined, at: undefined, list: undefined, play: undefined } as never);
    else { leaveScreen(router, LESSONS_PATH); router.push('/now-playing'); }
  }, [navigation, router]);
  const textId = Number(text);
  if (reader.api && !text && video && language && isKnownLanguage(language)) {
    return (
      <WatchVideo
        // A new video starts the screen afresh.
        key={video}
        api={reader.api}
        videoId={video}
        language={language}
        list={list}
        autoplay={play === '1'}
        startAt={Number(at) > 0 ? Number(at) : undefined}
        onSwitch={onSwitch}
        onReady={onReady}
        onOpenList={onOpenList}
      />
    );
  }
  if (!reader.api || !Number.isInteger(textId)) return <Redirect href={reader.api ? LESSONS_PATH : '/read-settings'} />;
  return (
    <ReadWatch
      // A new video starts the screen afresh: its lines, position and loop all belong to the last one.
      key={textId}
      api={reader.api}
      textId={textId}
      at={Number(at) > 0 ? Number(at) : undefined}
      list={list}
      autoplay={play === '1'}
      onSwitch={onSwitch}
      onFollow={onFollow}
      onOpenList={onOpenList}
      onPlayWord={playWord}
      miningFor={miningFor}
      onDone={() => leaveScreen(router, LESSONS_PATH)}
    />
  );
}
