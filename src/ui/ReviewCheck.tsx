import React from 'react';
import { View } from 'react-native';
import { answerNote } from '../core/speaking';
import { AnswerCheck } from './AnswerCheck';
import { useReviewPitch, type ReviewPitch } from './PitchLine';
import { RecordYourself } from './RecordYourself';
import type { SelfRecording } from './useSelfRecording';

type Voice = Omit<ReviewPitch, 'rec'> & {
  rec: SelfRecording;
  /** Whether the take's buttons are offered: not in Quiet mode. */
  buttons: boolean;
};

/**
 * Review's check under a card's word (AnswerCheck.tsx). With `voice`, how it was said is in the same box:
 * the pitch line and its checks, then Yours and Compare, with the checks' guide lines behind the box's ⓘ
 * (the owner's choice, 28 December 2026, over folding the pitch line behind a "Show pitch line" tap).
 */
export function ReviewCheck({ voice, ...check }: Omit<React.ComponentProps<typeof AnswerCheck>, 'note' | 'voice'> & { voice?: Voice }) {
  if (!voice) return <AnswerCheck {...check} note={answerNote(check.lang, check.spoken, [])} />;
  return <VoiceCheck voice={voice} {...check} />;
}

/** Its own component, so the take is measured only while its pitch is drawn here. */
function VoiceCheck({ voice, ...check }: Omit<React.ComponentProps<typeof AnswerCheck>, 'note' | 'voice'> & { voice: Voice }) {
  const pitch = useReviewPitch(voice);
  return (
    <AnswerCheck
      {...check}
      note={answerNote(check.lang, check.spoken, pitch?.guides ?? [])}
      voice={pitch || voice.buttons ? (
        <>
          {pitch?.body}
          {voice.buttons ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' }}>
              <RecordYourself rec={voice.rec} label="Record" size="card" />
            </View>
          ) : null}
        </>
      ) : undefined}
    />
  );
}
