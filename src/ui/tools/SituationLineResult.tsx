import React from 'react';
import { View } from 'react-native';
import type { Language, SituationFeedback } from '../../reader/api';
import type { Retry } from '../../reader/situations';
import { Text } from '../kit';
import { space, type, useTheme } from '../theme';
import { TapSentence } from '../TapSentence';
import { CorrectedLine } from './CorrectedLine';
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
}

/**
 * One of the owner's lines in How it went: the line, or the line against its correction, then what Claude heard
 * and why. The line a conversation was picked up again from (`retry`) shows both tries.
 */
export function SituationLineResult({ line, own, retry, language, look, lang, voice, takeOf, levelOf }: LineLook & {
  line: SituationFeedback['lines'][number];
  own: string;
  retry?: Retry;
}) {
  const c = useTheme();
  const ok = line.verdict === 'right';
  const level = ok ? levelOf(line.index) : undefined;
  const again = retry?.from === line.index ? retry : undefined;
  const label = { ...type.overline, color: c.textSecondary };
  const about = (
    <>
      {line.heard || line.meant ? (
        <Text style={{ ...type.footnote, color: c.textSecondary }}>
          {'Heard as: '}
          {line.heard ? <Text accessibilityLanguage={lang} style={{ ...type.footnote, color: c.text }}>{line.heard}</Text> : null}
          {line.heard && line.meant ? ` (“${line.meant}”)` : line.meant ? `“${line.meant}”` : ''}
        </Text>
      ) : null}
      <Text style={{ ...type.footnote, color: ok ? c.countDue : c.textSecondary }}>{level ? 'The words are right.' : line.note}</Text>
    </>
  );
  const said = <SaidLine index={line.index} text={own} language={language} look={look} lang={lang} />;
  return (
    <>
      {again ? (
        <View style={{ gap: space.xs }}>
          <Text style={label}>Last time</Text>
          <Text accessibilityLanguage={lang} style={{ ...look, color: c.textSecondary }}>{again.said}</Text>
        </View>
      ) : null}
      {ok ? (
        <>
          {again ? <Text style={label}>This time</Text> : null}
          {level ? <LevelLineNote index={line.index} text={own} level={level} take={takeOf(line.index)} voice={voice} line={said} note={about} /> : <>{said}{about}</>}
        </>
      ) : (
        <CorrectedLine line={line} own={own} ownLabel={again ? 'This time' : undefined} language={language} take={takeOf(line.index)} voice={voice}>{about}</CorrectedLine>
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
