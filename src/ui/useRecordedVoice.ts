import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { sounding } from '../core/sounding';
import { hasSoundTurn, takeSoundTurn } from '../core/soundTurn';
import type { Repo } from '../db/repo';
import { useApp } from './AppContext';
import { drillClip, drillClipSoon } from './drillClips';
import { startIdleSession } from './listeningAudio';
import { useOutputWake } from './useOutputWake';
import { stopSpeechIfRunning, usePhoneSpeech } from './usePhoneSpeech';
import { playedThrough, trackPlayer } from './useSoundingButton';

export interface SayOptions {
  /** A word rather than a line: the phone's voice, where it's the one to say it, reads it a little slower (`OMNI_RATE`). */
  word?: boolean;
  /** Keeps the recording for offline use (`drillClip`), for a short fixed list. */
  keep?: boolean;
}

/**
 * Says what a screen writes itself (a Practice answer, a cram's line, How it sounds' words) in the Azure
 * voice chosen for its language in Settings, Voices, recorded the first time and played from the phone
 * after. The phone's voice says it instead where there's no Azure voice, Read & Listen is off, or the
 * recording takes too long to come (`drillClipSoon`), so a play button always plays. One sound at a time:
 * the latest asked for stops the one playing and drops any still waiting, on this hook or another.
 *
 * A card's word goes through `useReviewSound`, and a word tapped in a text through `useWordAudio`, which
 * records nothing: most are tapped once, and waiting on a recording each time would hold up reading.
 */
export function useRecordedVoice(repo: Repo) {
  const { api } = useApp().reader;
  const phone = usePhoneSpeech(repo);
  const wake = useOutputWake();
  const player = useRef<AudioPlayer | null>(null);
  const untrack = useRef<(() => void) | null>(null);
  // The turn this hook last took, so leaving the screen drops its own waiting request and not another screen's.
  const mine = useRef(-1);
  const drop = useCallback(() => { if (hasSoundTurn(mine.current)) takeSoundTurn(); }, []);
  useEffect(() => () => {
    drop();
    untrack.current?.(); untrack.current = null;
    player.current?.remove(); player.current = null;
  }, [drop]);

  /** Says `text`, or several lines one after the other: each is recorded on its own, so a long text starts as soon as its first line is ready. */
  const say = useCallback(async (text: string | readonly string[], speech: string | undefined, { word = false, keep = false }: SayOptions = {}) => {
    const turn = mine.current = takeSoundTurn();
    phone.cancelPending();
    await stopSpeechIfRunning();
    if (!hasSoundTurn(turn)) return;
    sounding.stop();
    const lines = (typeof text === 'string' ? [text] : text).filter((line) => line.trim());
    for (let i = 0; i < lines.length; i++) {
      const uri = speech ? await drillClipSoon(repo, api, lines[i], speech, { keep }) : undefined;
      if (!hasSoundTurn(turn)) return;
      if (!uri) {
        const rest = lines.slice(i).join(' ');
        if (word || !speech) void phone.sayWord(rest, speech);
        else void phone.sayLine(rest, speech, false);
        return;
      }
      // The next line is recorded while this one plays.
      if (speech && i + 1 < lines.length) void drillClip(repo, api, lines[i + 1], speech, { keep });
      // Bluetooth headphones that have been quiet lose the start of the next sound, all of a word.
      await wake();
      if (!hasSoundTurn(turn)) return;
      await startIdleSession();
      if (!hasSoundTurn(turn)) return;
      if (!player.current) {
        player.current = createAudioPlayer(null, { keepAudioSessionActive: true });
        untrack.current = trackPlayer(player.current);
      }
      const p = player.current;
      p.replace({ uri });
      p.play();
      if (i + 1 < lines.length) await playedThrough(p);
      if (!hasSoundTurn(turn)) return;
    }
  }, [repo, api, phone, wake]);

  return useMemo(() => ({
    say,
    /** Records `text` before it's asked for, so it plays at once. */
    prepare: (text: string, speech: string | undefined) => { if (speech) void drillClip(repo, api, text, speech); },
    /** Stops what this hook is saying, or was about to. */
    stop: () => { drop(); player.current?.pause(); phone.stop(); },
  }), [say, repo, api, phone, drop]);
}

export type RecordedVoice = ReturnType<typeof useRecordedVoice>;
