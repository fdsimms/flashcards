import React from 'react';
import { View } from 'react-native';
import type { Language, SituationFeedback } from '../../reader/api';
import { lineCorrected, lineRight } from '../../reader/notMistake';
import { rightNote } from '../../reader/rightLine';
import type { Retry } from '../../reader/situations';
import { Icon, Text } from '../kit';
import { NotAMistake } from '../NotAMistake';
import { space, type, useTheme } from '../theme';
import { TapSentence } from '../TapSentence';
import { WordRow, type AddingWords } from './AddWord';
import { AskLine } from './AskLine';
import { CorrectedLine } from './CorrectedLine';
import { English } from './English';
import { LevelLineNote } from './LevelLineNote';
import type { CorrectedVoice } from './useCorrectedVoice';
import type { LevelLine } from './useLevelLines';

export type TextLook = { fontSize: number; lineHeight: number; fontFamily?: string };

/** What every line of How it went is drawn with. */
export interface LineLook {
  language: Language;
  look: TextLook;
  lang: string;
  /** Says the corrected lines aloud. */
  voice: CorrectedVoice;
  /** What the owner said for a line, as recorded in the conversation (`useSituationTakes`). */
  takeOf: (index: number) => string | undefined;
  /** A line whose words were right, said almost level (`useLevelLines`). */
  levelOf: (index: number) => LevelLine | undefined;
  /** Says that a line's correction was no mistake, or takes that back (`useLineMarks`). */
  onMark: (line: SituationFeedback['lines'][number], dismissed: boolean) => void;
}

/**
 * One of the owner's lines in How it went: the line, or the line against its correction, each with its English, then why, Ask about this line, Not a mistake, and the words its correction needed, each with Add. One said to be no mistake is shown as it was said, as a right line is. The line a conversation
 * was picked up again from (`retry`) shows both tries.
 */
export function SituationLineResult({ line, own, retry, language, look, lang, voice, takeOf, levelOf, onMark, ...adding }: LineLook & AddingWords & {
  line: SituationFeedback['lines'][number];
  own: string;
  retry?: Retry;
}) {
  const c = useTheme();
  const ok = lineRight(line);
  // One that's wrong only by what the phone wrote counts as right, and its correction still shows what it was taken for.
  const asSaid = !lineCorrected(line);
  const level = ok ? levelOf(line.index) : undefined;
  const again = retry?.from === line.index ? retry : undefined;
  const label = { ...type.overline, color: c.textSecondary };
  // Only a line written in Latin letters has one: what it was taken to say, in the language's script.
  const heard = line.heard ? (
    <Text style={{ ...type.footnote, color: c.textSecondary }}>
      {'Heard as: '}
      <Text accessibilityLanguage={lang} style={{ ...type.footnote, color: c.text }}>{line.heard}</Text>
    </Text>
  ) : null;
  const note = <Text style={{ ...type.subhead, color: c.text }}>{line.note}</Text>;
  const about = (
    <>
      {heard}
      <English text={line.meant} />
      {ok ? (
        <View style={{ flexDirection: 'row', gap: space.s }}>
          <Icon name="checkmark" size={16} color={c.goodInk} weight="semibold" />
          <Text style={{ ...type.footnote, color: c.goodInk, flex: 1 }}>{level ? 'The words are right.' : rightNote(line)}</Text>
        </View>
      ) : note}
    </>
  );
  // None was kept for an English word asked for, or a line Claude couldn't make out, and an older server says nothing of it.
  const mark = line.correction === undefined ? null : <NotAMistake dismissed={!!line.dismissed} onChange={(on) => onMark(line, on)} means="It counts as right." />;
  const said = <SaidLine index={line.index} text={own} language={language} look={look} lang={lang} />;
  return (
    <>
      {again ? (
        <View style={{ gap: space.xs }}>
          <Text style={label}>Last time</Text>
          <Text accessibilityLanguage={lang} style={{ ...look, color: c.textSecondary }}>{again.said}</Text>
        </View>
      ) : null}
      {asSaid ? (
        <>
          {again ? <Text style={label}>This time</Text> : null}
          {level ? <LevelLineNote index={line.index} text={own} level={level} take={takeOf(line.index)} voice={voice} line={said} note={about} /> : <>{said}{line.dismissed ? mark : about}</>}
        </>
      ) : (
        <CorrectedLine line={line} own={own} ownLabel={again ? 'This time' : undefined} language={language} take={takeOf(line.index)} voice={voice} meant={line.meant} heard={heard}>{line.note ? note : null}</CorrectedLine>
      )}
      {asSaid ? null : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
          <AskLine line={line} own={own} language={language} />
          {mark}
        </View>
      )}
      {asSaid || !line.new_words?.length ? null : (
        <View style={{ gap: space.s, marginTop: space.s }}>
          <Text style={label}>{line.new_words.length > 1 ? 'New words' : 'New word'}</Text>
          {line.new_words.map((w) => <WordRow key={w.word} word={w.word} english={w.english} look={look} lang={lang} {...adding} />)}
        </View>
      )}
    </>
  );
}

/** A line of the owner's as they said it, its words to tap and a phrase in it to ask about. */
export function SaidLine({ index, text, language, look, lang }: { index: number; text: string } & Pick<LineLook, 'language' | 'look' | 'lang'>) {
  const c = useTheme();
  return (
    <TapSentence said={{ index, correction: false }} language={language} english="" style={{ ...look, color: c.text }} segments={[{ text, marked: false }]}>
      <Text accessibilityLanguage={lang} style={{ ...look, color: c.text }}>{text}</Text>
    </TapSentence>
  );
}
