import { tonesOf, type NorwegianTones } from '../../core/norwegianTones';
import { htmlToText, soundFiles } from '../../core/html';
import { norwegianSyllables } from '../../core/wordTone';
import type { Note } from '../../core/types';
import type { HearingLanguage, HearingSet } from '../hearing';

/**
 * Norwegian's Hearing sounds (hearing.ts). Tones: pairs that differ only in their word tone, as East
 * Norwegian (Oslo's, and the Azure voices') says them, each word's tone checked against the tone
 * dictionary (src/core/norwegianTones.ts; tests/tools/hearing.test.ts) and words it gives both tones
 * (været, huset) left out. Most are a noun's "the" form (tone 1) beside its plural (tone 2). Then the
 * vowels and the kj sound. Your words (`yourToneSets`) adds the deck's own words, asked for their tone.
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
    { sound: 'tone', words: [{ word: 'bønder', roman: 'bønder', meaning: 'farmers', tone: '1' }, { word: 'bønner', roman: 'bønner', meaning: 'beans', tone: '2' }] },
    { sound: 'tone', words: [{ word: 'dagen', roman: 'dagen', meaning: 'the day', tone: '1' }, { word: 'dager', roman: 'dager', meaning: 'days', tone: '2' }] },
    { sound: 'tone', words: [{ word: 'hesten', roman: 'hesten', meaning: 'the horse', tone: '1' }, { word: 'hester', roman: 'hester', meaning: 'horses', tone: '2' }] },
    { sound: 'tone', words: [{ word: 'fisken', roman: 'fisken', meaning: 'the fish', tone: '1' }, { word: 'fiske', roman: 'fiske', meaning: 'to fish', tone: '2' }] },
    { sound: 'tone', words: [{ word: 'hjemmet', roman: 'hjemmet', meaning: 'the home', tone: '1' }, { word: 'hjemme', roman: 'hjemme', meaning: 'at home', tone: '2' }] },
    { sound: 'tone', words: [{ word: 'pennen', roman: 'pennen', meaning: 'the pen', tone: '1' }, { word: 'penger', roman: 'penger', meaning: 'money', tone: '2' }] },
    { sound: 'y-i', words: [{ word: 'ny', roman: 'ny', meaning: 'new' }, { word: 'ni', roman: 'ni', meaning: 'nine' }] },
    { sound: 'y-i', words: [{ word: 'by', roman: 'by', meaning: 'town' }, { word: 'bi', roman: 'bi', meaning: 'bee' }] },
    { sound: 'o-u', words: [{ word: 'mor', roman: 'mor', meaning: 'mother' }, { word: 'mur', roman: 'mur', meaning: 'wall' }] },
    { sound: 'o-u', words: [{ word: 'bok', roman: 'bok', meaning: 'book' }, { word: 'buk', roman: 'buk', meaning: 'belly' }] },
    { sound: 'long-short', words: [{ word: 'tak', roman: 'tak', meaning: 'roof' }, { word: 'takk', roman: 'takk', meaning: 'thanks' }] },
    { sound: 'long-short', words: [{ word: 'hat', roman: 'hat', meaning: 'hate' }, { word: 'hatt', roman: 'hatt', meaning: 'hat' }] },
    { sound: 'long-short', words: [{ word: 'vin', roman: 'vin', meaning: 'wine' }, { word: 'vinn', roman: 'vinn', meaning: 'win!' }] },
    { sound: 'kj-skj', words: [{ word: 'kjære', roman: 'kjære', meaning: 'dear' }, { word: 'skjære', roman: 'skjære', meaning: 'to cut' }] },
    { sound: 'kj-skj', words: [{ word: 'kjøre', roman: 'kjøre', meaning: 'to drive' }, { word: 'skjøre', roman: 'skjøre', meaning: 'fragile (plural)' }] },
  ],
};

/** The two tone pairs the word tone help sheet plays (src/ui/NorwegianTonesSheet.tsx): the first two tone sets above, already checked against the dictionary. */
export const TONE_HELP_PAIRS: readonly HearingSet[] = NORWEGIAN_HEARING.sets.filter((s) => s.sound === 'tone').slice(0, 2);

/** The Your words group's id. */
export const YOUR_WORDS = 'yours';

/**
 * Your words: the deck's Norwegian words of two syllables or more with a recording of their own and
 * one tone in the dictionary (none with both, which the word alone can't settle), each asked for its
 * tone and played from its card's recording. `notes` are the language's Omnilanguage notes.
 */
export function yourToneSets(notes: readonly Note[], tones: NorwegianTones): HearingSet[] {
  const seen = new Set<string>();
  const words = [];
  for (const note of notes) {
    const word = htmlToText(note.fields.Entry ?? '').trim();
    const file = soundFiles(note.fields.Audio)[0];
    if (!word || !file || seen.has(word.toLowerCase()) || (norwegianSyllables(word) ?? 0) < 2) continue;
    const found = tonesOf(tones, word);
    if (found.length !== 1) continue;
    seen.add(word.toLowerCase());
    words.push({ word, roman: word, meaning: htmlToText(note.fields.Meaning ?? '').trim(), tone: String(found[0]), file });
  }
  // One word a set: each is only asked for its tone.
  return words.map((w) => ({ sound: 'tone', group: YOUR_WORDS, toneOnly: true, words: [w] }));
}
