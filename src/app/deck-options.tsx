import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { useApp } from '../ui/AppContext';
import { DeckOptions } from '../ui/DeckOptions';
import { OnTable } from '../ui/look';
import { deckOptionPage } from '../core/deckOptionPages';
import { useRecorder } from '../ui/useRecorder';

export default function DeckOptionsRoute() {
  const router = useRouter();
  const { repo } = useApp();
  const recorder = useRecorder();
  const { deck, page } = useLocalSearchParams<{ deck: string; page?: string }>();
  return <OnTable><DeckOptions repo={repo} deck={deck} page={deckOptionPage(page)} onPage={(p) => router.push({ pathname: '/deck-options', params: { deck, page: p } })} onCustomStudy={() => router.push({ pathname: '/custom-study', params: { deck } })} onSkillCards={() => router.push({ pathname: '/skill-cards', params: { deck } })} onEarTraining={() => router.push('/ear-training')} onBrowse={() => router.push({ pathname: '/browse', params: { deck } })} onAnkiOptions={() => router.push({ pathname: '/deck-preset', params: { deck } })} onNativeRecordings={() => router.push({ pathname: '/deck-native', params: { deck } })} recorder={recorder} /></OnTable>;
}
