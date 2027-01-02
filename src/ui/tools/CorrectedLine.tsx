import React from 'react';
import { View } from 'react-native';
import type { Language, SituationFeedback } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { lineComparison } from '../../reader/lineCompare';
import { PlayDot } from '../PlayCircle';
import { RecordYourself } from '../RecordYourself';
import { Text } from '../kit';
import { type, useTheme } from '../theme';
import { TypedDiff } from '../TypedDiff';
import type { CorrectedVoice } from './useCorrectedVoice';
import { useLineTake } from './useLineTake';

const CORRECTED = { short: 'Corrected', spoken: 'the corrected line' };

/**
 * One line of the owner's that Claude corrected, in How it went and after a One-minute talk: what they said against it said right, with a
 * play button beside it and its English under it (so the owner can tell whether it's what they were trying to
 * say), what Claude heard and why (`children`), then Yours, Compare and the microphone
 * (RecordYourself.tsx, as Review has them). Yours starts as what they said in the conversation (`take`); a line
 * that was typed starts with Record. Compare plays the corrected line, then theirs. Nothing judges how it
 * sounded (only a line whose words were right can get a note on that, LevelLineNote.tsx), and no recording leaves the phone.
 */
export function CorrectedLine({ line, own, ownLabel, language, take, voice, children }: {
  line: Pick<SituationFeedback['lines'][number], 'index' | 'corrected' | 'corrected_english' | 'misheard'>;
  own: string;
  /** The heading over what they said, in place of Yours. */
  ownLabel?: string;
  language: Language;
  /** The line as it was said in the conversation; undefined when it was typed or fixed by hand. */
  take: string | undefined;
  voice: CorrectedVoice;
  children: React.ReactNode;
}) {
  const c = useTheme();
  const { rec, play, waiting, opacity } = useLineTake({ index: line.index, text: line.corrected, take, voice });
  return (
    <>
      <TypedDiff
        comparison={lineComparison(line, own)}
        showExpected
        size="body"
        lang={LANGUAGES[language].speech}
        typedLabel={ownLabel}
        expectedLabel="Corrected"
        showLine={false}
        tap={{ language, english: line.corrected_english ?? '', said: line.index }}
        expectedAction={(
          <View {...waiting} style={{ opacity }}>
            <PlayDot label="Play the corrected line" {...play} />
          </View>
        )}
      />
      {line.corrected_english ? <Text style={{ ...type.footnote, color: c.text }}>{`In English: “${line.corrected_english}”`}</Text> : null}
      {children}
      <View {...waiting} style={{ flexDirection: 'row', opacity }}>
        <RecordYourself rec={rec} label="Record" size="box" original={CORRECTED} />
      </View>
    </>
  );
}
