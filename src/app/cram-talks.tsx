import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { useApp } from '../ui/AppContext';
import { CramTalks } from '../ui/cram/CramTalks';

/** The talking points of the cram `id` (its page's Your plan). */
export default function CramTalksRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { repo, reader } = useApp();
  return <CramTalks repo={repo} api={reader.api} id={id} />;
}
