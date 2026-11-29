import React from 'react';
import { useApp } from '../ui/AppContext';
import { TapsAndSwipes } from '../ui/TapsAndSwipes';

/** Settings > Decks and cards > Taps and swipes: what each tap area and swipe does in Review. */
export default function GesturesRoute() {
  const { repo } = useApp();
  return <TapsAndSwipes repo={repo} />;
}
