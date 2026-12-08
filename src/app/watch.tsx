import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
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
  const { text } = useLocalSearchParams<{ text?: string }>();
  const textId = Number(text);
  if (!reader.api || !Number.isInteger(textId)) return <Redirect href={reader.api ? LESSONS_PATH : '/read-settings'} />;
  return (
    <ReadWatch
      api={reader.api}
      textId={textId}
      onPlayWord={playWord}
      miningFor={miningFor}
      onDone={() => leaveScreen(router, LESSONS_PATH)}
    />
  );
}
