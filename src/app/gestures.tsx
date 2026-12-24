import React from 'react';
import { useApp } from '../ui/AppContext';
import { OnTable } from '../ui/look';
import { TapsAndSwipes } from '../ui/TapsAndSwipes';

/** Settings > Decks and cards > Taps and swipes: what each tap area and swipe does in Review. */
export default function GesturesRoute() {
  const { repo } = useApp();
  return <OnTable><TapsAndSwipes repo={repo} /></OnTable>;
}
