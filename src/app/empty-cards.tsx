import React from 'react';
import { useApp } from '../ui/AppContext';
import { EmptyCards } from '../ui/EmptyCards';

/** Settings, Decks and cards, Empty Cards. */
export default function EmptyCardsRoute() {
  const { repo, undo } = useApp();
  return <EmptyCards repo={repo} undo={undo} />;
}
