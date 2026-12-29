import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Speech from 'expo-speech';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { AppState } from 'react-native';
import type { Playback } from '../core/cards';
import type { TtsTag } from '../core/tts';
import type { Card, RenderedCard } from '../core/types';
import type { Repo } from '../db/repo';
import { mediaFileUri } from '../media/mediaFiles';
import { AUTOPLAY_WAIT_MS, pageSideSpeech, sounding, whenQuiet } from '../core/sounding';
import { hasSoundTurn, takeSoundTurn } from '../core/soundTurn';
import { useApp } from './AppContext';
import { drillClip, drillClipSoon } from './drillClips';
import { idleMode } from './listeningAudio';
import { useSoundPrefs } from './soundPrefs';
import { useSelfRecording } from './useSelfRecording';
import { useOutputWake } from './useOutputWake';
import { stopSpeechIfRunning, usePhoneSpeech } from './usePhoneSpeech';
import { trackPlayer, playTracked } from './useSoundingButton';

// How long a recording may take to report playing before Review starts it again on a fresh player.
const RECORDING_START_WAIT_MS = 900;

/**
 * The sounds of the card Review is showing, kept beside Review rather than inside it: the note's
 * recording or the phone's voice (`speak`), the Example sentence's speaker button
 * (`speakSentence`), a template card's {{tts:}} tags (`readAloud`) and Record yourself (`self`).
 * Quiet mode plays nothing and stops what is playing (its play buttons say so: quietPlay.tsx).
 */
