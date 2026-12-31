import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import * as Speech from 'expo-speech';
import { useCallback, useEffect, useRef } from 'react';
import { sounding } from '../core/sounding';
import { hasSoundTurn, takeSoundTurn } from '../core/soundTurn';
import type { Note } from '../core/types';
import type { Repo } from '../db/repo';
import { mediaFileUri } from '../media/mediaFiles';
import type { GlossLanguage } from '../reader/api';
import { glossInfo } from '../reader/languages';
import { recordingIndex, wordPlayback } from '../reader/wordAudio';
import { useOutputWake } from './useOutputWake';
import { usePhoneSpeech } from './usePhoneSpeech';
import { trackPlayer, playTracked } from './useSoundingButton';

/**
 * Plays a word tapped in Read & Listen: the recording on its deck note when it has one and the
 * file is on the phone, else the phone's voice for the language (Settings, Voices). Neither
 * calls a server. The deck's notes are read once, when the reader opens, and each language's
 * recordings are indexed the first time one of its words is played. With `notesAtFirstWord` they're
 * read at the first word played instead: a card screen (Review) opens on a read of every note of its
 * own, and a second one beside it held that up, for words that are seldom tapped there.
 */
export function useWordAudio(repo: Repo, opts?: { notesAtFirstWord?: boolean }) {
  const lazy = !!opts?.notesAtFirstWord;
  const phone = usePhoneSpeech(repo);
  const notes = useRef<Promise<Note[]> | null>(null);
  const indexes = useRef(new Map<GlossLanguage, Map<string, string>>());
  const player = useRef<AudioPlayer | null>(null);
  const untrack = useRef<(() => void) | null>(null);
  const wake = useOutputWake();
  // The word the phone's voice is reading for this hook (0: none). Leaving stops only that: every
  // tappable sentence has one of these, and one going as the next question comes up cut off the
  // sentence being said, even an idle stop able to take the audio session from a recording.
  const reading = useRef(0);
  const readings = useRef(0);

  useEffect(() => {
    notes.current = null;
    if (!lazy) {
      notes.current = repo.listNotes();
      notes.current.catch(() => undefined);
    }
    return () => { untrack.current?.(); untrack.current = null; player.current?.remove(); player.current = null; if (reading.current) phone.stop(); reading.current = 0; };
  }, [repo, lazy, phone]);

  // `say`: what to speak in place of the word when there's no recording, e.g. a Japanese word's kana,
  // since a phone voice reads kanji one at a time (絶対 as ぜつ たい).
  return useCallback(async (word: string, language: GlossLanguage, say?: string) => {
    // A line still waiting for its recording (useRecordedVoice, Review's example sentence) mustn't start over this word.
    const turn = takeSoundTurn();
    let index = indexes.current.get(language);
    if (!index) {
      // Without the notes the word is still read by the phone's voice.
      if (lazy) notes.current ??= repo.listNotes();
      index = recordingIndex(await (notes.current ?? Promise.resolve([])).catch(() => []), language);
      indexes.current.set(language, index);
    }
    const what = wordPlayback(index, word);
    // Only the latest sound asked for plays: one still waiting on the notes, or on the headphones to wake, gives way to it.
    if (!hasSoundTurn(turn)) return;
    // Stopping speech that isn't running can cut off the recording that starts right after, and the
    // voice's own end isn't visible here, so ask it rather than keep a flag that nothing clears.
    if (await Speech.isSpeakingAsync().catch(() => false)) Speech.stop();
    // The sentence the word is in may be playing on another player.
    sounding.stop();
    player.current?.pause();
    const uri = what.file ? mediaFileUri(what.file) : undefined;
    if (uri) {
      // Bluetooth headphones that have been quiet lose the start of the next sound, all of a word.
      await wake();
      if (!hasSoundTurn(turn)) return;
      if (!player.current) {
        player.current = createAudioPlayer(null, { keepAudioSessionActive: true });
        untrack.current = trackPlayer(player.current);
      }
      player.current.replace({ uri });
      playTracked(player.current);
      return;
    }
    const info = glossInfo(language);
    const mine = reading.current = ++readings.current;
    void phone.sayWordToEnd(say ?? what.text, info.voice ?? info.speech).then(() => { if (reading.current === mine) reading.current = 0; });
  }, [phone, wake, lazy, repo]);
}
