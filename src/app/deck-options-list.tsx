import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { useApp } from '../ui/AppContext';
import { DeckOptionsList } from '../ui/DeckOptionsList';
import { OnTable } from '../ui/look';

/** Every deck's options, from Settings and the Decks and cards settings page. */
export default function DeckOptionsListRoute() {
  const router = useRouter();
  const { decks, refresh } = useApp();
  // `decks` starts empty until the first load finishes, which is not the same as having no decks.
  const [loaded, setLoaded] = useState(decks.length > 0);
  // Read only when there's nothing yet: the list shows names and nesting, which every screen that
  // changes them refreshes after, and a refresh reads the whole collection on the JS thread, so
  // running it on each return from a deck's options held up the next tap.
  useEffect(() => {
    if (!loaded) refresh().finally(() => setLoaded(true));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, as the screen opens
  return <OnTable><DeckOptionsList decks={decks} loaded={loaded} onOpen={(deck) => router.push({ pathname: '/deck-options', params: { deck } })} /></OnTable>;
}
