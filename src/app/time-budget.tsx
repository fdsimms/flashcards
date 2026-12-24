import React from 'react';
import { useApp } from '../ui/AppContext';
import { OnTable } from '../ui/look';
import { TimeBudget } from '../ui/TimeBudget';

/** Settings > Decks and cards > Daily time budget: one total of minutes a day across several decks. */
export default function TimeBudgetRoute() {
  const { repo, undo, decks, refresh } = useApp();
  if (!repo) return null;
  return <OnTable><TimeBudget repo={repo} undo={undo} decks={decks} onChanged={() => void refresh()} /></OnTable>;
}
