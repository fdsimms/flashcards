import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { useApp } from '../ui/AppContext';
import { FsrsResult } from '../ui/FsrsResult';

/** What FSRS Evaluate or Optimize found (Anki options, Scheduling), as a sheet. */
export default function FsrsResultRoute() {
  const { repo } = useApp();
  const { deck, kind, result } = useLocalSearchParams<{ deck: string; kind: 'evaluate' | 'optimize'; result: string }>();
  return <FsrsResult repo={repo} deck={deck} kind={kind} result={JSON.parse(result)} />;
}
