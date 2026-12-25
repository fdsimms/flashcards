import React, { useCallback, useEffect, useRef } from 'react';
import { View } from 'react-native';
import { compareTyped } from '../../core/typedCompare';
import type { Language, SituationFeedback } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { idleMode } from '../listeningAudio';
import { PlayDot } from '../PlayCircle';
import { RecordYourself } from '../RecordYourself';
import { Text } from '../kit';
import { type, useTheme } from '../theme';
import { TypedDiff } from '../TypedDiff';
import { useSelfRecording } from '../useSelfRecording';
import { useSoundingButton } from '../useSoundingButton';
import type { CorrectedVoice } from './useCorrectedVoice';

const CORRECTED = { short: 'Corrected', spoken: 'the corrected line' };

/**
 * One line of the owner's that Claude corrected, in How it went and after a One-minute talk: what they said against it said right, with a
 * play button beside it and its English under it (so the owner can tell whether it's what they were trying to
 * say), what Claude heard and why (`children`), then Yours, Compare and the microphone
 * (RecordYourself.tsx, as Review has them). Yours starts as what they said in the conversation (`take`); a line
 * that was typed starts with Record. Compare plays the corrected line, then theirs. Nothing judges how it
 * sounded, and no recording leaves the phone.
 */
export function CorrectedLine({ line, own, ownLabel, language, take, voice, children }: {
  line: Pick<SituationFeedback['lines'][number], 'index' | 'corrected' | 'corrected_english'>;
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
  const key = `line-${line.index}`;
  const { playing, loading, tap } = useSoundingButton();
  const stopLine = useRef<() => void>(() => undefined);
  const stopMine = useCallback(() => stopLine.current(), []);
  const rec = useSelfRecording(key, idleMode(), {
    onBeforeAudio: () => voice.claim(stopMine),
    original: () => voice.original(line.corrected),
  });
  stopLine.current = () => { rec.stop(false); rec.stopTake(); };
  // After the hook's own effect, which starts each key with no take.
  useEffect(() => { if (take) rec.adopt(take, key, true); }, [take, key]); // eslint-disable-line react-hooks/exhaustive-deps
  const { setRecordingLine } = voice;
  useEffect(() => {
    if (!rec.recording) return;
    setRecordingLine(line.index);
    return () => setRecordingLine(null);
  }, [rec.recording, line.index, setRecordingLine]);
  const waits = voice.recordingLine !== null && voice.recordingLine !== line.index;
  const waiting = { pointerEvents: waits ? 'none' : 'auto', accessibilityElementsHidden: waits } as const;
  return (
    <>
      <TypedDiff
        comparison={compareTyped(line.corrected, own)}
        showExpected
        size="body"
        lang={LANGUAGES[language].speech}
        typedLabel={ownLabel}
        expectedLabel="Corrected"
        showLine={false}
        tap={{ language, english: line.corrected_english ?? '', said: line.index }}
        expectedAction={(
          <View {...waiting} style={{ opacity: waits ? 0.45 : 1 }}>
            <PlayDot label="Play the corrected line" playing={playing} loading={loading} onPress={() => tap(() => { stopMine(); voice.claim(stopMine); return voice.play(line.corrected); })} />
          </View>
        )}
      />
      {line.corrected_english ? <Text style={{ ...type.footnote, color: c.text }}>{`In English: “${line.corrected_english}”`}</Text> : null}
      {children}
      <View {...waiting} style={{ flexDirection: 'row', opacity: waits ? 0.45 : 1 }}>
        <RecordYourself rec={rec} label="Record" size="card" original={CORRECTED} />
      </View>
    </>
  );
}
