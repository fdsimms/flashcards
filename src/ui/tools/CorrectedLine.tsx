import React from 'react';
import { View } from 'react-native';
import type { Language, SituationFeedback } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { lineComparison } from '../../reader/lineCompare';
import { PlayDot } from '../PlayCircle';
import { RecordYourself } from '../RecordYourself';
import { Text } from '../kit';
import { hairline, space, type, useTheme } from '../theme';
import { TypedDiff } from '../TypedDiff';
import { English } from './English';
import type { CorrectedVoice } from './useCorrectedVoice';
import { useLineTake } from './useLineTake';

const CORRECTED = { short: 'Corrected', spoken: 'the corrected line' };

/**
 * One line of the owner's that Claude corrected, in How it went and after a One-minute talk: what they said against it said right, with a
 * play button beside it, each with its English under it (so the owner can tell whether it's what they were trying to
 * say), why (`children`), divided by thin lines (the owner's choice, 2 January 2027, over boxed sentences), then Yours, Compare and the microphone
 * (RecordYourself.tsx, as Review has them). Yours starts as what they said in the conversation (`take`); a line
 * that was typed starts with Record. Compare plays the corrected line, then theirs. Nothing judges how it
 * sounded (only a line whose words were right can get a note on that, LevelLineNote.tsx), and no recording leaves the phone.
 */
export function CorrectedLine({ line, own, ownLabel, language, take, voice, meant, heard, children }: {
  line: Pick<SituationFeedback['lines'][number], 'index' | 'corrected' | 'corrected_english' | 'misheard'>;
  own: string;
  /** The heading over what they said, in place of Yours. */
  ownLabel?: string;
  language: Language;
  /** The line as it was said in the conversation; undefined when it was typed or fixed by hand. */
  take: string | undefined;
  voice: CorrectedVoice;
  /** What their own line says in English, as Claude understood it. */
  meant?: string;
  /** Over that, for a line written in Latin letters: what it was taken to say. */
  heard?: React.ReactNode;
  /** Why it was corrected. */
  children: React.ReactNode;
}) {
  const c = useTheme();
  const { rec, play, waiting, opacity } = useLineTake({ index: line.index, text: line.corrected, take, voice });
  const comparison = lineComparison(line, own);
  const corrected = line.corrected_english;
  // The same English twice says nothing, so it's under the correction alone, which isn't shown for a line typed just right.
  const mine = comparison.exact ? meant || corrected : meant === corrected ? '' : meant;
  const ruled = { gap: space.xs, borderTopWidth: hairline, borderTopColor: c.border, paddingTop: space.m } as const;
  return (
    <>
      <TypedDiff
        comparison={comparison}
        ruled
        typedNote={heard || mine ? <>{heard}<English text={mine} /></> : null}
        expectedNote={<English text={corrected} />}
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
      {children ? (
        <View style={ruled}>
          <Text style={{ ...type.overline, color: c.textSecondary }}>Why</Text>
          {children}
        </View>
      ) : null}
      <View {...waiting} style={{ flexDirection: 'row', borderTopWidth: hairline, borderTopColor: c.border, paddingTop: space.m, opacity }}>
        <RecordYourself rec={rec} label="Record" size="box" original={CORRECTED} />
      </View>
    </>
  );
}
