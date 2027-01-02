import React, { useLayoutEffect, useRef, useState } from 'react';
import { PixelRatio, Pressable, View, type GestureResponderEvent, type TextStyle, type ViewInstance, type ViewProps } from 'react-native';
import { Text } from './kit';
import { furiganaRuns, hasRuby, shownRuns, type FuriganaSetting } from '../core/furigana';
import type { Segment } from '../core/highlight';
import { classSpansBetween, type ClassSpan } from '../core/thaiClass';
import { CLASS_COLORS } from '../tools/thai/letters';
import { dotOffsets, sentencePieces, UNDERLINE_DOT, UNDERLINE_SPACE, wordBreaks } from '../reader/cardGlosses';
import type { Word } from '../reader/api';
import { cutStressed } from '../tools/russian/stress';
import { spokenLanguage } from '../reader/languages';
import { saidAs } from '../reader/wordAudio';
import { GlossPopover, type Tapped } from './reader/GlossPopover';
import { PhraseBar, phraseCorners, type PhrasePart } from './reader/ReadWord';
import { Ruby } from './Ruby';
import { radius, useTheme, smooth } from './theme';
import type { SentenceGloss } from './useCardGlosses';

const DOT = UNDERLINE_DOT;
const TICK_HEIGHT = 7;
// How far a word's dots stop short of a tick, so a dot never runs into it.
const TICK_GAP = 4;

/** Selecting a phrase in the sentence by holding a word and dragging, as in the reader (AskSentence.tsx, usePhraseDrag). */
export interface SentenceSelect {
  /** The view holding the words follows the finger. */
  lineProps: ViewProps;
  wordRef: (word: Word) => (v: ViewInstance | null) => void;
  begin: (word: Word, e: GestureResponderEvent) => void;
  /** Where a piece sits in the phrase, by its index in the sentence's words. */
  part: (index: number) => PhrasePart | null;
  /** Filled in here: what a tap on a word does, for one held and let go. */
  tap: React.MutableRefObject<(word: Word, x: number, y: number) => void>;
  /** Asks Claude about the word whose meaning is open. */
  ask: (index: number) => void;
}

type Box = { y: number; width: number };
type Laid = { y?: number; width?: number };

/**
 * A card's example sentence as words to tap, each opening the reader's popover (GlossPopover) with
 * its meaning, a play button, its pronunciation and Add to deck for a word not in the deck. Every
 * word is underlined with dots, and where two words touch (Thai, Japanese) a short tick rises from
 * the line between them, so the sentence shows where it splits. The card's own word keeps its
 * highlight. Tapping a word only shows it: nothing is graded or written (reader/cardGlosses.ts).
 */
