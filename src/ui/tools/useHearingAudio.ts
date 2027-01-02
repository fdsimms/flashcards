import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import { Directory, File, Paths } from 'expo-file-system';
import * as Speech from 'expo-speech';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Repo } from '../../db/repo';
import type { Api, Language } from '../../reader/api';
import { mediaFileUri } from '../../media/mediaFiles';
import { CLIP_WAIT_MS } from '../drillClips';
import { LANGUAGES } from '../../reader/languages';
import { allWords, clipName, hearingVoices, HEARING, needsRecording, spokenText, type HearingWord } from '../../tools/hearing';
import { startIdleSession } from '../listeningAudio';
import { useOutputWake } from '../useOutputWake';
import { stopSpeechIfRunning, usePhoneSpeech } from '../usePhoneSpeech';
import { playedThrough, trackPlayer, playTracked } from '../useSoundingButton';

/** Where Hearing sounds keeps its recordings and each language's voice list: the documents folder, so they stay for offline use. */
const folder = () => new Directory(Paths.document, 'hearing');

/** Which voice a word was played in: one of the Azure voices, or the phone's own, and why. */
export type HeardIn =
  | { kind: 'voice' }
  | { kind: 'phone'; why: 'off' | 'unreachable' | 'no-voices' }
  /** Not played: a word only a recording can say (`needsRecording`) had none, and the server couldn't make one. */
  | { kind: 'none' };

/** A word as the phone's voice is given it: in kana for Japanese (a phone voice reads kanji one at a time), and a Russian word without its stress mark. */
const phoneText = (w: HearingWord): string => w.reading ?? w.say ?? w.word;

function voicesFile(language: Language): File {
  return new File(folder(), `voices-${language}.json`);
}

