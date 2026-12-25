import type { HearingLanguage } from '../hearing';

/** German's Hearing sounds (hearing.ts): u and ü, o and ö, a long vowel and a short one, and ch and sch. */
export const GERMAN_HEARING: HearingLanguage = {
  groups: [
    { id: 'vowels', label: 'Vowels' },
    { id: 'consonants', label: 'Consonants' },
  ],
  sounds: [
    { id: 'u-ü', label: 'u or ü', group: 'vowels', tip: 'ü is i said with rounded lips, as if to whistle. u is further back, like "oo".' },
    { id: 'o-ö', label: 'o or ö', group: 'vowels', tip: 'ö is e said with rounded lips. o is further back, like "oh".' },
    { id: 'long-short', label: 'Long or short vowel', group: 'vowels', tip: 'A long vowel is held, and often closer (Miete). A short one is clipped and more open, before a double consonant (Mitte).' },
    { id: 'ch-sch', label: 'ch or sch', group: 'consonants', tip: 'ch after i or e is a soft hiss with the tongue high, as in ich. sch is "sh", with rounded lips.' },
  ],
  sets: [
    { sound: 'u-ü', words: [{ word: 'Mutter', roman: 'Mutter', meaning: 'mother' }, { word: 'Mütter', roman: 'Mütter', meaning: 'mothers' }] },
    { sound: 'u-ü', words: [{ word: 'Bruder', roman: 'Bruder', meaning: 'brother' }, { word: 'Brüder', roman: 'Brüder', meaning: 'brothers' }] },
    { sound: 'u-ü', words: [{ word: 'fuhr', roman: 'fuhr', meaning: 'drove' }, { word: 'für', roman: 'für', meaning: 'for' }] },
    { sound: 'u-ü', words: [{ word: 'wurde', roman: 'wurde', meaning: 'became' }, { word: 'würde', roman: 'würde', meaning: 'would' }] },
    { sound: 'u-ü', words: [{ word: 'musste', roman: 'musste', meaning: 'had to' }, { word: 'müsste', roman: 'müsste', meaning: 'would have to' }] },
    { sound: 'u-ü', words: [{ word: 'spulen', roman: 'spulen', meaning: 'to wind (thread)' }, { word: 'spülen', roman: 'spülen', meaning: 'to rinse' }] },
    { sound: 'o-ö', words: [{ word: 'schon', roman: 'schon', meaning: 'already' }, { word: 'schön', roman: 'schön', meaning: 'beautiful' }] },
    { sound: 'o-ö', words: [{ word: 'Ofen', roman: 'Ofen', meaning: 'oven' }, { word: 'Öfen', roman: 'Öfen', meaning: 'ovens' }] },
    { sound: 'o-ö', words: [{ word: 'Vogel', roman: 'Vogel', meaning: 'bird' }, { word: 'Vögel', roman: 'Vögel', meaning: 'birds' }] },
    { sound: 'o-ö', words: [{ word: 'konnte', roman: 'konnte', meaning: 'was able to' }, { word: 'könnte', roman: 'könnte', meaning: 'could, might' }] },
    { sound: 'o-ö', words: [{ word: 'Boden', roman: 'Boden', meaning: 'floor' }, { word: 'Böden', roman: 'Böden', meaning: 'floors' }] },
    { sound: 'o-ö', words: [{ word: 'große', roman: 'große', meaning: 'big' }, { word: 'Größe', roman: 'Größe', meaning: 'size' }] },
    { sound: 'long-short', words: [{ word: 'Staat', roman: 'Staat', meaning: 'state' }, { word: 'Stadt', roman: 'Stadt', meaning: 'city' }] },
    { sound: 'long-short', words: [{ word: 'Miete', roman: 'Miete', meaning: 'rent' }, { word: 'Mitte', roman: 'Mitte', meaning: 'middle' }] },
    { sound: 'long-short', words: [{ word: 'Ofen', roman: 'Ofen', meaning: 'oven' }, { word: 'offen', roman: 'offen', meaning: 'open' }] },
    { sound: 'long-short', words: [{ word: 'Höhle', roman: 'Höhle', meaning: 'cave' }, { word: 'Hölle', roman: 'Hölle', meaning: 'hell' }] },
    { sound: 'long-short', words: [{ word: 'bieten', roman: 'bieten', meaning: 'to offer' }, { word: 'bitten', roman: 'bitten', meaning: 'to ask' }] },
    { sound: 'long-short', words: [{ word: 'fühlen', roman: 'fühlen', meaning: 'to feel' }, { word: 'füllen', roman: 'füllen', meaning: 'to fill' }] },
    { sound: 'long-short', words: [{ word: 'Beet', roman: 'Beet', meaning: 'flower bed' }, { word: 'Bett', roman: 'Bett', meaning: 'bed' }] },
    { sound: 'ch-sch', words: [{ word: 'Kirche', roman: 'Kirche', meaning: 'church' }, { word: 'Kirsche', roman: 'Kirsche', meaning: 'cherry' }] },
    { sound: 'ch-sch', words: [{ word: 'mich', roman: 'mich', meaning: 'me' }, { word: 'misch', roman: 'misch', meaning: 'mix!' }] },
    { sound: 'ch-sch', words: [{ word: 'Löcher', roman: 'Löcher', meaning: 'holes' }, { word: 'Löscher', roman: 'Löscher', meaning: 'extinguisher' }] },
    { sound: 'ch-sch', words: [{ word: 'wich', roman: 'wich', meaning: 'gave way' }, { word: 'wisch', roman: 'wisch', meaning: 'wipe!' }] },
    { sound: 'ch-sch', words: [{ word: 'Gicht', roman: 'Gicht', meaning: 'gout' }, { word: 'Gischt', roman: 'Gischt', meaning: 'sea spray' }] },
    { sound: 'ch-sch', words: [{ word: 'Fichte', roman: 'Fichte', meaning: 'spruce' }, { word: 'fischte', roman: 'fischte', meaning: 'fished' }] },
  ],
};
