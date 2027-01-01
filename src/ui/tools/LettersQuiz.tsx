import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { thaiVerticalRoom } from '../../core/script';
import type { Language } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { drawFromBag } from '../../tools/drillSeenStorage';
import type { Phrase } from '../../tools/phrase';
import { CLASS_COLORS, CLASS_NAMES, consonantPatterns, vowelPatterns, vowelSyllable } from '../../tools/thai/letters';
import { askName, askSound, LETTER_QUESTIONS, letterAnswer, letterChoices, letterKey, namePrompt, questionLetter, randomLetterQuestion, startSound, type LetterQuestion } from '../../tools/thai/letterQuiz';
import { haptic } from '../haptics';
import { Text } from '../kit';
import { PlayCircle } from '../PlayCircle';
import type { CardMotion } from '../SwipeCard';
import { hairline, radius, space, type, usePaper } from '../theme';
import { useSoundingButton } from '../useSoundingButton';
import type { ToolScreenProps } from './index';
import { OptionChoices } from './OptionChoices';
import { PickFooter, PracticeCard } from './PracticeCard';
import { Status, ToolScreen, useAnswer, useAnswerReady } from './ToolScreen';
import { useMarks } from './useMarks';
import { useRetries } from './useRetries';

const patternsOf = (i: number): string[] => {
  const q = LETTER_QUESTIONS[i];
  return q.consonant ? consonantPatterns(q.consonant) : vowelPatterns(q.vowel);
};
const keyOf = (i: number): string => letterKey(LETTER_QUESTIONS[i]);
const deal = (index: number) => ({ index, options: letterChoices(LETTER_QUESTIONS[index]) });

/** A letter, large, with the room its marks need. */
function Glyph({ text, size, dim = false }: { text: string; size: number; dim?: boolean }) {
  const c = usePaper();
  return <Text selectable accessibilityLanguage={LANGUAGES.th.speech} maxFontSizeMultiplier={1.5} style={{ ...type.cardFront, fontSize: size, lineHeight: size * 1.4, ...thaiVerticalRoom(size), color: dim ? c.textSecondary : c.text, textAlign: 'center' }}>{text}</Text>;
}

