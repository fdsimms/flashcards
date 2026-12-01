import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { useApp } from '../ui/AppContext';
import { FsrsChangeSheet } from '../ui/FsrsChangeSheet';
import { FsrsResult } from '../ui/FsrsResult';

/** What FSRS Evaluate or Optimize found, or a preset's last change of weights (Anki options, Scheduling), as a sheet. */
export default function FsrsResultRoute() {
  const { repo } = useApp();
  const { deck, kind, result, found } = useLocalSearchParams<{ deck: string; kind: 'evaluate' | 'optimize' | 'change'; result: string; found?: string }>();
  if (kind === 'change') return <FsrsChangeSheet repo={repo} deck={deck} view={JSON.parse(result)} />;
  return <FsrsResult repo={repo} deck={deck} kind={kind} result={JSON.parse(result)} found={found === '1'} />;
}
