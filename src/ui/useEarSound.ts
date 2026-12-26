import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { Directory, File, Paths } from 'expo-file-system';
import { useCallback, useEffect, useRef, useState } from 'react';
import { fnvHash } from '../core/order';
import { inSlices } from '../core/slices';
import { AUTOPLAY_WAIT_MS, sounding, whenQuiet } from '../core/sounding';
import { hasSoundTurn, takeSoundTurn } from '../core/soundTurn';
import { wavBytes } from '../tools/ear/clip';
import type { Sound } from '../tools/earTraining/questions';
import { earSamples } from '../tools/earTraining/synth';
import { startIdleSession } from './listeningAudio';
import { useOutputWake } from './useOutputWake';
import { stopSpeechIfRunning } from './usePhoneSpeech';
import { trackPlayer, useSoundWait, playTracked } from './useSoundingButton';

/** Where the sounds are written to be played: the caches folder, emptied each time a card opens, since none is ever asked for again. */
const folder = () => new Directory(Paths.cache, 'ear-training');

/**
 * Plays ear training's sounds (src/tools/earTraining/synth.ts), made on the phone and written as a small WAV each.
 * Making one takes the phone long enough to notice, so `ready` makes the next question's while this one is answered. Only
 * the sound asked for last is heard: one still being made gives way to it, and to any other sound on the screen (soundTurn.ts).
 */
export function useEarSound() {
  const player = useRef<AudioPlayer | null>(null);
  const untrack = useRef<(() => void) | null>(null);
  const latest = useRef(0);
  const made = useRef(new Map<string, Promise<File>>());
  const wake = useOutputWake();
  const { wait: shownWait, loading } = useSoundWait();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    try { if (folder().exists) folder().delete(); } catch { /* iOS clears it in its own time */ }
    return () => { latest.current++; untrack.current?.(); untrack.current = null; player.current?.remove(); player.current = null; };
  }, []);

  const make = useCallback((sound: Sound): Promise<File> => {
    const name = `${fnvHash(JSON.stringify(sound)).toString(16)}.wav`;
    const had = made.current.get(name);
    if (had) return had;
    const making = inSlices(earSamples(sound)).then((samples) => {
      folder().create({ idempotent: true, intermediates: true });
      const file = new File(folder(), name);
      file.create({ overwrite: true });
      file.write(wavBytes(samples));
      return file;
    });
    made.current.set(name, making);
    making.catch(() => made.current.delete(name));
    return making;
  }, []);

  /** Settles once it starts, or won't. `wait`: nobody tapped for it, so it lets what's playing finish first. */
  const play = useCallback(async (sound: Sound, { wait }: { wait?: boolean } = {}) => {
    const mine = ++latest.current;
    const place = takeSoundTurn();
    const wanted = () => mine === latest.current && hasSoundTurn(place);
    const making = make(sound);
    making.catch(() => undefined);
    if (wait) await whenQuiet(sounding, AUTOPLAY_WAIT_MS);
    if (!wanted()) return;
    sounding.stop();
    const starting = (async () => {
      let file: File;
      try {
        file = await making;
      } catch {
        if (wanted()) setFailed(true);
        return;
      }
      await stopSpeechIfRunning();
      await wake();
      if (!wanted()) return;
      await startIdleSession();
      if (!wanted()) return;
      setFailed(false);
      if (!player.current) {
        player.current = createAudioPlayer(null, { keepAudioSessionActive: true });
        untrack.current = trackPlayer(player.current);
      }
      player.current.replace({ uri: file.uri });
      playTracked(player.current);
    })();
    if (wait) shownWait(starting);
    await starting;
  }, [make, wake, shownWait]);

  return {
    play,
    /** Makes these ahead, one after another, so the first isn't held up by the rest. */
    ready: useCallback(async (sounds: readonly Sound[]) => { for (const s of sounds) await make(s).catch(() => undefined); }, [make]),
    /** Calls off a sound that hasn't started. */
    drop: useCallback(() => { latest.current++; }, []),
    /** One that plays by itself is still being made. */
    loading,
    /** The latest one couldn't be written, so nothing was heard. */
    failed,
  };
}
