import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect } from 'react';
import { deckOf } from '../reader/languages';
import { useApp } from '../ui/AppContext';
import { Loading, Screen } from '../ui/kit';
import { ReadPhoto } from '../ui/reader/ReadPhoto';
import { shareInbox } from '../ui/shareInbox';
import { useAddMinedWord } from '../ui/useAddMinedWord';
import { useWordAudio } from '../ui/useWordAudio';

/**
 * Read a photo: from New text's A photo, or a photo shared to Franki (`shared`, opened by
 * useShareInbox). A shared photo's share, and with it the photo, goes once this screen is left.
 */
export default function ReadPhotoRoute() {
  const router = useRouter();
  const { reader, repo } = useApp();
  const addWord = useAddMinedWord();
  const playWord = useWordAudio(repo);
  const { shared: sharedId } = useLocalSearchParams<{ shared?: string }>();
  const shared = shareInbox.get(sharedId);
  useEffect(() => () => { if (sharedId) shareInbox.remove(sharedId); }, [sharedId]);
  if (!reader.api) return <Redirect href="/read-settings" />;
  const language = reader.settings?.language;
  if (!language) return <Screen title="A photo" largeTitle={false}><Loading /></Screen>;
  const deck = reader.settings?.decks ? deckOf(reader.settings, language) ?? null : null;
  return (
    <ReadPhoto
      api={reader.api}
      language={language}
      shared={shared?.kind === 'photo' ? shared : undefined}
      onPlayWord={playWord}
      mining={deck ? { language, onAdd: (entry, meaning, pronunciation, heard) => addWord({ word: entry, meaning, deck, language, pronunciation, heard }) } : undefined}
      onKeep={(text, title, lang) => router.push({ pathname: '/read-write', params: { kind: 'own', text, title, language: lang } })}
      toolbar={undefined}
    />
  );
}
