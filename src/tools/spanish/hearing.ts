import type { HearingLanguage } from '../hearing';

/** Spanish's Hearing sounds (hearing.ts): the tapped r and the trilled rr, n and ñ, and where the stress falls, which the written accent shows. */
export const SPANISH_HEARING: HearingLanguage = {
  groups: [
    { id: 'consonants', label: 'Consonants' },
    { id: 'stress', label: 'Stress' },
  ],
  sounds: [
    { id: 'r-rr', label: 'r or rr', group: 'consonants', tip: 'r between vowels is one quick tap of the tongue. rr is a trill of several taps.' },
    { id: 'n-ñ', label: 'n or ñ', group: 'consonants', tip: 'ñ adds a y sound to the n, like "ny" in canyon.' },
    { id: 'stress', label: 'Stress', group: 'stress', tip: 'Listen for the loudest, longest syllable. A written accent marks it where the usual rule doesn\'t.' },
  ],
  sets: [
    { sound: 'r-rr', words: [{ word: 'pero', roman: 'pero', meaning: 'but' }, { word: 'perro', roman: 'perro', meaning: 'dog' }] },
    { sound: 'r-rr', words: [{ word: 'caro', roman: 'caro', meaning: 'expensive' }, { word: 'carro', roman: 'carro', meaning: 'car' }] },
    { sound: 'r-rr', words: [{ word: 'coro', roman: 'coro', meaning: 'choir' }, { word: 'corro', roman: 'corro', meaning: 'I run' }] },
    { sound: 'r-rr', words: [{ word: 'para', roman: 'para', meaning: 'for' }, { word: 'parra', roman: 'parra', meaning: 'grapevine' }] },
    { sound: 'n-ñ', words: [{ word: 'pena', roman: 'pena', meaning: 'sorrow' }, { word: 'peña', roman: 'peña', meaning: 'rock' }] },
    { sound: 'n-ñ', words: [{ word: 'cana', roman: 'cana', meaning: 'gray hair' }, { word: 'caña', roman: 'caña', meaning: 'cane' }] },
    { sound: 'n-ñ', words: [{ word: 'mono', roman: 'mono', meaning: 'monkey' }, { word: 'moño', roman: 'moño', meaning: 'bun (of hair)' }] },
    { sound: 'stress', words: [{ word: 'término', roman: 'término', meaning: 'end' }, { word: 'termino', roman: 'termino', meaning: 'I finish' }, { word: 'terminó', roman: 'terminó', meaning: 'he finished' }] },
    { sound: 'stress', words: [{ word: 'público', roman: 'público', meaning: 'public' }, { word: 'publico', roman: 'publico', meaning: 'I publish' }, { word: 'publicó', roman: 'publicó', meaning: 'she published' }] },
    { sound: 'stress', words: [{ word: 'ánimo', roman: 'ánimo', meaning: 'spirit' }, { word: 'animo', roman: 'animo', meaning: 'I cheer on' }, { word: 'animó', roman: 'animó', meaning: 'he cheered on' }] },
    { sound: 'stress', words: [{ word: 'papa', roman: 'papa', meaning: 'potato' }, { word: 'papá', roman: 'papá', meaning: 'dad' }] },
  ],
};
