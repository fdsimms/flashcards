import { tonesOf, type NorwegianTones } from '../../core/norwegianTones';
import { htmlToText, soundFiles } from '../../core/html';
import { hasNative } from '../../core/nativeRecording';
import { norwegianSyllables } from '../../core/wordTone';
import type { Note } from '../../core/types';
import type { HearingLanguage, HearingSet } from '../hearing';

/**
 * Pairs that differ only in their word tone, as East Norwegian (Oslo's) says them, each word's tone checked
 * against the tone dictionary (src/core/norwegianTones.ts; tests/tools/hearing.test.ts) and words it gives
 * both tones (været, huset) left out. Most are a noun's "the" form (tone 1) beside its plural (tone 2). They're
 * only asked through the deck's native speaker recordings (`toneSets`): an Azure voice's word tones are
 * often wrong.
 */
export const TONE_PAIRS: readonly HearingSet[] = [
  { sound: 'tone', words: [{ word: 'lenger', roman: 'lenger', meaning: 'longer', tone: '1' }, { word: 'lenge', roman: 'lenge', meaning: 'for a long time', tone: '2' }] },
  { sound: 'tone', words: [{ word: 'kiosken', roman: 'kiosken', meaning: 'the kiosk', tone: '1' }, { word: 'kiosker', roman: 'kiosker', meaning: 'kiosks', tone: '2' }] },
  { sound: 'tone', words: [{ word: 'bønder', roman: 'bønder', meaning: 'farmers', tone: '1' }, { word: 'bønner', roman: 'bønner', meaning: 'beans', tone: '2' }] },
  { sound: 'tone', words: [{ word: 'dagen', roman: 'dagen', meaning: 'the day', tone: '1' }, { word: 'dager', roman: 'dager', meaning: 'days', tone: '2' }] },
  { sound: 'tone', words: [{ word: 'hesten', roman: 'hesten', meaning: 'the horse', tone: '1' }, { word: 'hester', roman: 'hester', meaning: 'horses', tone: '2' }] },
  { sound: 'tone', words: [{ word: 'fisken', roman: 'fisken', meaning: 'the fish', tone: '1' }, { word: 'fiske', roman: 'fiske', meaning: 'to fish', tone: '2' }] },
  { sound: 'tone', words: [{ word: 'hjemmet', roman: 'hjemmet', meaning: 'the home', tone: '1' }, { word: 'hjemme', roman: 'hjemme', meaning: 'at home', tone: '2' }] },
  { sound: 'tone', words: [{ word: 'pennen', roman: 'pennen', meaning: 'the pen', tone: '1' }, { word: 'penger', roman: 'penger', meaning: 'money', tone: '2' }] },
];

/**
 * Norwegian's Hearing sounds (hearing.ts): the vowels and the kj sound. Its Tones come from the deck's own
 * native speaker recordings (`toneSets`), so the group is there even before there are any.
 */
