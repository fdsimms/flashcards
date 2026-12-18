import { Redirect, useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import React, { useCallback } from 'react';
import { useApp } from '../ui/AppContext';
import { leaveScreen } from '../ui/leaveScreen';
import { ReadWatch } from '../ui/reader/ReadWatch';
import { LESSONS_PATH } from '../ui/tabPaths';
import { useMiningFor } from '../ui/useMiningFor';
import { useWordAudio } from '../ui/useWordAudio';

/** Watch: a video's or an episode's text read under it as it plays, from its cover on Listen (or today's plan). */
export default function WatchRoute() {
  const router = useRouter();
  const { reader, repo } = useApp();
  const miningFor = useMiningFor();
  const playWord = useWordAudio(repo);
  // `at`: where an episode starts, in seconds, from Now Playing's Read along.
  // `list`: the playlist or channel list it was opened from (watchList.ts), which gives Watch its playlist bar. `play`: starts the video at once (the next one of a list).
  const { text, at, list, play } = useLocalSearchParams<{ text?: string; at?: string; list?: string; play?: string }>();
  const navigation = useNavigation();
  // Sets the params of this screen even while the list sheet over it is still closing, which `router.setParams` would set on the sheet.
  const onSwitch = useCallback((id: number, autoplay: boolean) => navigation.setParams({ text: String(id), at: undefined, play: autoplay ? '1' : undefined } as never), [navigation]);
  const textId = Number(text);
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
      onOpenList={() => router.push('/watch-list')}
      onPlayWord={playWord}
      miningFor={miningFor}
      onDone={() => leaveScreen(router, LESSONS_PATH)}
    />
  );
}
