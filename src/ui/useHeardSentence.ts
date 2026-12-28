import { useEffect, useRef } from 'react';
import { speechLangFor } from '../core/cards';
import type { Card, DeckSettings, Note } from '../core/types';
import { mayPlaySentence, sentenceFor, type HeardSentence } from '../reader/heardSentence';
import type { SentenceGloss } from './useCardGlosses';

/** How many of the cards coming up have their sentence recorded ahead, so none waits for its voice. */
const PREPARE = 3;

/**
 * The sentence the listening card on screen plays in place of its word, or null (reader/heardSentence.ts).
 * It's settled as the card comes up and kept for that showing: the server's answer about a sentence's words can
 * arrive while the card is up, and a card that has played its word must not turn into another question.
 * The sentences of the next cards are recorded ahead (`prepare`).
 */
export function useHeardSentence({ showing, card, note, upcoming, notes, settings, glossFor, soundsLikeAnother, prepare }: {
  /** Review's key for this showing of the card. */
  showing: string | undefined;
  card: Card | undefined;
  note: Note | undefined;
  /** The session's cards in the order they come up. */
  upcoming: Card[] | undefined;
  notes: Map<string, Note>;
  settings: Map<string, DeckSettings>;
  glossFor: (card: Card, note: Note) => SentenceGloss[];
  soundsLikeAnother: (note: Note) => boolean;
  prepare: (text: string, speech: string) => void;
}): HeardSentence | null {
  const decide = (cd: Card, n: Note): HeardSentence | null => {
    const alike = soundsLikeAnother(n);
    if (!mayPlaySentence(cd, alike) || !speechLangFor(n)) return null;
    const glosses = glossFor(cd, n);
    return sentenceFor(cd, n, settings, (text) => glosses.find((g) => !g.parts && g.words.map((w) => w.text).join('') === text)?.words, alike);
  };
  const settled = useRef<{ showing: string | undefined; heard: HeardSentence | null }>({ showing: undefined, heard: null });
  if (settled.current.showing !== showing) settled.current = { showing, heard: card && note ? decide(card, note) : null };

  useEffect(() => {
    if (!upcoming) return;
    let made = 0;
    for (const cd of upcoming) {
      if (made >= PREPARE) return;
      const n = cd.kind === 'audio' ? notes.get(cd.noteId) : undefined;
      const heard = n && decide(cd, n);
      if (!n || !heard) continue;
      prepare(heard.text, speechLangFor(n)!);
      made++;
    }
  }, [showing]); // eslint-disable-line react-hooks/exhaustive-deps

  return settled.current.heard;
}
