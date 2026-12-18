import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { useApp } from '../ui/AppContext';
import { browseScope } from '../ui/browseScope';
import { FindDuplicates } from '../ui/FindDuplicates';
import { Loading, Screen } from '../ui/kit';

/** Browse's Find Duplicates, on the notes Browse handed it (browseScope.ts). */
export default function FindDuplicatesRoute() {
  const { repo, undo, openNoteEditor } = useApp();
  const { scope } = useLocalSearchParams<{ scope: string }>();
  const s = browseScope(scope);
  if (!s) return <Screen title="Find duplicates"><Loading error="Open Find duplicates from Browse again." /></Screen>;
  return <FindDuplicates repo={repo} undo={undo} noteIds={s.noteIds} label={s.label} onEditNote={openNoteEditor} />;
}
