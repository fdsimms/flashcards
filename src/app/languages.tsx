import React from 'react';
import { useApp } from '../ui/AppContext';
import { Languages } from '../ui/Languages';
import { OnTable } from '../ui/look';

/** Settings > Decks and cards > Languages: which ones are being learned, and which maintained. */
export default function LanguagesRoute() {
  const { repo, decks, refresh } = useApp();
  return <OnTable><Languages repo={repo} decks={decks} onChanged={refresh} /></OnTable>;
}
