import { useAudioPlayer } from 'expo-audio';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Language } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { isSlow, NORMAL_RATE, SLOW_RATE } from '../../reader/playbackRate';
import { speedFor } from '../../reader/prefs';
import { prefs } from '../../reader/storage';
import { drillClip } from '../drillClips';
import { startIdleSession } from '../listeningAudio';
import { stopSpeechIfRunning, usePhoneSpeech } from '../usePhoneSpeech';
import { useOutputWake } from '../useOutputWake';
import type { CompareOriginal } from '../useSelfRecording';
import { useTrackedPlayer } from '../useSoundingButton';
import type { ToolScreenProps } from './index';

/** The longest a tap waits for a line to be recorded before the phone's voice says it (the recording is kept for next time). */
const CLIP_WAIT_MS = 2500;

/**
 * The corrected lines of How it went, said aloud: in the Azure voice chosen for the language in Settings,
 * Voices, recorded the first time a line is played (`drillClip`), else in the phone's voice. One sound at a
 * time across the lines: a line about to play or record claims the turn, which stops whichever had it.
 */
export function useCorrectedVoice({ repo, readerApi, language }: Pick<ToolScreenProps, 'repo' | 'readerApi'> & { language: Language }) {
  const speech = LANGUAGES[language].speech;
  const player = useAudioPlayer(null, { keepAudioSessionActive: true });
  useTrackedPlayer(player);
  const wake = useOutputWake();
  const phone = usePhoneSpeech(repo);
  // Counts requests: one a newer one replaced, or that a stop dropped, plays nothing.
  const asked = useRef(0);
  const turn = useRef<(() => void) | null>(null);
  // The line recording now, by its index: the others' buttons wait, since what they play would be recorded too.
  const [recordingLine, setRecordingLine] = useState<number | null>(null);
  useEffect(() => () => { asked.current++; phone.cancelPending(); void stopSpeechIfRunning(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const stop = useCallback(() => {
    asked.current++;
    player.pause();
    phone.cancelPending();
    void stopSpeechIfRunning();
  }, [player, phone]);
  const slowNow = useCallback(() => isSlow(speedFor(prefs(), language)), [language]);
  const clipOf = useCallback((text: string) => Promise.race([
    drillClip(repo, readerApi, text, speech),
    new Promise<undefined>((resolve) => { setTimeout(() => resolve(undefined), CLIP_WAIT_MS); }),
  ]), [repo, readerApi, speech]);

  return useMemo(() => ({
    recordingLine,
    setRecordingLine,
    /** A line's own sounds are about to start: the line that had the turn is told to stop, and so is this voice. */
    claim: (stopLine: () => void) => {
      if (turn.current !== stopLine) turn.current?.();
      turn.current = stopLine;
      stop();
    },
    play: async (text: string) => {
      const mine = ++asked.current;
      const uri = await clipOf(text);
      if (asked.current !== mine) return;
      if (!uri) { void phone.sayLine(text, speech, slowNow()); return; }
      // Bluetooth headphones that have been quiet lose the start of the next sound (useOutputWake).
      await wake();
      if (asked.current !== mine) return;
      await startIdleSession();
      if (asked.current !== mine) return;
      player.replace({ uri });
      player.setPlaybackRate(slowNow() ? SLOW_RATE : NORMAL_RATE, 'high');
      player.play();
    },
    /** What Compare plays before the learner's own voice. */
    original: async (text: string): Promise<CompareOriginal> => {
      const uri = await clipOf(text);
      if (uri) return { source: { uri }, rate: slowNow() ? SLOW_RATE : NORMAL_RATE };
      return { say: () => phone.sayLineToEnd(text, speech, slowNow()), stopSaying: stop };
    },
  }), [recordingLine, stop, clipOf, phone, player, speech, slowNow, wake]);
}

export type CorrectedVoice = ReturnType<typeof useCorrectedVoice>;