export const NORWEGIAN_HEARING: HearingLanguage = {
  groups: [
    { id: 'tones', label: 'Tones' },
    { id: 'vowels', label: 'Vowels' },
    { id: 'consonants', label: 'Consonants' },
  ],
  tones: [
    { id: 'tone:1', label: 'Tone 1', group: 'tones', tip: 'Tone 1 starts low on the stressed syllable and rises.' },
    { id: 'tone:2', label: 'Tone 2', group: 'tones', tip: 'Tone 2 starts high on the stressed syllable, falls, then rises again.' },
  ],
  sounds: [
    { id: 'y-i', label: 'y or i', group: 'vowels', tip: 'y is i said with rounded lips, as if to whistle. i keeps the lips spread.' },
    { id: 'o-u', label: 'o or u', group: 'vowels', tip: 'o in bok sounds like English "oo". u in buk is further forward, between "oo" and "ee", with the lips pushed out.' },
    { id: 'long-short', label: 'Long or short vowel', group: 'vowels', tip: 'A vowel before one consonant is long. Before a double consonant it is short, and the consonant is held.' },
    { id: 'kj-skj', label: 'kj or skj', group: 'consonants', tip: 'kj is a soft hiss with the tongue high, like German ich. skj is a darker sh.' },
  ],
  sets: [
    { sound: 'y-i', words: [{ word: 'ny', roman: 'ny', meaning: 'new' }, { word: 'ni', roman: 'ni', meaning: 'nine' }] },
    { sound: 'y-i', words: [{ word: 'by', roman: 'by', meaning: 'town' }, { word: 'bi', roman: 'bi', meaning: 'bee' }] },
    { sound: 'y-i', words: [{ word: 'syn', roman: 'syn', meaning: 'sight' }, { word: 'sin', roman: 'sin', meaning: 'his, her (own)' }] },
    { sound: 'y-i', words: [{ word: 'tynn', roman: 'tynn', meaning: 'thin' }, { word: 'tinn', roman: 'tinn', meaning: 'tin' }] },
    { sound: 'y-i', words: [{ word: 'lyst', roman: 'lyst', meaning: 'desire' }, { word: 'list', roman: 'list', meaning: 'cunning' }] },
    { sound: 'y-i', words: [{ word: 'lyn', roman: 'lyn', meaning: 'lightning' }, { word: 'lin', roman: 'lin', meaning: 'linen' }] },
    { sound: 'o-u', words: [{ word: 'mor', roman: 'mor', meaning: 'mother' }, { word: 'mur', roman: 'mur', meaning: 'wall' }] },
    { sound: 'o-u', words: [{ word: 'bok', roman: 'bok', meaning: 'book' }, { word: 'buk', roman: 'buk', meaning: 'belly' }] },
    { sound: 'o-u', words: [{ word: 'hos', roman: 'hos', meaning: 'at the home of' }, { word: 'hus', roman: 'hus', meaning: 'house' }] },
    { sound: 'o-u', words: [{ word: 'ro', roman: 'ro', meaning: 'calm' }, { word: 'ru', roman: 'ru', meaning: 'rough' }] },
    { sound: 'o-u', words: [{ word: 'bo', roman: 'bo', meaning: 'to live' }, { word: 'bu', roman: 'bu', meaning: 'shed' }] },
    { sound: 'o-u', words: [{ word: 'ord', roman: 'ord', meaning: 'word' }, { word: 'ur', roman: 'ur', meaning: 'clock' }] },
    { sound: 'long-short', words: [{ word: 'tak', roman: 'tak', meaning: 'roof' }, { word: 'takk', roman: 'takk', meaning: 'thanks' }] },
    { sound: 'long-short', words: [{ word: 'hat', roman: 'hat', meaning: 'hate' }, { word: 'hatt', roman: 'hatt', meaning: 'hat' }] },
    { sound: 'long-short', words: [{ word: 'vin', roman: 'vin', meaning: 'wine' }, { word: 'vinn', roman: 'vinn', meaning: 'win!' }] },
    { sound: 'long-short', words: [{ word: 'pen', roman: 'pen', meaning: 'pretty, nice' }, { word: 'penn', roman: 'penn', meaning: 'pen' }] },
    { sound: 'long-short', words: [{ word: 'mat', roman: 'mat', meaning: 'food' }, { word: 'matt', roman: 'matt', meaning: 'matte; faint' }] },
    { sound: 'long-short', words: [{ word: 'ful', roman: 'ful', meaning: 'sly' }, { word: 'full', roman: 'full', meaning: 'full' }] },
    { sound: 'kj-skj', words: [{ word: 'kjære', roman: 'kjære', meaning: 'dear' }, { word: 'skjære', roman: 'skjære', meaning: 'to cut' }] },
    { sound: 'kj-skj', words: [{ word: 'kjøre', roman: 'kjøre', meaning: 'to drive' }, { word: 'skjøre', roman: 'skjøre', meaning: 'fragile (plural)' }] },
    { sound: 'kj-skj', words: [{ word: 'kinn', roman: 'kinn', meaning: 'cheek' }, { word: 'skinn', roman: 'skinn', meaning: 'leather' }] },
    { sound: 'kj-skj', words: [{ word: 'kjønn', roman: 'kjønn', meaning: 'gender' }, { word: 'skjønn', roman: 'skjønn', meaning: 'judgment' }] },
    { sound: 'kj-skj', words: [{ word: 'kitt', roman: 'kitt', meaning: 'putty' }, { word: 'skitt', roman: 'skitt', meaning: 'dirt' }] },
    { sound: 'kj-skj', words: [{ word: 'Kjell', roman: 'Kjell', meaning: 'Kjell (a name)' }, { word: 'skjell', roman: 'skjell', meaning: 'shell' }] },
  ],
};

