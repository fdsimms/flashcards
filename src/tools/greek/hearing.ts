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
    { sound: 'stress', words: [{ word: 'άλλα', roman: 'álla', meaning: 'others' }, { word: 'αλλά', roman: 'allá', meaning: 'but' }] },
    { sound: 'stress', words: [{ word: 'πίνω', roman: 'píno', meaning: 'I drink' }, { word: 'πεινώ', roman: 'pinó', meaning: "I'm hungry" }] },
    { sound: 'stress', words: [{ word: 'παίρνω', roman: 'pérno', meaning: 'I take' }, { word: 'περνώ', roman: 'pernó', meaning: 'I pass' }] },
    { sound: 'θ-δ', words: [{ word: 'θέμα', roman: 'théma', meaning: 'topic' }, { word: 'δέμα', roman: 'déma', meaning: 'parcel' }] },
    { sound: 'θ-δ', words: [{ word: 'θήκη', roman: 'thíki', meaning: 'case' }, { word: 'δίκη', roman: 'díki', meaning: 'trial' }] },
    { sound: 'θ-δ', words: [{ word: 'θεσμός', roman: 'thesmós', meaning: 'institution' }, { word: 'δεσμός', roman: 'desmós', meaning: 'bond' }] },
    { sound: 'θ-δ', words: [{ word: 'θόλος', roman: 'thólos', meaning: 'dome' }, { word: 'δόλος', roman: 'dólos', meaning: 'deceit' }] },
    { sound: 'θ-δ', words: [{ word: 'λάθη', roman: 'láthi', meaning: 'mistakes' }, { word: 'λάδι', roman: 'ládi', meaning: 'oil' }] },
    { sound: 'θ-δ', words: [{ word: 'ήθη', roman: 'íthi', meaning: 'customs, morals' }, { word: 'ήδη', roman: 'ídi', meaning: 'already' }] },
  ],
};