/** The facts about a letter, a label and its value on each line. */
function Facts({ q }: { q: LetterQuestion }) {
  const c = usePaper();
  const rows: { label: string; value: string; dot?: string }[] = q.consonant
    ? [
      { label: 'Start', value: startSound(q.consonant) },
      { label: 'End', value: q.consonant.final ?? 'never ends a syllable' },
      { label: 'Class', value: CLASS_NAMES[q.consonant.cls], dot: CLASS_COLORS[q.consonant.cls] },
    ]
    : [{ label: 'Sound', value: q.vowel.sound }, { label: 'Length', value: q.vowel.long ? 'Long' : 'Short' }];
  return (
    <View>
      {rows.map(({ label, value, dot }) => (
        <View key={label} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m, paddingVertical: space.s, borderTopWidth: hairline, borderTopColor: c.border }}>
          <Text style={{ ...type.subhead, color: c.textSecondary }}>{label}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
            {dot ? <View style={{ width: 10, height: 10, borderRadius: radius.pill, backgroundColor: dot }} /> : null}
            <Text style={{ ...type.subhead, fontWeight: '600', color: c.text }}>{value}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

/** The example word and, for a letter seldom or no longer used, a pill saying so. */
function Example({ q }: { q: LetterQuestion }) {
  const c = usePaper();
  const line = q.consonant ? `${q.consonant.word}, ${q.consonant.meaning}` : `${q.vowel.example.text} (${q.vowel.example.roman}), ${q.vowel.example.meaning}`;
  const rarity = q.consonant?.rarity;
  return (
    <View style={{ alignItems: 'center', gap: space.s }}>
      <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{line}</Text>
      {rarity ? (
        <View style={{ backgroundColor: c.fill, borderRadius: radius.pill, paddingHorizontal: space.s, paddingVertical: space.xs }}>
          <Text style={{ ...type.caption, fontWeight: '600', color: c.textSecondary }}>{rarity === 'obsolete' ? 'No longer used' : 'Rare'}</Text>
        </View>
      ) : null}
    </View>
  );
}

/**
 * Thai's Letters in Reading the script: every consonant and vowel asked both ways, a letter to its
 * sound and its name back to the letter, each picked from four (thai/letterQuiz.ts). Each question
 * comes once before any repeats, and one missed comes back a few later. As Review's card
 * (PracticeCard.tsx). Nothing is scheduled or saved: the letter skill cards are what Review asks.
 */
export function LettersQuiz({ tool, repo, language, onLanguage, practice }: Pick<ToolScreenProps, 'tool' | 'repo'> & {
  language: Language;
  onLanguage: (l: Language) => void;
  practice: React.ReactNode[] | undefined;
}) {
  const c = usePaper();
  const answer = useAnswer(repo, language);
  const marks = useMarks(tool.id, language);
  const retries = useRetries<number>();
  const button = useSoundingButton();
  const scope = `${language}|letters`;

  const [held, setHeld] = useState(() => deal(drawFromBag(language, tool.id, () => randomLetterQuestion(), keyOf)));
  const q = LETTER_QUESTIONS[held.index];
  const key = keyOf(held.index);
  const right = letterAnswer(q);
  const naming = q.kind === 'name';
  const prompt = namePrompt(q);
  /** A consonant's name, or a word with the vowel (a vowel alone isn't a word). */
  const spoken: Phrase = { text: prompt.say };
  useAnswerReady(answer, spoken);
  // A name is asked by ear as well as in writing, so it plays by itself.
  useEffect(() => { if (naming) answer.speakWhenQuiet(spoken); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const [picked, setPicked] = useState<{ key: string; choice: string } | null>(null);
  const pick = picked?.key === key ? picked : null;
  const next = () => {
    answer.hide();
    setPicked(null);
    const draw = () => marks.pick(() => randomLetterQuestion(held.index), patternsOf, keyOf);
    setHeld(deal(retries.next(scope, String(held.index), draw)));
  };
  const choose = (choice: string) => {
    if (pick) return;
    setPicked({ key, choice });
    const isRight = choice === right;
    marks.mark(patternsOf(held.index), isRight);
    if (!isRight) retries.missed(scope, String(held.index), held.index);
    if (isRight) haptic.right(); else haptic.wrong();
    if (!naming) answer.speak(spoken);
  };
  const motion = useRef<CardMotion | null>(null);

  const front = naming ? (
    <View style={{ alignItems: 'center', gap: space.s }}>
      {pick ? null : <PlayCircle size="large" playing={button.playing} loading={button.loading} onPress={() => button.tap(() => answer.speak(spoken))} accessibilityLabel={button.playing ? 'Pause' : 'Play the name'} />}
      <Text style={{ ...type.cardBack, color: c.text, textAlign: 'center' }}>{prompt.title}</Text>
      <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{prompt.sub}</Text>
      {pick ? null : <Text style={{ ...type.subhead, color: c.textSecondary }}>{askName(q)}</Text>}
    </View>
  ) : (
    <View style={{ alignItems: 'center', gap: space.xs }}>
      <Glyph text={questionLetter(q)} size={64} />
      <Text style={{ ...type.subhead, color: c.textSecondary }}>{askSound(q)}</Text>
    </View>
  );

  /** On a wrong name, what was picked, beside the right letter to compare. */
  const mistaken = naming && pick && pick.choice !== right
    ? LETTER_QUESTIONS.find((x) => x.kind === 'name' && questionLetter(x) === pick.choice)
    : undefined;
  const back = pick ? (
    <View style={{ gap: space.m }}>
      <View style={{ alignItems: 'center' }}>
        {pick.choice === right ? <Status tone="good">{naming ? 'Right.' : `Right. ${right}.`}</Status> : <Status tone="bad">{`Incorrect. It's ${right}.`}</Status>}
      </View>
      {naming ? (
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: space.xxl }}>
          {[q, ...(mistaken ? [mistaken] : [])].map((x, i) => (
            <View key={questionLetter(x)} style={{ alignItems: 'center', flexShrink: 1 }}>
              <Glyph text={questionLetter(x)} size={48} dim={i > 0} />
              <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{namePrompt(x).title}</Text>
            </View>
          ))}
        </View>
      ) : (
        <Text accessibilityLanguage={LANGUAGES[language].speech} style={{ ...type.cardBack, color: c.text, textAlign: 'center' }}>{q.consonant ? q.consonant.name : vowelSyllable(q.vowel)}</Text>
      )}
      <Example q={q} />
      <Facts q={q} />
    </View>
  ) : undefined;

  return (
    <ToolScreen
      tool={tool}
      language={language}
      onLanguage={(l) => { onLanguage(l); answer.hide(); }}
      shown={answer.shown}
      onRandomize={next}
      onShow={() => {}}
      onMark={next}
      fill
      footer={(
        <PickFooter answered={!!pick} onNext={next}>
          <OptionChoices columns={2} glyph={naming} options={held.options.map((value) => ({ value, label: value }))} right={right} picked={pick} onChoose={choose} />
        </PickFooter>
      )}
      menu={practice}
    >
      <PracticeCard
        questionKey={key}
        cardKey={`${key}|${pick?.choice ?? ''}`}
        swipe={false}
        motion={motion}
        onMark={() => {}}
        onPlay={pick ? () => answer.speak(spoken) : undefined}
        speech={LANGUAGES[language].speech}
        front={front}
        back={back}
      />
    </ToolScreen>
  );
}
