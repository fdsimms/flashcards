import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { Directory, File, Paths } from 'expo-file-system';
import { useCallback, useEffect, useRef } from 'react';
import { anchorClip, questionClip, wavBytes } from '../../tools/ear/clip';
import type { EarQuestion } from '../../tools/ear/eq';
import { useOutputWake } from '../useOutputWake';
import { stopSpeechIfRunning } from '../usePhoneSpeech';
import { startIdleSession } from '../listeningAudio';
import { trackPlayer, playTracked } from '../useSoundingButton';

/** Where a question's sound is written to play: the caches folder, so iOS may clear it, and a question is made again when it's missing. */
const folder = () => new Directory(Paths.cache, 'production-ear');

/**
 * Plays Production ear's sounds (src/tools/ear/clip.ts), made in memory and written as a small
 * WAV. `play` is the question's flat and boosted noise, `playAnchor` the tone at its band's center.
 * Whichever is asked last is the one heard: an earlier one still being made is dropped.
 */
export function useEarAudio() {
  const player = useRef<AudioPlayer | null>(null);
  const untrack = useRef<(() => void) | null>(null);
  const latest = useRef(0);
  const wake = useOutputWake();
  useEffect(() => () => { untrack.current?.(); untrack.current = null; player.current?.remove(); player.current = null; }, []);

  const say = useCallback(async (name: string, samples: () => Float32Array) => {
    const mine = ++latest.current;
    await stopSpeechIfRunning();
    player.current?.pause();
    let file: File;
    try {
      folder().create({ idempotent: true, intermediates: true });
      file = new File(folder(), name);
      if (!file.exists) {
        file.create({ overwrite: true });
        file.write(wavBytes(samples()));
      }
    } catch {
      return;
    }
    // Bluetooth headphones that have been quiet lose the start of the next sound.
    await wake();
    if (mine !== latest.current) return;
    await startIdleSession();
    if (mine !== latest.current) return;
    if (!player.current) {
      player.current = createAudioPlayer(null, { keepAudioSessionActive: true });
      untrack.current = trackPlayer(player.current);
    }
    player.current.replace({ uri: file.uri });
    playTracked(player.current);
  }, [wake]);

  return {
    play: useCallback((q: EarQuestion) => say(`ear-${q.band}-${q.seed}.wav`, () => questionClip(q)), [say]),
    playAnchor: useCallback((q: EarQuestion) => say(`ear-tone-${q.band}.wav`, () => anchorClip(q)), [say]),
  };
}
