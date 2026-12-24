import React from 'react';
import { useApp } from '../ui/AppContext';
import { OnTable } from '../ui/look';
import { SchedulingSettings } from '../ui/SchedulingSettings';

/** Settings > Decks and cards > Scheduling: Anki's collection-wide scheduling preferences. */
export default function SchedulingRoute() {
  const { repo, refresh, undo } = useApp();
  return <OnTable><SchedulingSettings repo={repo} undo={undo} onSaved={() => void refresh()} /></OnTable>;
}
