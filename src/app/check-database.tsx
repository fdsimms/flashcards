import React from 'react';
import { useApp } from '../ui/AppContext';
import { CheckDatabase } from '../ui/CheckDatabase';

/** Settings, Decks and cards, Check Database. */
export default function CheckDatabaseRoute() {
  const { repo, sync } = useApp();
  return <CheckDatabase repo={repo} sync={sync} />;
}