export function useReviewSound({ repo, rendered, current, quiet }: {
  repo: Repo;
  /** The card as drawn natively; undefined for a template card, which plays its own sounds in its page. */
  rendered: RenderedCard | undefined;
  current: Card | undefined;
  quiet: { active: boolean };
}) {
  // One player for the session's recorded audio, released when the screen closes.
  const player = useRef<AudioPlayer | null>(null);
  const phoneSpeech = usePhoneSpeech(repo);
  const wake = useOutputWake();
  const { api } = useApp().reader;
  const untrackPlayer = useRef<(() => void) | null>(null);
  useEffect(() => () => {
    // A sound still waiting its turn (for the last card's to finish, for the headphones) is dropped first: stopping what
    // plays ends that wait, and it would start over the deck list on a player nothing releases.
    speakSeq.current++;
    pageSeq.current++;
    phoneSpeech.cancelPending();
    untrackPlayer.current?.(); untrackPlayer.current = null;
    player.current?.remove(); player.current = null;
    Speech.stop();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- `phoneSpeech` is stable and the rest are refs

  /**
   * Plays what `playbackFor` / `autoplayFor` chose: the note's recording when it's allowed and the
   * file is here, as Anki plays it, else the phone's text-to-speech voice.
   */
  // Stopping speech that isn't running can pull the audio session out from under the recording that
  // starts right after, so ask the voice whether it is speaking rather than keep a flag nothing clears.
  // Record yourself: a take of your own voice for this card, played back next to its recording.
  // Compare plays the card's recording before the take, so it's offered only with that file here.
  const recordingUri = useMemo(() => (rendered?.audioFile ? mediaFileUri(rendered.audioFile) : undefined), [rendered?.audioFile]);
  const self = useSelfRecording(current?.id ?? null, idleMode(), {
    onBeforeAudio: () => {
      void stopSpeechIfRunning();
      player.current?.pause();
    },
    original: recordingUri ? () => ({ source: { uri: recordingUri } }) : null,
  });
  // Coming back to the app after an interruption (a notification's sound, a call) starts the audio session again.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => { if (state === 'active') setAudioModeAsync(idleMode()).catch(() => undefined); });
    return () => sub.remove();
  }, []);
  // Review plays in the app's idle session (`idleMode`), set again when Mute in Silent Mode is turned on or off,
  // and as Review opens while it's on: a card page's sounds play in whatever session was set last (the reader's
  // plays in Silent Mode), since only the native player and the iPhone voice set it before each sound.
  const muteInSilent = useSoundPrefs().muteInSilentMode;
  const muteSeen = useRef(false);
  useEffect(() => {
    if (muteInSilent || muteSeen.current) setAudioModeAsync(idleMode()).catch(() => undefined);
    muteSeen.current = true;
  }, [muteInSilent]);
  // Only the latest request plays: one that was waiting on the voice to stop must not speak over, or after, a newer one.
  const speakSeq = useRef(0);
  // Whether this card's own sound has begun. Until it has, what is playing is the previous card's, left to finish
  // under this one (`speak`'s `wait`), and showing the answer ends it (`stopCarried`).
  const ownSound = useRef(false);
  useEffect(() => { ownSound.current = false; }, [current?.id]);
  // A template card's autoplay waiting for that sound to finish (`playPageSide`); showing the answer or another side drops it.
  const pageSeq = useRef(0);
  const stopCarried = useCallback(() => { pageSeq.current++; if (!ownSound.current) sounding.stop(); }, []);
  /** Plays a recording on the session's player, for the request numbered `mine`. */
  const playClip = useCallback(async (uri: string, mine: number, onFinished?: () => void) => {
    // Bluetooth headphones that have been quiet lose the start of the next sound, all of a word (useOutputWake).
    await wake();
    if (mine !== speakSeq.current) return;
    // Keep the session active between clips: reactivating it for each one sometimes stalled the next.
    // A recording iOS took and never played (random, not tied to a file) is started again on a fresh
    // player and a fresh audio session, up to twice. It counts as started when the player reports
    // playing, so a clip that already ended isn't repeated.
    const start = (retries: number) => {
      if (!player.current) {
        player.current = createAudioPlayer(null, { keepAudioSessionActive: true });
        untrackPlayer.current = trackPlayer(player.current);
      }
      const p = player.current;
      let started = false;
      const sub = p.addListener('playbackStatusUpdate', (st) => { if (st.playing) started = true; });
      // Not heard from when the clip is paused first: what was to follow it isn't wanted then.
      if (onFinished) {
        const end = p.addListener('playbackStatusUpdate', (st) => {
          if (!st.didJustFinish) return;
          end.remove();
          if (mine === speakSeq.current) onFinished();
        });
      }
      p.replace({ uri });
      playTracked(p);
      setTimeout(() => {
        sub.remove();
        if (started || retries <= 0 || mine !== speakSeq.current || player.current !== p) return;
        untrackPlayer.current?.(); untrackPlayer.current = null;
        try { p.remove(); } catch { /* released */ }
        player.current = null;
        setAudioModeAsync(idleMode()).catch(() => undefined).then(() => { if (mine === speakSeq.current) start(retries - 1); });
      }, RECORDING_START_WAIT_MS);
    };
    start(2);
  }, [wake]);
  // A listening card's sentence is said as a drill's phrase is (`sayPhrase`, below).
  const phrase = useRef<(text: string, speech: string | undefined) => Promise<void>>(async () => undefined);
  const speak = useCallback(
    async (what: Playback | undefined, opts?: { wait?: boolean }) => {
      const mine = ++speakSeq.current;
      if (!what || !rendered || quiet.active) return;
      // A card's own autoplay lets the sound before it finish (the previous answer's word), rather than
      // cutting it off or talking over it. A play button's tap still replaces what is playing at once.
      if (opts?.wait) {
        await whenQuiet(sounding, AUTOPLAY_WAIT_MS);
        if (mine !== speakSeq.current) return;
      }
      ownSound.current = true;
      self.stopTake();
      const text = what.sentence ? what.text : undefined;
      const sentence = text ? () => phrase.current(text, rendered.speechLang) : undefined;
      // A sentence that follows its word: the word plays as any word does, and the sentence once it's through.
      const word = sentence ? what.first : what;
      if (!word) {
        await sentence?.();
        return;
      }
      await stopSpeechIfRunning();
      // A notification, call or alarm can end the app's audio session, and nothing starts it again: set the mode
      // each time so the voice and the player are never left on a dead one.
      await setAudioModeAsync(idleMode()).catch(() => undefined);
      if (mine !== speakSeq.current) return;
      phoneSpeech.cancelPending();
      player.current?.pause();
      const uri = word.file ? mediaFileUri(word.file) : undefined;
      if (uri) {
        await playClip(uri, mine, sentence && (() => { void sentence(); }));
        return;
      }
      if (!word.text) {
        await sentence?.();
        return;
      }
      if (!sentence) {
        phoneSpeech.sayWord(word.text, rendered.speechLang, rendered.normalSpeed);
        return;
      }
      if ((await phoneSpeech.sayWordToEnd(word.text, rendered.speechLang, rendered.normalSpeed)) && mine === speakSeq.current) await sentence();
    },
    [rendered, phoneSpeech, self.stopTake, playClip, quiet.active],
  );
  // A skill drill's spoken answer (SkillDrill.tsx) or an example sentence: the language's Azure voice (drillClips.ts),
  // else the phone's voice for `speech`, never over a recording. The card before may have left its clip playing on `player`, which
  // `phoneSpeech.sayWord` alone doesn't touch, so the two sounded at once. `wait`: a sound nobody asked for (picking
  // an answer) lets what is playing finish first, as a card's autoplay does; a play button's tap replaces it at once.
  const sayPhrase = useCallback(async (text: string, speech: string | undefined, opts?: { wait?: boolean }) => {
    if (quiet.active) return;
    const mine = ++speakSeq.current;
    if (opts?.wait) {
      await whenQuiet(sounding, AUTOPLAY_WAIT_MS);
      if (mine !== speakSeq.current) return;
    }
    // The card's own sound: showing the answer must not end it as the previous card's (`stopCarried`).
    ownSound.current = true;
    self.stopTake();
    player.current?.pause();
    // A word tapped in the sentence plays on a player of its own (useWordAudio): this stops it, and one tapped while
    // this waits for its recording takes the turn, so the two never sound at once.
    const turn = takeSoundTurn();
    await stopSpeechIfRunning();
    if (mine !== speakSeq.current || !hasSoundTurn(turn)) return;
    sounding.stop();
    await setAudioModeAsync(idleMode()).catch(() => undefined);
    if (mine !== speakSeq.current) return;
    phoneSpeech.cancelPending();
    const uri = speech ? await drillClipSoon(repo, api, text, speech) : undefined;
    if (mine !== speakSeq.current || !hasSoundTurn(turn)) return;
    if (uri) await playClip(uri, mine);
    else phoneSpeech.sayWord(text, speech, true);
  }, [repo, api, phoneSpeech, self.stopTake, playClip, quiet.active]);
  phrase.current = sayPhrase;
  /** Records what a drill will say before it says it, so Show answer doesn't wait. */
  const preparePhrase = useCallback((text: string, speech: string) => { void drillClip(repo, api, text, speech); }, [repo, api]);
  // Turning Quiet mode on stops what's playing.
  useEffect(() => {
    if (!quiet.active) return;
    speakSeq.current++;
    phoneSpeech.cancelPending();
    player.current?.pause();
    sounding.stop(); // a Hearing sounds card's word, which has a player of its own (SkillHearing.tsx)
    void stopSpeechIfRunning();
  }, [quiet.active]); // eslint-disable-line react-hooks/exhaustive-deps

  // The Example sentence's speaker button: the note's language in its Azure voice, recorded the first time, else the
  // phone's (`sayPhrase`). Never the note's recording, which is of the word and not the sentence. The "From" box's line
  // plays its own clip instead, where the note keeps one (SourceAudio) and it's on the phone.
  const speechLang = rendered?.speechLang;
  const sourceAudio = rendered?.sourceAudioFile;
  const speakSentence = useCallback((text: string, fromSource?: boolean) => {
    if (quiet.active) return;
    if (fromSource && sourceAudio && mediaFileUri(sourceAudio)) {
      void speak({ file: sourceAudio });
      return;
    }
    if (speechLang) void sayPhrase(text, speechLang);
  }, [speechLang, sourceAudio, speak, sayPhrase, quiet.active]);

  // Anki's {{tts:}} tags, read with the phone's voices: on their own when a side without a
  // recording is shown and the preset autoplays (a recording plays instead, in the page), and
  // from each play button.
  const readAloud = useCallback((tags: TtsTag[]) => {
    if (!quiet.active) phoneSpeech.readTags(tags);
  }, [phoneSpeech, quiet.active]);
  /** A template card's side came up: see `pageSideSpeech`. */
  const playPageSide = useCallback((side: { revealed: boolean; hasSound: boolean; mediaSound: boolean; tts: TtsTag[] }, autoplay: boolean) => {
    const mine = ++pageSeq.current;
    const does = pageSideSpeech({ ...side, tts: side.tts.length, autoplay });
    if (does === 'stop') void stopSpeechIfRunning();
    if (does === 'read') void whenQuiet(sounding, AUTOPLAY_WAIT_MS).then(() => { if (mine === pageSeq.current) readAloud(side.tts); });
  }, [readAloud]);
  return { player, recordingUri, self, speak, stopCarried, sayPhrase, preparePhrase, speechLang, speakSentence, readAloud, playPageSide };
}
