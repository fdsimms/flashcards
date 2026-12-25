import React from 'react';
import { View } from 'react-native';
import { hasThai, japaneseFont, thaiTextStyle } from '../../core/script';
import { LANGUAGES } from '../../reader/languages';
import type { HearingWord } from '../../tools/hearing';
import { AnswerChoice } from '../AnswerChoice';
import { useLanguageFont } from '../AppFont';
import { type AnswerState, Text } from '../kit';
import { space, type, useTheme } from '../theme';
import type { PlaySound } from '../useSoundingButton';
import { PlayButton, ToolLanguage } from './ToolScreen';
import type { HeardIn } from './useHearingAudio';

/** What Hearing sounds' questions are drawn with, in Practice (HearingTool.tsx) and on a skill card in Review (SkillHearing.tsx). */

/** Why a word made no sound: one only a recording can say (`needsRecording`), with none kept. */
export const NOT_PLAYED = "Couldn't play this word. It needs its recording, and your server is off or couldn't be reached.";

/** What the line under the play button says about the voice. */
export function voiceLine(heard: HeardIn | null): string | undefined {
  if (!heard) return undefined;
  if (heard.kind === 'voice') return heard.of > 1 ? `Voice ${heard.index + 1} of ${heard.of}. Play it again for another voice.` : undefined;
  if (heard.kind === 'none') return NOT_PLAYED;
  if (heard.why === 'off') return "Only the phone's voice. Turn on your server to hear each word in 3 or 4 voices.";
  if (heard.why === 'unreachable') return "Only the phone's voice: your server couldn't be reached. Words recorded before still play in their voices.";
  return "Only the phone's voice: your server has no voices for this language.";
}

/** What to listen for, under a miss: the sound's name, where the card doesn't already say it, its tip, and that the words can be compared. */
export function ListenFor({ label, tip, compare }: { label?: string; tip: string; /** The words are listed under it, each with a play button. */ compare: boolean }) {
  const c = useTheme();
  return (
    <View style={{ gap: space.xs }}>
      {label ? <Text style={{ ...type.sheetTitle, color: c.text }}>{label}</Text> : null}
      <Text style={{ ...type.body, color: c.textBody }}>{tip}</Text>
      {compare ? <Text style={{ ...type.subhead, color: c.textSecondary }}>Play each word below to compare them.</Text> : null}
    </View>
  );
}

/**
 * A word with its romanization, where that isn't the word again (Polish), and its meaning under it. `beside` puts both
 * next to a romanized word, as tall as one with its meaning alone: Review's footer has a line of its own over the
 * choices, and three lines each left the card too little room for its play button.
 */
export function WordLines({ word, beside }: { word: HearingWord; beside?: boolean }) {
  const c = useTheme();
  const language = React.useContext(ToolLanguage);
  const font = useLanguageFont(language);
  const wordStyle = { ...(hasThai(word.word) ? { ...thaiTextStyle('large'), fontSize: 26 } : { ...type.title, fontWeight: '400' as const }), ...japaneseFont(word.word, 'ja', font) };
  const romanized = word.roman !== word.word;
  const written = <Text accessibilityLanguage={language ? LANGUAGES[language].speech : undefined} style={{ ...wordStyle, color: c.text }}>{word.word}</Text>;
  const said = romanized ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{word.roman}</Text> : null;
  const meaning = <Text style={{ ...type.subhead, color: c.textSecondary }}>{word.meaning}</Text>;
  if (beside && romanized) {
    return (
      // As tall as the play button that comes at the choice's end once it's answered, so the choice doesn't grow then.
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.l, minHeight: 44 }}>
        <View style={{ maxWidth: '60%' }}>{written}</View>
        <View style={{ flex: 1 }}>{said}{meaning}</View>
      </View>
    );
  }
  return <View style={{ gap: 2 }}>{written}{said}{meaning}</View>;
}

/** One word to choose: its romanization and meaning are shown before answering too, since telling the sounds apart is the question, not reading. */
export function WordChoice({ word, beside, state, onPress, onPlay }: {
  word: HearingWord;
  /** As `WordLines` takes it. */
  beside?: boolean;
  state: AnswerState;
  onPress: () => void;
  onPlay?: PlaySound;
}) {
  return (
    <AnswerChoice
      state={state}
      onPress={onPress}
      accessibilityLabel={[word.word, ...(word.roman !== word.word ? [word.roman] : []), word.meaning].join(', ')}
      trail={onPlay ? <PlayButton label={`Play ${word.word}`} onPress={onPlay} /> : undefined}
    >
      <WordLines word={word} beside={beside} />
    </AnswerChoice>
  );
}