/**
 * The two tone pairs the word tone help sheet plays (src/ui/NorwegianTonesSheet.tsx): the first two of `TONE_PAIRS`,
 * which are the two with a native speaker's recording of both words on Wikimedia Commons, one speaker a pair.
 */
export const TONE_HELP_PAIRS: readonly HearingSet[] = TONE_PAIRS.slice(0, 2);

/**
 * The recording each of the sheet's words is played from, by its file on Wikimedia Commons (src/ui/nativeClips.ts gets
 * it through the server): named here rather than taking the first found, so a pair stays in one speaker's voice and the
 * credits below stay true when someone adds another.
 */
export const TONE_HELP_RECORDINGS: Readonly<Record<string, string>> = {
  lenger: 'File:No-lenger.ogg',
  lenge: 'File:No-lenge.ogg',
  kiosken: 'File:Nb-kiosken.ogg',
  kiosker: 'File:Nb-kiosker.ogg',
};

/** Who recorded them, shown on the sheet. The second pair's license asks for the name, the license and that they were changed. */
export const TONE_HELP_CREDITS: readonly string[] = [
  'lenger and lenge are recorded by Husglede. Public domain, from Wikimedia Commons.',
  'kiosken and kiosker are recorded by Supevan. CC BY-SA 4.0, from Wikimedia Commons, trimmed and evened in volume.',
];

/**
 * The Tones questions, all played from the deck's native speaker recordings: each of `TONE_PAIRS` whose words
 * both have one, then every other word of two syllables or more with one and a single tone in the dictionary
 * (none with both, which the word alone can't settle), asked for its tone alone. `notes` are the language's
 * Omnilanguage notes.
 */
export function toneSets(notes: readonly Note[], tones: NorwegianTones): HearingSet[] {
  const native = new Map<string, { word: string; meaning: string; file: string }>();
  for (const note of notes) {
    const word = htmlToText(note.fields.Entry ?? '').trim();
    const file = soundFiles(note.fields.Audio)[0];
    if (!word || !file || !hasNative(note) || native.has(word.toLowerCase())) continue;
    native.set(word.toLowerCase(), { word, meaning: htmlToText(note.fields.Meaning ?? '').trim(), file });
  }
  const pairs = TONE_PAIRS.filter((set) => set.words.every((w) => native.has(w.word)))
    .map((set) => ({ ...set, words: set.words.map((w) => ({ ...w, file: native.get(w.word)!.file })) }));
  const paired = new Set(pairs.flatMap((set) => set.words.map((w) => w.word)));
  const own: HearingSet[] = [];
  for (const [key, { word, meaning, file }] of native) {
    if (paired.has(key) || (norwegianSyllables(word) ?? 0) < 2) continue;
    const found = tonesOf(tones, word);
    // One word a set: each is only asked for its tone.
    if (found.length === 1) own.push({ sound: 'tone', toneOnly: true, words: [{ word, roman: word, meaning, tone: String(found[0]), file }] });
  }
  return [...pairs, ...own];
}
