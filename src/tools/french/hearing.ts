import type { HearingLanguage } from '../hearing';

/** French's Hearing sounds (hearing.ts): u and ou, the nasal vowels, and s and z between vowels. */
export const FRENCH_HEARING: HearingLanguage = {
  groups: [
    { id: 'vowels', label: 'Vowels' },
    { id: 'nasals', label: 'Nasal vowels' },
    { id: 'consonants', label: 'Consonants' },
  ],
  sounds: [
    { id: 'u-ou', label: 'u or ou', group: 'vowels', tip: 'u is i said with rounded lips, as if to whistle. ou is further back, like "oo".' },
    { id: 'an-on', label: 'an or on', group: 'nasals', tip: 'an is open, the mouth wide as in "ah". on is rounded and closer, the lips pushed forward.' },
    { id: 'in-an', label: 'in or an', group: 'nasals', tip: 'in is spread and bright, near the vowel of "can". an is further back and darker.' },
    { id: 's-z', label: 's or z', group: 'consonants', tip: 'One s between vowels is a buzzing z (poison). ss is a hissing s (poisson).' },
  ],
  sets: [
    { sound: 'u-ou', words: [{ word: 'tu', roman: 'tu', meaning: 'you' }, { word: 'tout', roman: 'tout', meaning: 'all' }] },
    { sound: 'u-ou', words: [{ word: 'rue', roman: 'rue', meaning: 'street' }, { word: 'roue', roman: 'roue', meaning: 'wheel' }] },
    { sound: 'u-ou', words: [{ word: 'vu', roman: 'vu', meaning: 'seen' }, { word: 'vous', roman: 'vous', meaning: 'you' }] },
    { sound: 'u-ou', words: [{ word: 'dessus', roman: 'dessus', meaning: 'on top' }, { word: 'dessous', roman: 'dessous', meaning: 'underneath' }] },
    { sound: 'u-ou', words: [{ word: 'pur', roman: 'pur', meaning: 'pure' }, { word: 'pour', roman: 'pour', meaning: 'for' }] },
    { sound: 'u-ou', words: [{ word: 'jus', roman: 'jus', meaning: 'juice' }, { word: 'joue', roman: 'joue', meaning: 'cheek' }] },
    { sound: 'an-on', words: [{ word: 'lent', roman: 'lent', meaning: 'slow' }, { word: 'long', roman: 'long', meaning: 'long' }] },
    { sound: 'an-on', words: [{ word: 'sans', roman: 'sans', meaning: 'without' }, { word: 'son', roman: 'son', meaning: 'sound' }] },
    { sound: 'an-on', words: [{ word: 'vent', roman: 'vent', meaning: 'wind' }, { word: 'vont', roman: 'vont', meaning: 'they go' }] },
    { sound: 'an-on', words: [{ word: 'blanc', roman: 'blanc', meaning: 'white' }, { word: 'blond', roman: 'blond', meaning: 'blond' }] },
    { sound: 'an-on', words: [{ word: 'temps', roman: 'temps', meaning: 'time' }, { word: 'ton', roman: 'ton', meaning: 'your' }] },
    { sound: 'an-on', words: [{ word: 'banc', roman: 'banc', meaning: 'bench' }, { word: 'bon', roman: 'bon', meaning: 'good' }] },
    { sound: 'in-an', words: [{ word: 'vin', roman: 'vin', meaning: 'wine' }, { word: 'vent', roman: 'vent', meaning: 'wind' }] },
    { sound: 'in-an', words: [{ word: 'sain', roman: 'sain', meaning: 'healthy' }, { word: 'sang', roman: 'sang', meaning: 'blood' }] },
    { sound: 'in-an', words: [{ word: 'lin', roman: 'lin', meaning: 'linen' }, { word: 'lent', roman: 'lent', meaning: 'slow' }] },
    { sound: 'in-an', words: [{ word: 'bain', roman: 'bain', meaning: 'bath' }, { word: 'banc', roman: 'banc', meaning: 'bench' }] },
    { sound: 'in-an', words: [{ word: 'grain', roman: 'grain', meaning: 'grain' }, { word: 'grand', roman: 'grand', meaning: 'big' }] },
    { sound: 'in-an', words: [{ word: 'teint', roman: 'teint', meaning: 'complexion' }, { word: 'temps', roman: 'temps', meaning: 'time' }] },
    { sound: 's-z', words: [{ word: 'poisson', roman: 'poisson', meaning: 'fish' }, { word: 'poison', roman: 'poison', meaning: 'poison' }] },
    { sound: 's-z', words: [{ word: 'dessert', roman: 'dessert', meaning: 'dessert' }, { word: 'désert', roman: 'désert', meaning: 'desert' }] },
    { sound: 's-z', words: [{ word: 'coussin', roman: 'coussin', meaning: 'cushion' }, { word: 'cousin', roman: 'cousin', meaning: 'cousin' }] },
    { sound: 's-z', words: [{ word: 'basse', roman: 'basse', meaning: 'low' }, { word: 'base', roman: 'base', meaning: 'base' }] },
    { sound: 's-z', words: [{ word: 'douce', roman: 'douce', meaning: 'soft, sweet' }, { word: 'douze', roman: 'douze', meaning: 'twelve' }] },
    { sound: 's-z', words: [{ word: 'russe', roman: 'russe', meaning: 'Russian' }, { word: 'ruse', roman: 'ruse', meaning: 'trick' }] },
  ],
};
