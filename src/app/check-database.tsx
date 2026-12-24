import React from 'react';
import { useApp } from '../ui/AppContext';
import { CheckDatabase } from '../ui/CheckDatabase';
import { OnTable } from '../ui/look';

/** Settings, Decks and cards, Check Database. */
export default function CheckDatabaseRoute() {
  const { repo, sync } = useApp();
  return <OnTable><CheckDatabase repo={repo} sync={sync} /></OnTable>;
}
