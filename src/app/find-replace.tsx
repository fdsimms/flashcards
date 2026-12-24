import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { useApp } from '../ui/AppContext';
import { browseScope } from '../ui/browseScope';
import { FindReplace } from '../ui/FindReplace';
import { Loading, Screen } from '../ui/kit';
import { OnPaper } from '../ui/look';

/** Browse's Find and Replace, as a sheet, on the notes Browse handed it (browseScope.ts). */
export default function FindReplaceRoute() {
  const { repo, undo } = useApp();
  const { scope } = useLocalSearchParams<{ scope: string }>();
  const s = browseScope(scope);
  if (!s) return <OnPaper><Screen title="Find and replace" largeTitle={false}><Loading error="Open Find and replace from Browse again." /></Screen></OnPaper>;
  return <OnPaper><FindReplace repo={repo} undo={undo} noteIds={s.noteIds} label={s.label} /></OnPaper>;
}
