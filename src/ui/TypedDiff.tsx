import React from 'react';
import { View, type TextStyle } from 'react-native';
import { Text } from './kit';
import { comparisonLine, type DiffPart, type TypedComparison } from '../core/typedCompare';
import { furiganaRuns, markRuns } from '../core/furigana';
import { Ruby } from './Ruby';
import { hasThai, japaneseFont, thaiTextStyle } from '../core/script';
import { Reveal } from './motion';
import { hairline, space, type, useTheme, type Colors } from './theme';
import { useFont } from './AppFont';
import type { GlossLanguage } from '../reader/api';
import type { SaidAt } from '../reader/phraseSource';
import { TapSentence } from './TapSentence';

/**
 * A word the phone probably misheard, in what was said and in the correction alike: violet, the microphone's color, and not struck
 * through, since it's no mistake of the learner's (2 January 2027, the owner: "a different highlight color than green").
 */
const guessMark = (c: Colors): TextStyle => ({ color: c.violetInk, backgroundColor: c.violetFill });

/** One line of a comparison: matched text plain, the rest picked out (red and struck through where typed, green where missed, violet for a guess). */
export function Parts({ parts, style, typed, lang }: { parts: DiffPart[]; style: TextStyle; typed: boolean; lang?: string }) {
  const c = useTheme();
  return (
    <Text style={style} accessibilityLanguage={lang}>
      {parts.map((p, i) => (p.kind === 'same'
        ? p.text
        : (
          <Text
            key={i}
            style={p.guess ? { ...guessMark(c), ...(typed ? {} : { fontWeight: '600' }) } : typed
              ? { color: c.danger, backgroundColor: c.dangerFill, textDecorationLine: 'line-through' }
              : { color: c.goodInk, backgroundColor: c.goodFill, fontWeight: '600' }}
          >
            {p.text}
          </Text>
        )))}
    </Text>
  );
}

/** How a comparison's words are drawn: Thai at its large size, a word (`title`) larger than a sentence. */
export function useComparisonStyle(comparison: TypedComparison, size: 'title' | 'body', lang?: string): TextStyle {
  const font = useFont();
  const whole = comparison.typed.map((p) => p.text).join('') + comparison.expected.map((p) => p.text).join('');
  return {
    ...(hasThai(whole) ? thaiTextStyle('large') : size === 'title' ? { ...type.title, fontWeight: '400', lineHeight: 30 } : { ...type.reading }),
    ...japaneseFont(whole, lang, font),
  };
}

/** The line on how close it was ("1 letter off."), green when the word was right. */
export function ComparisonLine({ comparison }: { comparison: TypedComparison }) {
  const c = useTheme();
  return <Text style={{ ...type.footnote, color: comparison.exact || comparison.sameWords ? c.goodInk : c.textSecondary }}>{comparisonLine(comparison)}</Text>;
}

/**
 * What was typed against what was expected (`compareTyped`), with a line on how close it was.
 * `showExpected` adds the expected text with what was missed picked out; it's left off where the
 * screen already shows it. On a card's answer it's `AnswerCheck` instead, in a box under the word.
 */
export function TypedDiff({ comparison, showExpected, size = 'title', lang, expectedLabel = 'Expected', typedLabel = 'Yours', showLine = true, tap, expectedAction, reading, typedNote, expectedNote, ruled }: {
  comparison: TypedComparison;
  showExpected: boolean;
  /** The heading over what was typed: "Yours", or "You said" when it was spoken. */
  typedLabel?: string;
  /** The heading over the expected text: "The line", "Corrected". */
  expectedLabel?: string;
  /** The line on how close it was ("1 letter off."); off where a check says it instead. */
  showLine?: boolean;
  /** `title` for a word, `body` for a sentence. */
  size?: 'title' | 'body';
  /** The text's language, for VoiceOver and Japanese's face. */
  lang?: string;
  /**
   * The expected text is a practice sentence whose words can be tapped (TapSentence). `said`: it corrects this line of a
   * finished conversation, so what was typed can be tapped too, and a phrase in either asked about.
   */
  tap?: { language: GlossLanguage; english: string; said?: number };
  /** A round button beside the expected text (a corrected line's play button). */
  expectedAction?: React.ReactNode;
  /** How the expected word is read, in kana: set over its kanji. Not with `tap`. */
  reading?: string;
  /** Under what was typed, and under the expected text: each one's meaning in English. */
  typedNote?: React.ReactNode;
  expectedNote?: React.ReactNode;
  /** A thin line between the two, for a screen that divides what it shows into sections. */
  ruled?: boolean;
}) {
  const c = useTheme();
  const base = useComparisonStyle(comparison, size, lang);
  const label = { ...type.overline, color: c.textSecondary };
  const at = (correction: boolean): SaidAt | undefined => (tap?.said === undefined ? undefined : { index: tap.said, correction });
  const word = comparison.expected.map((p) => p.text).join('');
  const plain = reading && reading !== word
    ? <Ruby runs={markRuns(furiganaRuns(word, reading), comparison.expected)} style={{ ...base, lineHeight: undefined, color: c.text, fontWeight: '600' }} markStyle={{ color: c.goodInk, backgroundColor: c.goodFill }} rubyColor={c.textSecondary} />
    : <Parts parts={comparison.expected} typed={false} lang={lang} style={{ ...base, color: c.text, fontWeight: '600' }} />;
  const expected = tap ? (
    <TapSentence said={at(true)} language={tap.language} english={tap.english} style={{ ...base, color: c.text, fontWeight: '600' }} markStyle={{ color: c.goodInk, backgroundColor: c.goodFill }} segments={comparison.expected.map((p) => ({ text: p.text, marked: p.kind !== 'same', guess: p.guess }))} guessStyle={guessMark(c)}>
      {plain}
    </TapSentence>
  ) : plain;
  const typedPlain = <Parts parts={comparison.typed} typed lang={lang} style={{ ...base, color: c.text }} />;
  const typed = tap?.said !== undefined ? (
    <TapSentence said={at(false)} language={tap.language} english="" style={{ ...base, color: c.text }} markStyle={{ color: c.danger, backgroundColor: c.dangerFill, textDecorationLine: 'line-through' }} segments={comparison.typed.map((p) => ({ text: p.text, marked: p.kind !== 'same', guess: p.guess }))} guessStyle={guessMark(c)}>
      {typedPlain}
    </TapSentence>
  ) : typedPlain;
  return (
    <View style={{ gap: space.s }}>
      {comparison.typed.length ? (
        <Reveal rise={4} style={{ gap: space.xs }}>
          <Text style={label}>{typedLabel}</Text>
          {/* Typed just right, the expected line isn't shown again, so this one is it. */}
          {tap && comparison.exact ? expected : typed}
          {typedNote}
        </Reveal>
      ) : null}
      {showExpected && !comparison.exact ? (
        // Follows what was typed, so the eye goes from the mistake to the fix.
        <Reveal rise={4} delay={220} style={{ gap: space.xs, ...(ruled ? { borderTopWidth: hairline, borderTopColor: c.border, paddingTop: space.m, marginTop: space.xs } : {}) }}>
          <Text style={label}>{expectedLabel}</Text>
          {expectedAction ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
              <View style={{ flex: 1 }}>{expected}</View>
              {expectedAction}
            </View>
          ) : expected}
          {expectedNote}
        </Reveal>
      ) : null}
      {showLine ? <Reveal rise={0} delay={400}><ComparisonLine comparison={comparison} /></Reveal> : null}
    </View>
  );
}
