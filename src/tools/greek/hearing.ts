import type { HearingLanguage } from '../hearing';

/** Greek's Hearing sounds (hearing.ts): where the stress falls, which the accent shows, and θ and δ. */
export const GREEK_HEARING: HearingLanguage = {
  groups: [
    { id: 'stress', label: 'Stress' },
    { id: 'consonants', label: 'Consonants' },
  ],
  sounds: [
    { id: 'stress', label: 'Stress', group: 'stress', tip: 'Listen for the loudest, longest syllable: the one with the accent.' },
    { id: 'θ-δ', label: 'θ or δ', group: 'consonants', tip: 'θ is "th" in thin, with no voice. δ is "th" in this, with the voice buzzing.' },
  ],
  sets: [
    { sound: 'stress', words: [{ word: 'πότε', roman: 'póte', meaning: 'when' }, { word: 'ποτέ', roman: 'poté', meaning: 'never' }] },
    { sound: 'stress', words: [{ word: 'γέρος', roman: 'géros', meaning: 'old man' }, { word: 'γερός', roman: 'gerós', meaning: 'strong' }] },
    { sound: 'stress', words: [{ word: 'νόμος', roman: 'nómos', meaning: 'law' }, { word: 'νομός', roman: 'nomós', meaning: 'prefecture' }] },
    { sound: 'stress', words: [{ word: 'θόλος', roman: 'thólos', meaning: 'dome' }, { word: 'θολός', roman: 'tholós', meaning: 'blurry' }] },
    { sound: 'θ-δ', words: [{ word: 'θέμα', roman: 'théma', meaning: 'topic' }, { word: 'δέμα', roman: 'déma', meaning: 'parcel' }] },
    { sound: 'θ-δ', words: [{ word: 'θήκη', roman: 'thíki', meaning: 'case' }, { word: 'δίκη', roman: 'díki', meaning: 'trial' }] },
  ],
};
