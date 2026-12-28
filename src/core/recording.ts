import { strToU8 } from 'fflate';
import { isOmnilanguage, speechLangFor, standInOf } from './cards';
import { spokenEntry } from './gender';
import { htmlToText, soundFiles } from './html';
import { cardReading } from './readings';
import { sha1Hex } from '../anki/sha1';
import type { Note } from './types';
import { languageKey, type VoiceSettings } from './voices';

/**
 * Recording a card's audio with an Azure voice (Settings > Voices), through Read & Listen's
 * server, into the note's Audio field as Anki keeps it ([sound:name.mp3]), so Franki, Anki and
 * AnkiMobile all play the recording. Only Omnilanguage notes: theirs is the Audio field Review
 * plays (`RenderedCard.audioFile`).
 */

/** Recordings are made at normal speed; how fast they play is the player's. */
export const RECORDING_RATE = 1;

/**
 * What's read aloud: the Entry as Review reads it with the phone's voice, so a noun's article from its Gender
 * is said with it (die Einstellung, l'amertume) where the language says one, and a Norwegian verb's å.
 */
export function recordingText(note: Note): string {
  const entry = htmlToText(note.fields.Entry ?? '').replace(/\s+/g, ' ').trim();
  const lang = speechLangFor(note)?.slice(0, 2) ?? '';
  return isOmnilanguage(note) ? spokenEntry(lang, htmlToText(note.fields.Gender ?? ''), htmlToText(note.fields.PartOfSpeech ?? ''), entry) : entry;
}

/**
 * What a note is recorded from: its text (`recordingText`), the text's language, and for a Japanese word its
 * reading (KanaReading), which Read & Listen's server says in the word's place where it would read the kanji
 * otherwise (japanese.spoken_reading): 今日 meant as こんにち.
 */
export interface RecordingRequest {
  text: string;
  language?: string;
  reading?: string;
}

export function recordingRequest(note: Note): RecordingRequest {
  // A stand-in language is recorded by its collection voice alone: the phone's Finnish isn't what Azure is asked for.
  const language = standInOf(note) ? undefined : speechLangFor(note);
  const reading = language?.startsWith('ja') ? cardReading(note.fields.KanaReading) : '';
  return { text: recordingText(note), ...(language ? { language } : {}), ...(reading ? { reading } : {}) };
}

/**
 * Languages with no voice of their own, by the Language field's name, to the code their recording voice
 * is kept under in the collection (`frankiAudioVoices`, src/anki/audioVoices.ts). Settings, Voices has no
 * row for one, so its voice is the collection's, set with the MCP's `set_audio_voice`: a nearby
 * language's voice, Finnish for Toki Pona, whose sounds are all Finnish's (the owner's choice, 28
 * November 2026, #932). The MCP knows the same names (`STAND_IN_CODES` in server/mcp/franki_mcp/tools.py).
 */
export const STAND_IN_LANGUAGES: Readonly<Record<string, string>> = { 'toki pona': 'tok' };

/** What a note's recording voice is chosen by: its language's key (`languageKey`), or a stand-in's code. */
export function recordingKey(note: Note): string | undefined {
  const named = STAND_IN_LANGUAGES[htmlToText(note.fields.Language ?? '').normalize('NFC').trim().toLowerCase()];
  if (named) return named;
  const lang = speechLangFor(note);
  return lang ? languageKey(lang) : undefined;
}

/** Whether a note can be recorded and has no recording yet. */
export function needsRecording(note: Note): boolean {
  return isOmnilanguage(note) && !soundFiles(note.fields.Audio).length && !!recordingText(note) && !!recordingKey(note);
}

/** The Azure voice chosen to record a note's language with, if one is. */
export function recordingVoice(note: Note, settings: VoiceSettings): string | undefined {
  const key = recordingKey(note);
  return key ? settings[key]?.azureVoice : undefined;
}

/**
 * Settings, Voices' choices with each stand-in language's recording voice added from the collection
 * (`STAND_IN_LANGUAGES`), since Settings, Voices has no row to choose one in.
 */
export function withStandInVoices(settings: VoiceSettings, collection: ReadonlyMap<string, { voice: string }>): VoiceSettings {
  const out = { ...settings };
  for (const code of Object.values(STAND_IN_LANGUAGES)) {
    const voice = collection.get(code)?.voice;
    if (voice) out[code] = { ...out[code], azureVoice: voice };
  }
  return out;
}

/** Whether a language key is a stand-in's (`STAND_IN_LANGUAGES`), whose voice is set through the MCP rather than Settings, Voices. */
export function isStandIn(key: string): boolean {
  return Object.values(STAND_IN_LANGUAGES).includes(key);
}

/**
 * Whether the note's sentences are fit to hear. A language read in a nearby language's voice (Toki Pona,
 * in Finnish) isn't: the voice passes for a single word but not for a whole sentence to be understood by
 * ear, so its listening cards always play the word (the owner's choice, 28 December 2026).
 */
export function sentenceVoice(note: Note): boolean {
  const key = recordingKey(note);
  return !key || !isStandIn(key);
}

/** Python's str() of a float, which the MCP's file names are made with: 1.0, 0.9. */
function pyFloat(n: number): string {
  return Number.isInteger(n) ? n.toFixed(1) : String(n);
}

/**
 * The file a recording is kept in, named as the MCP's `add_tts_audio` names its own
 * (server/mcp/franki_mcp/speech.py, `audio_filename`): the same text in the same voice and speed
 * gets the same file, whichever made it. A Japanese word's reading goes into the name too, so a
 * recording made from it never reuses one made before readings were sent.
 */
export function recordingName(text: string, voice: string, rate = RECORDING_RATE, reading?: string): string {
  const key = `${voice}\n${pyFloat(rate)}\n${text}${reading ? `\n${reading}` : ''}`;
  return `franki-tts-${sha1Hex(strToU8(key)).slice(0, 16)}.mp3`;
}

/** The note's fields with the recording added to Audio, after any text already there. */
export function withRecording(note: Note, name: string): Record<string, string> {
  const audio = (note.fields.Audio ?? '').trim();
  return { ...note.fields, Audio: audio ? `${audio} [sound:${name}]` : `[sound:${name}]` };
}

export interface RecordingPlan {
  /** Notes that can be recorded now, each with its voice. */
  ready: { note: Note; voice: string }[];
  /** Notes without a recording in a language with no Azure voice chosen, by language key. */
  noVoice: Map<string, number>;
}

/** Of `notes`, which would be recorded and which can't be until their language has a voice. */
export function planRecordings(notes: Note[], settings: VoiceSettings): RecordingPlan {
  const plan: RecordingPlan = { ready: [], noVoice: new Map() };
  for (const note of notes) {
    if (!needsRecording(note)) continue;
    const voice = recordingVoice(note, settings);
    if (voice) plan.ready.push({ note, voice });
    else {
      const key = recordingKey(note)!;
      plan.noVoice.set(key, (plan.noVoice.get(key) ?? 0) + 1);
    }
  }
  return plan;
}
