import React, { useEffect, useMemo, useState } from 'react';
import { SectionTitle, Text } from '../kit';
import { ExplanationTable } from '../ExplanationTable';
import { LANGUAGES } from '../../reader/languages';
import { explanationBlocks, explanationParagraphs } from '../../core/grammar';
import type { Api, Language, Word } from '../../reader/api';
import type { Pronunciation } from '../../reader/mining';
import { saidAs } from '../../reader/wordAudio';
import { explanationGlosses, explanationRequest } from '../../reader/grammarGlosses';
import { cutStressed, shownStress, unstressed } from '../../tools/russian/stress';
import { haptic } from '../haptics';
import { GlossPopover, type Tapped } from './GlossPopover';
import { type, useTheme } from '../theme';
import { thaiLineHeight, thaiSized } from '../ThaiSized';
import { useThaiTextSize } from '../useThaiTextSize';

/** What a tapped word's popover needs: Read & Listen's server, and what its buttons do (as on a card's sentence, useCardGlosses). */
export type ExplanationGlossing = {
  api: Api;
  /** Plays a word: its deck recording, else the phone's voice (useWordAudio). */
  onPlayWord: (word: string, language: Language, say?: string) => void;
  /** Opens the note editor on a word not in the deck; true once it's saved. */
  onAddWord: (word: string, meaning: string, language: Language, pronunciation?: Pronunciation) => Promise<boolean>;
};

/**
 * A grammar point's explanation, its paragraphs with the language's own words highlighted. Each
 * highlighted word can be tapped for the reader's popover (meaning, play, pronunciation, Add to
 * deck), once the server has split and glossed the phrases; until then, and when it can't, they're
 * only highlighted. The tapped word is filled while its popover is open. Tapping only shows a word: nothing is graded or written (reader/grammarGlosses.ts).
 * `page` is the grammar book's page it's the text of: Russian there is shown with its stress marked, from a list of
 * words checked for the book's own text, so a text Claude wrote is given no page.
 */
export function GrammarExplanation({ language, explanation, page, glossing }: { language: Language; explanation: string; page?: string; /** Absent while Read & Listen is off: the words are then only highlighted. */ glossing?: ExplanationGlossing }) {
  const c = useTheme();
  const thaiSize = useThaiTextSize();
  const api = glossing?.api;
  const [glosses, setGlosses] = useState<Map<string, Word[]>>(new Map());
  // `at`: which place on the page was tapped, since a phrase written twice shares its words.
  const [tapped, setTapped] = useState<(Tapped & { at: string }) | null>(null);
  const blocks = useMemo(() => explanationBlocks(page ? shownStress(language, explanation, page) : explanation), [language, explanation, page]);
  const paragraphs = useMemo(() => explanationParagraphs(unstressed(explanation)), [explanation]);
  const request = useMemo(() => explanationRequest(language, paragraphs), [language, paragraphs]);

  useEffect(() => {
    setGlosses(new Map());
    setTapped(null);
    if (!request || !api) return;
    // Dropped when the point changes or the screen is left before the answer comes.
    let current = true;
    api.glosses(request.language, request.sentences).then((answer) => {
      if (current && answer.ready) setGlosses(explanationGlosses(request, answer.sentences));
    }, () => undefined);
    return () => { current = false; };
  }, [api, request]);

  return (
    <>
      {blocks.map((block, i) => (block.kind === 'table' ? <ExplanationTable key={i} table={block.table} speech={LANGUAGES[language].speech} /> : block.kind === 'heading' ? <SectionTitle key={i}>{block.text}</SectionTitle> : (
        <Text key={i} selectable style={{ ...type.body, color: c.text, lineHeight: thaiLineHeight(block.runs.map((run) => run.text).join(''), thaiSize, 24) }}>
          {block.runs.map((run, j) => {
            if (!run.language) return <React.Fragment key={j}>{thaiSized(run.text, thaiSize)}</React.Fragment>;
            const words = glosses.get(unstressed(run.text));
            const drawn = words && cutStressed(run.text, words.map((w) => w.text));
            return (
              <Text key={j} accessibilityLanguage={LANGUAGES[language].speech} style={{ fontWeight: '600', color: c.accent }}>
                {words && drawn ? words.map((w, k) => {
                  if (w.status === null) return <React.Fragment key={k}>{thaiSized(drawn[k], thaiSize)}</React.Fragment>;
                  const at = `${i}.${j}.${k}`;
                  return (
                    <Text
                      key={k}
                      accessibilityRole="button"
                      accessibilityHint="Shows what this word means"
                      onPress={(e) => { haptic.tap(); setTapped({ word: w, x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, at }); }}
                      // The fill a tapped word has in the reader, without its ring: iOS draws no border on words inside a paragraph.
                      style={tapped?.at === at ? { color: c.accentInk, backgroundColor: c.accentFill } : undefined}
                    >
                      {thaiSized(drawn[k], thaiSize)}
                    </Text>
                  );
                }) : thaiSized(run.text, thaiSize)}
              </Text>
            );
          })}
        </Text>
      )))}
      {glossing ? <GlossPopover
        tapped={tapped}
        wordLanguage={language}
        grammar={null}
        api={glossing.api}
        grammarChosen={{}}
        onGrammarChosen={() => undefined}
        flagged={false}
        onToggleFlag={null}
        onPlay={() => { if (tapped) glossing?.onPlayWord(tapped.word.text, language, saidAs(language, tapped.word.text, tapped.word.translit)); }}
        onAddToDeck={tapped && !tapped.word.deck && tapped.word.status !== 'name' ? () => {
          // The popover is a modal, so it closes before the note editor opens over the page.
          const { text, gloss: meaning } = tapped.word;
          const pronunciation = { ipa: tapped.word.ipa, ipa_source: tapped.word.ipa_source, translit: tapped.word.translit };
          setTapped(null);
          void glossing.onAddWord(text, meaning ?? '', language, pronunciation);
        } : null}
        onClose={() => setTapped(null)}
      /> : null}
    </>
  );
}
