import { useAudioPlayer } from 'expo-audio';
import { useCallback, useEffect, useRef, useState } from 'react';
import { failureText } from '../core/failure';
import { TONE_HELP_RECORDINGS } from '../tools/norwegian/hearing';
import { useApp } from './AppContext';
import { startIdleSession } from './listeningAudio';
import { nativeClip } from './nativeClips';
import { useOutputWake } from './useOutputWake';
import { useTrackedPlayer, playTracked } from './useSoundingButton';

/**
 * Plays the word tone help sheet's words, each from one native speaker's recording (`TONE_HELP_RECORDINGS`) and never
 * another voice: Azure's often get the tones wrong. All of them are got as the sheet opens, one at a time, and kept,
 * so a tap plays at once. A word that can't be got says why when it's tapped.
 */
export function useToneClips() {
  const { api } = useApp().reader;
  const player = useAudioPlayer(null, { keepAudioSessionActive: true });
  useTrackedPlayer(player);
  const wake = useOutputWake();
  /** The word tapped whose recording is still on its way. */
  const [waiting, setWaiting] = useState<string | null>(null);
  const [failed, setFailed] = useState<{ word: string; message: string } | null>(null);
  // Only the latest word tapped plays, and none once the sheet is closed.
  const latest = useRef(0);
  useEffect(() => () => { latest.current++; }, []);

  useEffect(() => {
    if (!api) return;
    let live = true;
    (async () => {
      for (const [word, title] of Object.entries(TONE_HELP_RECORDINGS)) {
        if (!live) return;
        // The server or Commons can't be reached: the rest would only fail as many times, and a tap says why.
        try { await nativeClip(api, 'nb', word, title); } catch { return; }
      }
    })();
    return () => { live = false; };
  }, [api]);

  const play = useCallback(async (word: string) => {
    const mine = ++latest.current;
    player.pause();
    setFailed(null);
    setWaiting(word);
    let uri: string;
    try {
      uri = await nativeClip(api, 'nb', word, TONE_HELP_RECORDINGS[word]);
    } catch (e) {
      if (mine !== latest.current) return;
      setWaiting(null);
      setFailed({ word, message: failureText(e, { what: `Couldn't get the recording of ${word}.`, next: 'Try again.' }) });
      return;
    }
    if (mine !== latest.current) return;
    setWaiting(null);
    // Bluetooth headphones that have been quiet lose the start of the next sound, all of a word.
    await wake();
    if (mine !== latest.current) return;
    await startIdleSession();
    if (mine !== latest.current) return;
    player.replace({ uri });
    playTracked(player);
  }, [api, player, wake]);

  return { play, waiting, failed };
}
