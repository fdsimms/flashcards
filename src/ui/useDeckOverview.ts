import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { setCardStatesRecorded } from '../anki/changeUndo';
import { buriedInDeck, deckDescriptionText } from '../core/deckOverview';
import { failureText, NOT_IN_ANKI } from '../core/failure';
import type { Card } from '../core/types';
import { reviewWrites } from '../core/writeQueue';
import { useApp } from './AppContext';
import { haptic } from './haptics';

/**
 * What a deck's overview shows beyond its row's counts (DeckOverview.tsx, DeckPanel.tsx): its
 * description, and the cards buried today with Unbury, which joins the app's Undo (useUndo.ts). Read
 * again each time the screen shows and after an Undo or Redo.
 */
export function useDeckOverview(deck: string, name: string) {
  const { repo, refresh, undo } = useApp();
  const [description, setDescription] = useState('');
  const [buried, setBuried] = useState<Card[]>([]);
  const [hour, setHour] = useState(4);
  const busy = useRef(false);
  const load = useCallback(async () => {
    await reviewWrites.idle();
    const [notes, cards, params, cs] = await Promise.all([repo.listNotes(), repo.listCards(), repo.listDeckParams(), repo.collectionSettings()]);
    setDescription(deckDescriptionText(params.get(deck)?.description));
    setBuried(buriedInDeck(deck, notes, cards, new Date(), cs.dayStartsAtHour));
    setHour(cs.dayStartsAtHour);
  }, [repo, deck]);
  useFocusEffect(useCallback(() => { load().catch(() => undefined); }, [load, undo.version]));

  const unbury = useCallback(async () => {
    if (busy.current || !buried.length) return;
    busy.current = true;
    try {
      await reviewWrites.idle();
      const n = buried.length;
      const { result: { ankiError }, change } = await setCardStatesRecorded(repo, buried, (s) => ({ ...s, buried: false }), {
        now: new Date(), dayStartsAtHour: hour, label: 'Unbury', summary: `Unburied ${n.toLocaleString('en-US')} ${n === 1 ? 'card' : 'cards'} in ${name}.`,
      });
      haptic.success();
      undo.record(change, { strip: true });
      if (ankiError) Alert.alert("Couldn't save this change for Anki", failureText(ankiError, { next: NOT_IN_ANKI }));
    } catch (e) {
      Alert.alert("Couldn't unbury the cards", failureText(e, { next: 'Try again.' }));
    } finally {
      busy.current = false;
      await refresh();
      await load().catch(() => undefined);
    }
  }, [repo, buried, hour, name, undo.record, refresh, load]); // eslint-disable-line react-hooks/exhaustive-deps

  return { description, buried: buried.length, unbury };
}
