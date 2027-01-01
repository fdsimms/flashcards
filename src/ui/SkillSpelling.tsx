import React, { useEffect, useRef, useState } from 'react';
import { View, type TextInputInstance } from 'react-native';
import { compareTyped } from '../core/typedCompare';
import { nextLetter, shownLetter, type SpellingWord } from '../tools/spellingCards';
import { LANGUAGES } from '../reader/languages';
import type { Language } from '../reader/api';
import { useReportTone } from './cardOutcome';
import { DrillAnswerRow } from './DrillAnswerRow';
import { Button, Help, Text } from './kit';
import { haptic } from './haptics';
import { space, type, useTheme } from './theme';
import { ComparisonLine, Parts, useComparisonStyle } from './TypedDiff';

/** A spelling card's face and footer (src/tools/spellingCards.ts), placed by SkillDrill.tsx. */

export function SpellingFace({ word, copy, language, hint, typed, autoSay, play, mark }: {
  word: SpellingWord;
  /** The card is new: the word is on screen to be copied. */
  copy: boolean;
  language: Language;
  /** The letter Next letter last gave. */
  hint?: string;
  /** What was typed, once checked. */
  typed?: string;
  autoSay: (text: string, speech: string) => void;
  play: React.ReactNode;
  /** Scrolls the result into view. */
  mark: object;
}) {
  const c = useTheme();
  const speech = LANGUAGES[language].speech;
  useEffect(() => { autoSay(word.entry, speech); }, [word.entry]); // eslint-disable-line react-hooks/exhaustive-deps
  const compared = typed === undefined ? undefined : compareTyped(word.entry, typed);
  return (
    <View style={{ alignSelf: 'stretch', alignItems: 'center', gap: space.m }}>
      {copy && !compared ? <Text accessibilityLanguage={speech} style={{ ...type.largeTitle, fontSize: 56, lineHeight: 92, color: c.text, textAlign: 'center' }}>{word.entry}</Text> : null}
      <Text style={{ ...type.title, fontWeight: '400', color: c.text, textAlign: 'center' }}>{word.meaning}</Text>
      {word.roman ? <Text style={{ ...type.reading, color: c.textSecondary, textAlign: 'center' }}>{word.roman}</Text> : null}
      {play}
      {!compared && hint ? (
        <View style={{ alignItems: 'center' }} accessibilityLiveRegion="polite">
          <Help>Next letter</Help>
          <Text accessibilityLanguage={speech} style={{ ...type.largeTitle, lineHeight: 64, color: c.text }}>{shownLetter(hint)}</Text>
        </View>
      ) : null}
      {compared ? <Result word={word.entry} compared={compared} speech={speech} mark={mark} /> : null}
    </View>
  );
}

function Result({ word, compared, speech, mark }: { word: string; compared: ReturnType<typeof compareTyped>; speech: string; mark: object }) {
  const c = useTheme();
  const style = useComparisonStyle(compared, 'title', speech);
  useReportTone(compared.exact ? 'good' : 'bad');
  return (
    <View {...mark} style={{ alignItems: 'center', gap: space.xs }}>
      {compared.exact ? null : (
        <>
          <Help>You typed</Help>
          <Parts parts={compared.typed} typed lang={speech} style={{ ...style, color: c.text, textAlign: 'center' }} />
          <Help>Correct</Help>
        </>
      )}
      {compared.exact ? <Text accessibilityLanguage={speech} style={{ ...style, color: c.text, textAlign: 'center' }}>{word}</Text>
        : <Parts parts={compared.expected} typed={false} lang={speech} style={{ ...style, color: c.text, textAlign: 'center' }} />}
      <ComparisonLine comparison={compared} />
    </View>
  );
}

/** The box the word is typed into, with Next letter (from memory only) and Check. */
export function SpellingFooter({ word, copy, language, onHint, onCheck }: { word: SpellingWord; copy: boolean; language: Language; onHint: (letter: string) => void; onCheck: (text: string) => void }) {
  const [text, setText] = useState('');
  const input = useRef<TextInputInstance>(null);
  useEffect(() => { setText(''); }, [word.entry]);
  const check = () => {
    if (!text.trim()) return;
    if (compareTyped(word.entry, text).exact) haptic.right(); else haptic.wrong();
    onCheck(text);
  };
  return (
    <View style={{ gap: space.s }}>
      <DrillAnswerRow input={input} label="Your answer" placeholder="Type the word" value={text} onChangeText={setText} onSubmit={check} keyboardLanguage={LANGUAGES[language].speech} />
      <View style={{ flexDirection: 'row', gap: space.s }}>
        {copy ? null : <Button label="Next letter" variant="secondary" onPress={() => { const letter = nextLetter(word.entry, text); if (letter) { haptic.select(); onHint(letter); } }} />}
        <Button label="Check" disabled={!text.trim()} style={{ flex: 1 }} onPress={check} />
      </View>
    </View>
  );
}