export function CardSentence({ gloss, segments, style, furigana, center, classes, newWords, markStyle, guessStyle, shown, select }: {
  gloss: SentenceGloss; segments?: Segment[]; style: TextStyle;
  /** Centered, for a headword's parts (it is set in the middle of the card, as the word is). */
  center?: boolean;
  /** A Thai headword's consonant classes (thaiClass.ts), so its parts are colored as the whole word would be. */
  classes?: ClassSpan[];
  /** The furigana setting, once the answer shows: each word's reading (its gloss's `translit`) over its kanji. */
  furigana?: FuriganaSetting;
  /** Words not studied yet (a cram line's) or not in the deck (a practice sentence's), whose dots are drawn in the new-card blue. */
  newWords?: string[];
  /** How the highlighted word is drawn, in place of a card's gold highlight. */
  markStyle?: TextStyle;
  /** The same for a word marked as a guess: one the phone probably misheard (core/misheard.ts). */
  guessStyle?: TextStyle;
  /** The sentence as it's drawn, where that isn't how it's said and looked up: Russian with its stress marked. */
  shown?: string;
  select?: SentenceSelect;
}) {
  const c = useTheme();
  const marked: TextStyle = markStyle ?? { color: c.accentInk, backgroundColor: c.accentFill, fontWeight: '600' };
  const pieces = sentencePieces(gloss.words, segments);
  const breaks = wordBreaks(pieces);
  // Where each part starts in the whole text, to cut the headword's class colors at the same places.
  let offset = 0;
  const partStarts = pieces.map((p) => p.parts.map((part) => { const at = offset; offset += part.text.length; return at; }));
  const partTexts = pieces.flatMap((p) => p.parts.map((part) => part.text));
  const drawn = shown ? cutStressed(shown, partTexts) : partTexts;
  let drawnParts = 0;
  const partsBefore = pieces.map((p) => { const at = drawnParts; drawnParts += p.parts.length; return at; });
  // Each word's place once laid out: a tick is left out at the end of a line, and the dots need its width.
  // The y is the word's unit (it plus its trailing punctuation) and the width is the word's own.
  const [laid, setLaid] = useState<Laid[]>([]);
  const [tapped, setTapped] = useState<(Tapped & { index: number }) | null>(null);
  // Meanings the popover looked up, so Add to deck starts from what it showed.
  const looked = useRef(new Map<string, string>());
  const fontSize = style.fontSize ?? 17;
  const lay = (i: number, patch: Laid) => setLaid((prev) => {
    const old = prev[i] ?? {};
    if (old.y === (patch.y ?? old.y) && old.width === (patch.width ?? old.width)) return prev;
    const next = [...prev];
    next[i] = { ...old, ...patch };
    return next;
  });
  // Measured before the first paint, so the dots are drawn in the same frame as the words: onLayout
  // arrives after it, and only corrects these when the layout changes.
  const units = useRef<(ViewInstance | null)[]>([]);
  useLayoutEffect(() => {
    units.current.forEach((unit, i) => {
      const word = unit?.firstElementChild as ViewInstance | null | undefined;
      if (unit && word?.offsetWidth) lay(i, { y: unit.offsetTop, width: word.offsetWidth });
    });
  }, [gloss.words]);
  const boxes: (Box | undefined)[] = pieces.map((_, i) => {
    const l = laid[i];
    return l && l.y !== undefined && l.width !== undefined ? { y: l.y, width: l.width } : undefined;
  });

  if (select) select.tap.current = (word, x, y) => setTapped({ word, x, y, index: gloss.words.indexOf(word) });
  // A phrase is one band across its words and what's between them.
  const band = (part: PhrasePart | null | undefined) => (part ? { backgroundColor: c.accentFill } : null);

  return (
    <View {...select?.lineProps} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: center ? 'center' : undefined }}>
      {pieces.flatMap((piece, i) => {
        if (!piece.tappable) {
          // A space becomes a gap; punctuation after a word is drawn with it, below.
          if (piece.word.text.trim()) {
            let j = i;
            while (j > 0 && !pieces[j - 1].tappable && pieces[j - 1].word.text.trim()) j--;
            if (j > 0 && pieces[j - 1].tappable) return [];
            return [<Text key={i} style={[style, { paddingBottom: UNDERLINE_SPACE }, band(select?.part(i))]}>{piece.word.text}</Text>];
          }
          const inPhrase = select?.part(i);
          return [<View key={i} style={[{ width: fontSize * 0.3 }, inPhrase ? { alignSelf: 'stretch' } : null, band(inPhrase)]}>{inPhrase ? <PhraseBar /> : null}</View>];
        }
        // Punctuation right after the word stays on its line: it wraps with the word, never alone.
        const trailing: { index: number; text: string }[] = [];
        for (let j = i + 1; j < pieces.length && !pieces[j].tappable && pieces[j].word.text.trim(); j++) {
          trailing.push({ index: j, text: pieces[j].word.text });
        }
        const box = boxes[i];
        const next = boxes[i + 1];
        const tick = breaks[i] && !!box && !!next && Math.abs(next.y - box.y) < 1;
        const startsLine = i === 0 || !breaks[i - 1] || !box || !boxes[i - 1] || Math.abs((boxes[i - 1] as Box).y - box.y) >= 1;
        const left = startsLine ? 0 : TICK_GAP;
        const right = tick ? TICK_GAP : 0;
        const dotColor = piece.marked ? c.accent : newWords?.some((w) => w.toLowerCase() === piece.word.text.toLowerCase()) ? c.countNew : c.textTertiary;
        const ringed = tapped?.index === i;
        const part = select?.part(i) ?? null;
        return [(
          <View key={i} ref={(v) => { units.current[i] = v; }} onLayout={(e) => lay(i, { y: e.nativeEvent.layout.y })} style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
            <Pressable
              ref={select?.wordRef(piece.word)}
              onLayout={(e) => lay(i, { width: e.nativeEvent.layout.width })}
              onLongPress={select ? (e) => select.begin(piece.word, e) : undefined}
              delayLongPress={350}
              onPress={(e) => setTapped({ word: piece.word, x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, index: i })}
              accessibilityRole="button"
              accessibilityLabel={piece.word.text}
              accessibilityHint="Shows what this word means"
              style={{ paddingBottom: UNDERLINE_SPACE, borderRadius: radius.s - 2, ...smooth, backgroundColor: ringed || part ? c.accentFill : undefined, ...(part && !ringed ? phraseCorners(part) : null) }}
            >
              {ringed ? (
                <View pointerEvents="none" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: radius.s - 2, ...smooth, borderWidth: 1.5, borderColor: c.accent }} />
              ) : null}
              {(() => {
                // With furigana, a word with a reading over it is drawn as runs; the card's own word keeps its highlight.
                const runs = furigana && gloss.language === 'ja' && piece.word.translit
                  ? shownRuns(furiganaRuns(piece.word.text, piece.word.translit, furigana.readings), furigana.mode, furigana.learned, piece.word.text, piece.word.lemma ?? undefined)
                  : null;
                if (runs && hasRuby(runs)) {
                  const hasMark = piece.parts.some((p) => p.marked);
                  return <Ruby runs={runs} style={{ ...style, ...(hasMark ? marked : {}) }} rubyColor={c.textSecondary} />;
                }
                return (
                  <Text style={style}>
                    {piece.parts.map((p, k) => (p.marked
                      ? <Text key={k} style={p.guess ? guessStyle ?? marked : marked}>{drawn[partsBefore[i] + k]}</Text>
                      : classes
                        ? <React.Fragment key={k}>{classSpansBetween(classes, partStarts[i][k], partStarts[i][k] + p.text.length).map((s, n) => (s.cls ? <Text key={n} style={{ color: CLASS_COLORS[s.cls] }}>{s.text}</Text> : s.text))}</React.Fragment>
                        : drawn[partsBefore[i] + k]))}
                  </Text>
                );
              })()}
              {part && !ringed ? <PhraseBar /> : box ? dotOffsets(box.width - left - right, DOT).map((x, k) => (
                <View key={k} pointerEvents="none" style={{ position: 'absolute', bottom: 0, left: left + x, width: DOT, height: DOT, backgroundColor: dotColor }} />
              )) : null}
              {tick && box && !part ? (
                // On a whole pixel: a line between two is drawn across both and looks wider than the rest.
                <View pointerEvents="none" style={{ position: 'absolute', bottom: 0, left: PixelRatio.roundToNearestPixel(box.width - DOT / 2), width: DOT, height: TICK_HEIGHT, borderRadius: 1, backgroundColor: c.textTertiary }} />
              ) : null}
            </Pressable>
            {trailing.map((t) => (
              <Text key={t.index} style={[style, { paddingBottom: UNDERLINE_SPACE }, band(select?.part(t.index))]}>{t.text}</Text>
            ))}
          </View>
        )];
      })}
      <GlossPopover
        tapped={tapped}
        sentence={gloss.words}
        wordLanguage={gloss.language}
        grammar={null}
        api={gloss.api}
        language={spokenLanguage(gloss.language)}
        grammarChosen={{}}
        onGrammarChosen={() => undefined}
        flagged={false}
        onToggleFlag={null}
        // The popover is a modal, so it closes before the phrase popup opens on the word.
        onAsk={select && tapped ? () => { const at = tapped.index; setTapped(null); select.ask(at); } : null}
        onPlay={() => { if (tapped) gloss.onPlayWord(tapped.word.text, gloss.language, saidAs(gloss.language, tapped.word.text, tapped.word.translit)); }}
        meaningLookup={(word) => gloss.api.wordMeaning(gloss.language, word.text, gloss.english).then((meaning) => {
          if (meaning) looked.current.set(word.text, meaning);
          return meaning;
        })}
        onAddToDeck={tapped && !tapped.word.deck && tapped.word.status !== 'name' ? () => {
          // The popover is a modal, so it closes before the note editor opens over the card.
          const { text, gloss: meaning } = tapped.word;
          const pronunciation = { ipa: tapped.word.ipa, ipa_source: tapped.word.ipa_source, translit: tapped.word.translit };
          setTapped(null);
          void gloss.onAddWord(text, meaning ?? looked.current.get(text) ?? '', gloss.language, pronunciation);
        } : null}
        onClose={() => setTapped(null)}
      />
    </View>
  );
}
