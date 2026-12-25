import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { useApp } from '../ui/AppContext';
import { OnTable } from '../ui/look';
import { ReadLanguage } from '../ui/reader/ReadLanguage';

/** The current Read & Listen language's settings, from the shelf's gear button. */
export default function ReadLanguageRoute() {
  const router = useRouter();
  const { reader, decks } = useApp();
  const { setting } = useLocalSearchParams<{ setting?: string }>();
  if (!reader.api) return <Redirect href="/read-settings" />;
  const language = reader.settings?.language ?? 'th';
  return (
    <OnTable>
      <ReadLanguage
        api={reader.api}
        known={reader.settings}
        deckNames={decks.map((d) => d.deck)}
        setting={setting}
        onSettings={reader.setSettings}
        onVoices={() => router.push({ pathname: '/read-voices', params: { language } })}
        onGrammar={() => router.push('/read-grammar')}
        onVocabCheck={() => router.push('/read-vocab-check')}
        onLevel={() => router.push('/read-level')}
      />
    </OnTable>
  );
}
