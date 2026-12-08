import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { deckOf } from '../reader/languages';
import { useApp } from '../ui/AppContext';
import { leaveScreen } from '../ui/leaveScreen';
import { ReadWatch } from '../ui/reader/ReadWatch';
import { LESSONS_PATH } from '../ui/tabPaths';
import { useAddMinedWord } from '../ui/useAddMinedWord';
import { useWordAudio } from '../ui/useWordAudio';

/** Watch: a video's or an episode's text read under it as it plays, from its cover on Listen (or today's plan). */
export default function WatchRoute() {
  const router = useRouter();
  const { reader, repo } = useApp();
  const addWord = useAddMinedWord();
  const playWord = useWordAudio(repo);
  // `at`: where an episode starts, in seconds, from Now Playing's Read along.
  const { text, at } = useLocalSearchParams<{ text?: string; at?: string }>();
  const textId = Number(text);
  if (!reader.api || !Number.isInteger(textId)) return <Redirect href={reader.api ? LESSONS_PATH : '/read-settings'} />;
  // `decks` is missing from a server older than the deck setting.
  const language = reader.settings?.language;
  const deck = language && reader.settings?.decks ? deckOf(reader.settings, language) ?? null : null;
  return (
    <ReadWatch
      api={reader.api}
      textId={textId}
      at={Number(at) > 0 ? Number(at) : undefined}
      onPlayWord={playWord}
      mining={language && deck ? { language, onAdd: (entry, meaning, pronunciation, heard) => addWord({ word: entry, meaning, deck, language, pronunciation, heard }) } : undefined}
      onDone={() => leaveScreen(router, LESSONS_PATH)}
    />
  );
}
