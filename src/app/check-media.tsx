import React from 'react';
import { useApp } from '../ui/AppContext';
import { CheckMedia } from '../ui/CheckMedia';
import { OnTable } from '../ui/look';

/** Settings, Decks and cards, Check Media. */
export default function CheckMediaRoute() {
  const { repo, undo, sync } = useApp();
  return <OnTable><CheckMedia repo={repo} undo={undo} sync={sync} /></OnTable>;
}
