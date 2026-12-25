import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Card, Note } from '../core/types';
import type { GlossLanguage } from '../reader/api';
import { cardLanguage } from '../reader/cardGlosses';
import { canAdd, contextAround, markSpan, wordIn } from '../reader/lookUp';
import { saidAs } from '../reader/wordAudio';
import type { PageWord } from './CardWebView';
import { glossText } from './lookUpCache';
import { GlossPopover, type Tapped } from './reader/GlossPopover';
import type { CardGlossing } from './useCardGlosses';

/**
 * Look it up on an Anki-template card (src/reader/lookUp.ts): a word held on the question side, or
 * tapped on the answer side (CardWebView's `onLookUp`), shown in the popover a card's sentence uses
 * (GlossPopover), with its meaning in the sense of the text around it, and filled on the page while that's open. Only a card in a deck whose
 * language Read & Listen has, while it's on (`glossing`); `onLookUp` is undefined otherwise, so the
 * page doesn't listen for words at all. Nothing here grades a card.
 */
export function usePageLookUp(glossing: CardGlossing | undefined, card: Card | null | undefined, note: Note | undefined) {
  const language: GlossLanguage | null = glossing && card && note ? cardLanguage(card, note, glossing.glossDecks) : null;
  const [tapped, setTapped] = useState<(Tapped & { language: GlossLanguage; context: string; mark: PageWord['mark'] }) | null>(null);
  // The latest tap only: one answered after another was made is dropped.
  const seq = useRef(0);
  // Nor one for a card that has since gone.
  useEffect(() => () => { seq.current++; }, [card?.id]);
  const looked = useRef(new Map<string, string>());

  const onLookUp = useMemo(() => {
    if (!glossing || !language) return undefined;
    return (found: PageWord) => {
      const mine = ++seq.current;
      const context = contextAround(found.context, found.word);
      // Filled at once, so the tap shows while the meaning is on its way.
      found.mark({ from: found.from, to: found.to });
      glossText(glossing.api, language, context)
        .catch(() => null)
        .then((words) => {
          if (mine !== seq.current) return;
          const word = wordIn(words ?? [], found.word);
          found.mark(markSpan(found.text, found.from, found.to, word.text));
          setTapped({ word, x: found.x, y: found.y, language, context, mark: found.mark });
        });
    };
  }, [glossing, language]);

  const close = () => {
    tapped?.mark(null);
    setTapped(null);
  };

  const popover = glossing ? (
    <GlossPopover
      tapped={tapped}
      wordLanguage={tapped?.language}
      grammar={null}
      api={glossing.api}
      grammarChosen={{}}
      onGrammarChosen={() => undefined}
      flagged={false}
      onToggleFlag={null}
      onPlay={() => { if (tapped) glossing.onPlayWord(tapped.word.text, tapped.language, saidAs(tapped.language, tapped.word.text, tapped.word.translit)); }}
      meaningLookup={(word) => (tapped ? glossing.api.wordMeaning(tapped.language, word.text) : Promise.resolve(null)).then((meaning) => {
        if (meaning) looked.current.set(word.text, meaning);
        return meaning;
      })}
      onAddToDeck={tapped && canAdd(tapped.word) ? () => {
        // The popover is a modal, so it closes before the note editor opens over the card.
        const { word, language: lang } = tapped;
        close();
        void glossing.onAddWord(word.text, word.gloss ?? looked.current.get(word.text) ?? '', lang, { ipa: word.ipa, ipa_source: word.ipa_source, translit: word.translit });
      } : null}
      onClose={close}
    />
  ) : null;

  return { onLookUp, popover };
}
