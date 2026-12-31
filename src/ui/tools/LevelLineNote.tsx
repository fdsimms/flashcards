import React, { useRef } from 'react';
import { View } from 'react-native';
import { saidLevel } from '../../core/levelLine';
import type { PitchLine } from '../../core/pitch';
import { Text } from '../kit';
import { NO_PITCH, PitchChart } from '../PitchChart';
import { usePitchLines } from '../pitchLines';
import { PlayDot } from '../PlayCircle';
import { RecordYourself } from '../RecordYourself';
import { hairline, radius, smooth, space, type, useTheme } from '../theme';
import type { CorrectedVoice } from './useCorrectedVoice';
import type { LevelLine } from './useLevelLines';
import { useLineTake } from './useLineTake';

const SAYS = {
  level: { title: 'Your voice stayed almost level', body: 'This line goes up and down. Play it, then say it the same way.' },
  still: { title: 'Still almost level', body: 'Play it once more, and make the ups and downs bigger than feels right.' },
  moves: { title: 'Your voice goes up and down now', body: "The app can't tell whether each tone was right. Tap Compare and listen." },
  none: { title: NO_PITCH.what, body: NO_PITCH.next },
};

/**
 * Under a Thai line of the owner's that had the right words but was said almost level (useLevelLines.ts): the line to hear,
 * then its pitch over the voice's with the words under it, and the line to say again. The owner's choice, 31 December 2026,
 * over a part of its own at the end of How it went.
 *
 * It says whether the voice moved, and never that a tone was right. A new take is measured on the phone and stays there.
 */
export function LevelLineNote({ index, text, level, take, voice, line, note }: {
  index: number;
  text: string;
  level: LevelLine;
  /** The line as it was said in the conversation. */
  take: string | undefined;
  voice: CorrectedVoice;
  /** The line itself, beside its play button, then what's said about its words. */
  line: React.ReactNode;
  note: React.ReactNode;
}) {
  const c = useTheme();
  const { rec, play, waiting, opacity } = useLineTake({ index, text, take, voice });
  const measured = usePitchLines(rec.takeUri ?? undefined, level.recordingUri);
  // The last take measured stays up while a new one is, starting with the conversation's, which was measured before the note was shown.
  const last = useRef<{ take: string | undefined; yours: PitchLine | null }>({ take, yours: level.yours });
  if (measured) last.current = { take: measured.take, yours: 'failed' in measured ? null : measured.yours };
  const { yours } = last.current;
  const says = !yours ? SAYS.none : !saidLevel(yours, level.recording) ? SAYS.moves : last.current.take === take ? SAYS.level : SAYS.still;
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
        <View style={{ flex: 1 }}>{line}</View>
        <View {...waiting} style={{ opacity }}><PlayDot label="Play the line" {...play} /></View>
      </View>
      {note}
      <View style={{ gap: space.m, padding: space.m, marginTop: space.xs, borderRadius: radius.l, ...smooth, backgroundColor: c.surface, borderWidth: hairline, borderColor: c.border }}>
        <View accessible accessibilityLiveRegion="polite" style={{ gap: space.xs }}>
          <Text style={{ ...type.headline, color: says === SAYS.moves ? c.goodInk : c.text }}>{says.title}</Text>
          <Text style={{ ...type.subhead, color: c.textSecondary }}>{says.body}</Text>
        </View>
        {yours ? <PitchChart recording={level.recording} yours={yours} words={level.words} /> : null}
        <View {...waiting} style={{ flexDirection: 'row', opacity }}>
          <RecordYourself rec={rec} label="Record" size="box" />
        </View>
      </View>
    </>
  );
}
