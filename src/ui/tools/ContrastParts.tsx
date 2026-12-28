import React, { useState } from 'react';
import { View } from 'react-native';
import { GAP_SHOWN, type ContrastSet, type ContrastWord, type ShownSentence } from '../../tools/contrasts';
import type { Language } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { hasThai, romanLanguage } from '../../core/script';
import { haptic } from '../haptics';
import { AnswerChoice, answerStateOf, useChoiceGap } from '../AnswerChoice';
import { Icon, Tappable, Text } from '../kit';
import { TapSentence } from '../TapSentence';
import { useGlossAhead } from '../useSentenceGloss';
import { controlFill, radius, smooth, space, type, useTheme } from '../theme';
import { RuleLine, Status } from './ToolScreen';
import { RomanizationButton, useRomanShown } from '../Romanization';

/**
 * Which word fits' pieces (src/tools/contrasts.ts), shared by its skill card in Review (SkillDrill.tsx)
 * and Similar words' In a sentence on the Practice tab (SentenceMode.tsx): the sentence with its gap, and the set's words to pick from.
 * Sorting its meanings is SortBoard.tsx.
 */

/** The verdict after a pick: Right, or which word it was. A pick from a few words is right or it isn't, so never "Not quite". */
export function ContrastVerdict({ right, answer }: { right: boolean; answer: string }) {
  return right ? <Status tone="good">Right.</Status> : <Status tone="bad">{`Incorrect. It's ${answer}.`}</Status>;
}

/**
 * The sentence: with its gap until a word is picked, then filled in, romanized, and with the rule for
 * the word that fits, and after a miss for the word picked too, each named so it's clear which is which. The English stays hidden behind Show English until then, so the Thai has to be
 * read; once answered it always shows.
 */
export function ContrastSentenceView({ shown, answered, verdict, language, missed }: { shown: ShownSentence; answered: boolean; verdict?: React.ReactNode; language: Language; /** The wrong word picked, if one was (not after I don't know). */ missed?: ContrastWord }) {
  // The sentence's language as a speech tag, so it draws in that language's font.
  const speech = LANGUAGES[language].speech;
  const c = useTheme();
  const [peek, setPeek] = useState(false);
  const romanShown = useRomanShown();
  useGlossAhead(language, shown.filled, shown.english);
  const thai = hasThai(shown.filled);
  const sentenceStyle = { ...(thai ? { fontSize: 26, lineHeight: 40 } : { fontSize: 24, lineHeight: 34 }), fontWeight: '500' as const, color: c.text, textAlign: 'center' as const };
  return (
    <View style={{ alignSelf: 'stretch', gap: space.l, alignItems: 'center' }}>
      {verdict}
      {answered ? (
        <TapSentence language={language} english={shown.english} style={sentenceStyle} markStyle={{ fontWeight: '700', color: c.goodInk }} center segments={[{ text: shown.before, marked: false }, { text: shown.fill, marked: true }, { text: shown.after, marked: false }]}>
          <Text selectable accessibilityLanguage={speech} maxFontSizeMultiplier={1.5} style={sentenceStyle}>
            {shown.before}<Text style={{ fontWeight: '700', color: c.goodInk }}>{shown.fill}</Text>{shown.after}
          </Text>
        </TapSentence>
      ) : (
        <Text selectable accessibilityLanguage={speech} maxFontSizeMultiplier={1.5} style={sentenceStyle}>
          {shown.before}<Text accessibilityLabel="blank" style={{ color: c.textTertiary }}>{GAP_SHOWN}</Text>{shown.after}
        </Text>
      )}
      {answered && shown.roman && romanShown ? <Text selectable accessibilityLanguage={romanLanguage(shown.roman, speech)} style={{ ...type.subhead, color: c.textBody, textAlign: 'center' }}>{shown.roman}</Text> : null}
      {answered && shown.roman ? <RomanizationButton /> : null}
      {answered || peek ? (
        <Text selectable style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{shown.english}</Text>
      ) : (
        <Tappable
          inGhost="waits"
          onPress={() => { haptic.select(); setPeek(true); }}
          accessibilityRole="button"
          accessibilityLabel="Show English"
          scaleTo={0.96}
          style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs + 2, paddingHorizontal: space.m + 2, paddingVertical: space.xs + 2, borderRadius: radius.pill, backgroundColor: controlFill(c) }}
        >
          <Icon name="eye" size={14} color={c.textSecondary} />
          <Text style={{ ...type.subhead, fontWeight: '500', color: c.textSecondary }}>Show English</Text>
        </Tappable>
      )}
      {answered ? <ContrastRules answer={shown.answer} missed={missed} language={language} /> : null}
    </View>
  );
}

/** The rule for the word that fits, and after a miss for the word picked, each under its word. */
export function ContrastRules({ answer, missed, language, children }: { answer: ContrastWord; missed?: ContrastWord; language: Language; /** Over them, in the same box. */ children?: React.ReactNode }) {
  const c = useTheme();
  const { speech } = LANGUAGES[language];
  return (
    <View style={{ alignSelf: 'stretch', gap: space.s, backgroundColor: c.fill, borderRadius: radius.m, ...smooth, padding: space.m }}>
      {children}
      <RuleLine rule={namedRule(answer, c.goodInk, speech)} then={missed ? namedRule(missed, c.danger, speech) : undefined} />
    </View>
  );
}

/** A word's rule under its name, in the color its button is marked with. An English label ("preterite") is read out in English. */
function namedRule(word: ContrastWord, color: string, speech: string) {
  return (
    <>
      <Text accessibilityLanguage={word.label ? 'en-US' : speech} style={{ fontWeight: '700', color }}>{word.word}</Text>
      {`: ${word.rule}`}
    </>
  );
}

/** The set's words as buttons, in the card under the sentence: open until one is picked, then the right one marked, and a wrong pick too. */
export function ContrastChoices({ set, language, answer, picked, onPick }: { set: ContrastSet; language: Language; answer: number; picked: number | undefined; onPick: (index: number) => void }) {
  const c = useTheme();
  const speech = LANGUAGES[language].speech;
  const gap = useChoiceGap();
  return (
    <View style={{ gap }}>
      {set.verbs && picked === undefined ? <Text style={{ ...type.footnote, color: c.textSecondary, textAlign: 'center' }}>Pick the verb. It changes form to fit the sentence.</Text> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
      {set.words.map((w, i) => (
        <AnswerChoice
          key={w.word}
          layout="grid"
          state={answerStateOf(picked !== undefined, i === answer, picked === i)}
          onPress={() => onPick(i)}
          label={w.word}
          lang={w.label ? 'en-US' : speech}
          labelStyle={hasThai(w.word) ? { fontSize: 20, lineHeight: 30 } : type.headline}
          style={{ flexGrow: 1, flexBasis: 90 }}
        />
      ))}
      </View>
    </View>
  );
}
