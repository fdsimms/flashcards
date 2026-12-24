import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { DeckOverview } from '../ui/DeckOverview';
import { OnTable } from '../ui/look';

/** A deck's overview, from Overview in its menu on the deck list. */
export default function DeckOverviewRoute() {
  const { deck } = useLocalSearchParams<{ deck: string }>();
  return <OnTable><DeckOverview deck={deck} /></OnTable>;
}
