import { useEffect, useState } from 'react';
import { notesStillThere } from '../core/noteEditing';
import type { GlossLanguage, Word } from '../reader/api';
import { deckOf } from '../reader/languages';
import { wordInDeck } from '../reader/noteQueue';
import { useApp } from './AppContext';

/**
 * Whether the phone's collection has a note for a word the server called unknown: a word in the deck
 * that isn't studied yet (a new card, a Tier 2 word). The server's `deck` flag only covers studied
 * notes, so without this a tapped word reads "Not in your deck" and offers Add to deck, and the
 * note editor then refuses it as a duplicate. Asked when the word is tapped, not for every card on
 * screen: the notes are read only for an unknown word. Matches the dictionary form too (`snø` for
 * `snøen`), by the same check the save refuses a duplicate by (`wordInDeck`). False until answered.
 */
export function useDeckHasWord(word: Pick<Word, 'text' | 'lemma' | 'status' | 'deck'> | undefined, language: GlossLanguage | undefined): boolean {
  return useDeckLookup(word, language).has;
}

/** `useDeckHasWord` with whether the answer is still on its way, so a popup can wait for it instead of resizing when it lands. */
export function useDeckLookup(word: Pick<Word, 'text' | 'lemma' | 'status' | 'deck'> | undefined, language: GlossLanguage | undefined): { has: boolean; pending: boolean } {
  const { repo, reader } = useApp();
  const deck = language ? deckOf(reader.settings, language) : undefined;
  const text = word?.text;
  const lemma = word?.lemma;
  const asks = !!word && !!deck && word.status === 'unknown' && !word.deck;
  const [found, setFound] = useState<{ key: string; has: boolean } | null>(null);
  const key = `${deck}|${text}|${lemma}`;
  useEffect(() => {
    if (!asks || !deck || !text) return;
    let live = true;
    Promise.all([repo.listNotes(), repo.listCards()]).then(([notes, cards]) => {
      if (!live) return;
      const there = notesStillThere(notes, cards);
      const spellings = [lemma, text].filter((w): w is string => !!w);
      setFound({ key, has: spellings.some((w) => wordInDeck(there, deck, w) !== undefined) });
    }, () => { if (live) setFound({ key, has: false }); });
    return () => { live = false; };
  }, [asks, deck, text, lemma, key, repo]);
  // An answer for another word (the tap moved on) doesn't count.
  const answered = found?.key === key;
  return { has: asks && answered && found.has, pending: asks && !answered };
}
