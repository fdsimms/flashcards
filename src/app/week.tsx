import React from 'react';
import { useApp } from '../ui/AppContext';
import { WeekReview } from '../ui/WeekReview';

export default function WeekRoute() {
  const { repo, reader } = useApp();
  return <WeekReview repo={repo} api={reader.api} decks={reader.settings?.decks ?? {}} />;
}
