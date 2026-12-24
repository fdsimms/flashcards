import React from 'react';
import { useApp } from '../ui/AppContext';
import { EmptyCards } from '../ui/EmptyCards';
import { OnTable } from '../ui/look';

/** Settings, Decks and cards, Empty Cards. */
export default function EmptyCardsRoute() {
  const { repo, undo } = useApp();
  return <OnTable><EmptyCards repo={repo} undo={undo} /></OnTable>;
}
