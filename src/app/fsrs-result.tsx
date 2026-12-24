import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { useApp } from '../ui/AppContext';
import { FsrsChangeSheet } from '../ui/FsrsChangeSheet';
import { FsrsResult } from '../ui/FsrsResult';
import { OnPaper } from '../ui/look';

/** What FSRS Evaluate or Optimize found, or a preset's last change of weights (Anki options, Scheduling), as a sheet. */
export default function FsrsResultRoute() {
  const { repo } = useApp();
  const { deck, kind, result, found } = useLocalSearchParams<{ deck: string; kind: 'evaluate' | 'optimize' | 'change'; result: string; found?: string }>();
  if (kind === 'change') return <OnPaper><FsrsChangeSheet repo={repo} deck={deck} view={JSON.parse(result)} /></OnPaper>;
  return <OnPaper><FsrsResult repo={repo} deck={deck} kind={kind} result={JSON.parse(result)} found={found === '1'} /></OnPaper>;
}