async function readSavedVoices(language: Language): Promise<string[]> {
  try {
    const f = voicesFile(language);
    if (!f.exists) return [];
    const parsed: unknown = JSON.parse(await f.text());
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

function saveVoices(language: Language, voices: string[]): void {
  try {
    folder().create({ idempotent: true, intermediates: true });
    const f = voicesFile(language);
    f.create({ overwrite: true });
    f.write(JSON.stringify(voices));
  } catch {
    // Only a convenience for offline use: the list is asked for again next time.
  }
}

// One request per file at a time: a word recorded ahead may be asked for before it arrives.
const making = new Map<string, Promise<File>>();

/** The word's recording in `voice`, made through Read & Listen's server the first time and kept. */
async function clipFor(api: Api | null, language: Language, word: HearingWord, voice: string): Promise<File | undefined> {
  const file = new File(folder(), clipName(word, voice));
  if (file.exists) return file;
  if (!api) return undefined;
  let made = making.get(file.uri);
  if (!made) {
    made = api.speech(spokenText(word), voice, 1, LANGUAGES[language].speech, word.reading, word.ipa).then((bytes) => {
      folder().create({ idempotent: true, intermediates: true });
      file.create({ overwrite: true });
      file.write(bytes);
      return file;
    }).finally(() => making.delete(file.uri));
    making.set(file.uri, made);
  }
  return made;
}

/**
 * Plays Hearing sounds' words. With Read & Listen on, each word is recorded once in each of the
 * language's Azure voices (`hearingVoices`, up to four) and kept on the phone, and every word is
 * recorded ahead in the background so the tool works offline afterward. A recording already kept
 * plays with Read & Listen off too, since that reaches nothing. A recording that takes longer than
 * `CLIP_WAIT_MS` gives way to the same word kept in another voice. Without one, the phone's voice
 * says the word, and `HeardIn` says so, so the screen can tell the learner it's one voice only.
 *
 * `ahead: false` records a word only when it's played, for a tool that isn't Hearing sounds (the
 * script drill) and so shouldn't spend requests on Hearing's whole word list; a list records only its
 * words (a skill card, which asks one sound). All share Hearing's recordings: a word kept by one is
 * played by the other. With no `language` (Review, on any other card) it asks for nothing and plays nothing.
 */
export function useHearingAudio(repo: Repo, api: Api | null, language: Language | undefined, { ahead = true }: { ahead?: boolean | readonly HearingWord[] } = {}) {
  const phone = usePhoneSpeech(repo);
  const wake = useOutputWake();
  const [voices, setVoices] = useState<{ language: Language; list: string[]; unreachable: boolean } | null>(null);
  const player = useRef<AudioPlayer | null>(null);
  const untrack = useRef<(() => void) | null>(null);
  // Only the latest play sounds: one still recording or waiting on the headphones gives way to a newer one.
  const latest = useRef(0);

  // A word still being recorded is dropped too, or it would play over the screen after this one.
  useEffect(() => () => { latest.current++; untrack.current?.(); untrack.current = null; player.current?.remove(); player.current = null; Speech.stop(); }, []);

  // The language's voices: the kept list at once, so the first word doesn't wait on the server, then the server's when it differs.
  useEffect(() => {
    if (!language) return;
    let live = true;
    (async () => {
      const saved = await readSavedVoices(language);
      if (live && saved.length) setVoices({ language, list: saved, unreachable: false });
      let list: string[] = [];
      let unreachable = false;
      if (api) {
        try {
          list = hearingVoices(await api.azureVoices(language), language);
          if (list.length) saveVoices(language, list);
        } catch {
          unreachable = true;
        }
      }
      if (live && (!saved.length || (list.length && list.join() !== saved.join()))) setVoices({ language, list, unreachable });
    })();
    return () => { live = false; };
  }, [api, language]);
  const known = voices && voices.language === language ? voices : null;
  const list = known?.list ?? null;
  const unreachable = !!known?.unreachable;

  // Every word (or the list given) in every voice, recorded ahead one at a time, so a question plays at once and the
  // tool works offline. Stops at the first failure: the server is out of reach, and asking again
  // for each word would only fail as many times.
  useEffect(() => {
    const def = language && HEARING[language];
    const words = ahead === true ? (def ? allWords(def) : []) : ahead || [];
    if (!language || !api || !list?.length || !words.length) return;
    let live = true;
    (async () => {
      for (const word of words) {
        for (const voice of list) {
          if (!live) return;
          try {
            await clipFor(api, language, word, voice);
          } catch {
            return;
          }
        }
      }
    })();
    return () => { live = false; };
  }, [ahead, api, language, list]);

  /** The voice a turn falls to. */
  const voiceAt = useCallback((turn: number) => (list?.length ? list[((turn % list.length) + list.length) % list.length] : undefined), [list]);

  /** Records a word in the voice of a turn to come, so it plays at once when it's asked for. */
  const prepare = useCallback((word: HearingWord, turn: number) => {
    const voice = voiceAt(turn);
    if (language && voice && !word.file) void clipFor(api, language, word, voice).catch(() => undefined);
  }, [api, language, voiceAt]);

  const play = useCallback(async (word: HearingWord, turn: number): Promise<HeardIn> => {
    if (!language) return { kind: 'none' };
    const mine = ++latest.current;
    await stopSpeechIfRunning();
    player.current?.pause();
    // A word from the deck (Norwegian's tones) plays its card's own recording, and no other voice.
    const own = word.file ? mediaFileUri(word.file) : undefined;
    if (own) {
      await wake();
      if (mine !== latest.current) return { kind: 'voice' };
      await startIdleSession();
      if (mine !== latest.current) return { kind: 'voice' };
      if (!player.current) {
        player.current = createAudioPlayer(null, { keepAudioSessionActive: true });
        untrack.current = trackPlayer(player.current);
      }
      player.current.replace({ uri: own });
      playTracked(player.current);
      return { kind: 'voice' };
    }
    if (word.file) return { kind: 'none' };
    const voice = voiceAt(turn);
    if (list && voice) {
      // Another voice that has already said this word: played when this one is too slow to come, or out of reach.
      const kept = () => list.map((v) => new File(folder(), clipName(word, v))).find((f) => f.exists);
      const asked = clipFor(api, language, word, voice).catch(() => undefined);
      let file = await Promise.race([asked, new Promise<null>((resolve) => { setTimeout(() => resolve(null), CLIP_WAIT_MS); })]);
      // With no voice kept there's nothing to give way to: it goes on waiting.
      if (file === null) file = kept() ?? await asked;
      file ??= kept();
      if (mine !== latest.current) return { kind: 'voice' };
      if (file) {
        // Bluetooth headphones that have been quiet lose the start of the next sound, all of a word.
        await wake();
        if (mine !== latest.current) return { kind: 'voice' };
        await startIdleSession();
        if (mine !== latest.current) return { kind: 'voice' };
        if (!player.current) {
          player.current = createAudioPlayer(null, { keepAudioSessionActive: true });
          untrack.current = trackPlayer(player.current);
        }
        player.current.replace({ uri: file.uri });
        playTracked(player.current);
        return { kind: 'voice' };
      }
    }
    // The phone's voice would say the spelling, which for this word could be either of the pair.
    if (needsRecording(word)) return { kind: 'none' };
    void phone.sayWord(phoneText(word), LANGUAGES[language].speech);
    return { kind: 'phone', why: !api ? 'off' : list?.length || unreachable ? 'unreachable' : 'no-voices' };
  }, [api, language, list, unreachable, phone, wake, voiceAt]);

  /** Plays words one after the other, each once the one before it has been said through: two words to compare. Stops at one that couldn't be played, or was paused. */
  const playInTurn = useCallback(async (words: readonly HearingWord[], turn: number): Promise<HeardIn> => {
    let heard: HeardIn = { kind: 'none' };
    for (const word of words) {
      const started = play(word, turn);
      const mine = latest.current;
      heard = await started;
      const sounding = player.current;
      if (mine !== latest.current || heard.kind !== 'voice' || !sounding) return heard;
      if (word !== words[words.length - 1]) await playedThrough(sounding);
      if (mine !== latest.current) return heard;
    }
    return heard;
  }, [play]);

  /** Drops a word asked for that hasn't started: the screen has moved on from it. One already playing goes on. */
  const drop = useCallback(() => { latest.current++; }, []);

  return { play, playInTurn, prepare, drop, ready: list !== null, voiceCount: list?.length ?? 0 };
}
