import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Word } from '../reader/api';
import { phrasePart, phraseRange, phraseText, type PhrasePick } from '../reader/phrase';
import type { PhraseSource, SaidAt } from '../reader/phraseSource';
import { CardSentence } from './CardSentence';
import { PhraseExplanation, type PhraseAnchor, type PhraseMining } from './reader/ReaderPhrase';
import { usePhraseDrag } from './reader/usePhraseDrag';

/** What a finished conversation's screen gives the sentences in it, so a phrase in one can be asked about. */
export interface PhraseHost {
  source: (said: SaidAt, phrase: string) => PhraseSource;
  /** Add to deck for the phrase; undefined with no deck for the language. */
  mining: PhraseMining | undefined;
  /** A word the learner was missing was added from a question about their line (AskLine.tsx). */
  onWanted?: (word: { word: string; english: string }) => void;
  /** A phrase is being dragged: the screen's scrolling stops, or it would take the finger. */
  onDragging: (on: boolean) => void;
}

const Host = createContext<PhraseHost | null>(null);
export const PhraseHostProvider = Host.Provider;
export const usePhraseHost = () => useContext(Host);

/**
 * A sentence of a finished conversation, as CardSentence draws it, where holding a word and dragging to
 * another picks the phrase and opens Read & Listen's popup on it (ReaderPhrase.tsx): what it means, Ask a
 * question, Add to deck. A tap still shows a word's meaning, with Ask Claude in it for that word. The gesture
 * is the reader's (usePhraseDrag), kept to this one sentence.
 */
export function AskSentence({ host, said, ...drawn }: { host: PhraseHost; said: SaidAt } & Omit<React.ComponentProps<typeof CardSentence>, 'select'>) {
  const { words } = drawn.gloss;
  const lines = useMemo(() => [{ words }], [words]);
  const [phrase, setPhrase] = useState<PhrasePick | null>(null);
  const [asking, setAsking] = useState(false);
  const [anchor, setAnchor] = useState<PhraseAnchor | null>(null);
  const tap = useRef<(word: Word, x: number, y: number) => void>(() => undefined);
  const { dragging, wordRef, begin, lineProps, measureWord } = usePhraseDrag({ lines, setPhrase, onHeld: (word, x, y) => tap.current(word, x, y) });
  const { onDragging } = host;
  useEffect(() => {
    if (!dragging) return;
    onDragging(true);
    return () => onDragging(false);
  }, [dragging, onDragging]);
  // The words were read again (a word added to the deck since): a place in the old ones may not be one in these.
  useEffect(() => { setPhrase(null); }, [words]);
  useEffect(() => { if (!phrase) setAsking(false); }, [phrase]);

  // The popup opens beside the phrase once the drag is over.
  const range = phrase && !dragging ? phraseRange(phrase) : null;
  const key = range ? `${range.from.index}-${range.to.index}` : '';
  useEffect(() => {
    setAnchor(null);
    const first = range && words[range.from.index];
    const last = range && words[range.to.index];
    if (!first || !last) return;
    let current = true;
    void Promise.all([measureWord(first), measureWord(last)]).then(([a, b]) => {
      if (current && a && b) setAnchor({ top: a.y, bottom: b.y + b.height });
    });
    return () => { current = false; };
  }, [key, words]); // eslint-disable-line react-hooks/exhaustive-deps

  const text = phrase ? phraseText(lines, phrase) : '';
  return (
    <>
      <CardSentence
        {...drawn}
        select={{
          lineProps, wordRef, begin, tap,
          part: (index) => phrasePart(phrase, 0, index),
          ask: (index) => { setPhrase({ start: { line: 0, index }, end: { line: 0, index } }); setAsking(true); },
        }}
      />
      {text && anchor && !dragging ? (
        <PhraseExplanation key={key} source={host.source(said, text)} phrase={text} anchor={anchor} mining={host.mining} askFirst={asking} onClose={() => setPhrase(null)} />
      ) : null}
    </>
  );
}
