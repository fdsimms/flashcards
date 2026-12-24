import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { useApp } from '../ui/AppContext';
import { DeckCounts } from '../ui/DeckCounts';
import { OnTable } from '../ui/look';

export default function DeckCountsRoute() {
  const { decks, repo } = useApp();
  const { deck } = useLocalSearchParams<{ deck: string }>();
  return <OnTable><DeckCounts row={decks.find((r) => r.deck === deck)} repo={repo} /></OnTable>;
}
