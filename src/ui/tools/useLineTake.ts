import { useCallback, useEffect, useRef } from 'react';
import { idleMode } from '../listeningAudio';
import { useSelfRecording } from '../useSelfRecording';
import { useSoundingButton } from '../useSoundingButton';
import type { CorrectedVoice } from './useCorrectedVoice';

/**
 * One line of How it went to hear and say again: a play button for `text`, and Yours, Compare and the microphone
 * (RecordYourself.tsx), where Yours starts as what was said in the conversation (`take`). One sound at a time across
 * the lines (`useCorrectedVoice`), and while another line records, this one's buttons wait (`waiting`).
 */
export function useLineTake({ index, text, take, voice }: { index: number; text: string; take: string | undefined; voice: CorrectedVoice }) {
  const key = `line-${index}`;
  const { playing, loading, tap } = useSoundingButton();
  const stopLine = useRef<() => void>(() => undefined);
  const stopMine = useCallback(() => stopLine.current(), []);
  const rec = useSelfRecording(key, idleMode(), {
    onBeforeAudio: () => voice.claim(stopMine),
    original: () => voice.original(text),
  });
  stopLine.current = () => { rec.stop(false); rec.stopTake(); };
  // After the hook's own effect, which starts each key with no take.
  useEffect(() => { if (take) rec.adopt(take, key, true); }, [take, key]); // eslint-disable-line react-hooks/exhaustive-deps
  const { setRecordingLine } = voice;
  useEffect(() => {
    if (!rec.recording) return;
    setRecordingLine(index);
    return () => setRecordingLine(null);
  }, [rec.recording, index, setRecordingLine]);
  const waits = voice.recordingLine !== null && voice.recordingLine !== index;
  return {
    rec,
    /** For PlayDot. */
    play: { playing, loading, onPress: () => tap(() => { stopMine(); voice.claim(stopMine); return voice.play(text); }) },
    waiting: { pointerEvents: waits ? 'none' : 'auto', accessibilityElementsHidden: waits } as const,
    opacity: waits ? 0.45 : 1,
  };
}
