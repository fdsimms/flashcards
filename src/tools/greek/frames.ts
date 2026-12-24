import type { FramePattern } from '../frames';

/*
 * Greek's frames (src/tools/frames.ts). So far only a grammar point's own sentences (`point`, grammarCards.ts): each
 * takes a form of the verb from its note's Forms field, as UniMorph writes it, with its particle (θα γράψω, να γράψω),
 * so the pattern adds nothing but what the point needs. A verb has no romanized form, so these sentences show without
 * a romanized line (`frameView`); `roman` is still written, as every Greek pattern's is.
 * Hand-written; a Greek speaker's check is worth more than the tests here.
 */
export const GREEK_FRAMES: Readonly<Record<string, FramePattern>> = {
  // The aorist: one finished action.
  'i-did': { text: '_', roman: '_', form: 'past · εγώ', point: 'el.past' },
  // The imperfect: going on, or a habit. Every verb has one, from its present stem.
  'was-doing': { text: '_', roman: '_', form: 'imperfect · εγώ', point: 'el.imperfect' },
  'used-to': { text: '_', roman: '_', form: 'imperfect · εγώ', point: 'el.imperfect' },
  'he-used-to': { text: '_', roman: '_', form: 'imperfect · αυτός', point: 'el.imperfect' },
  // One action, then something ongoing, so the card asks for the choice: its present after the same θα.
  'will-do': { text: '_', roman: '_', form: 'future · εγώ', point: 'el.tha' },
  'will-be-all-day': { text: 'Θα _ όλη μέρα', roman: 'Tha _ óli méra', form: 'present · εγώ', point: 'el.tha' },
  // The perfect and pluperfect come whole from the note, with their έχω and είχα.
  'i-have': { text: '_', roman: '_', form: 'perfect · εγώ', point: 'el.perfect' },
  'i-had': { text: '_', roman: '_', form: 'pluperfect · εγώ', point: 'el.pluperfect' },
  // θέλω να: the subjunctive after wanting, the first use of να a learner meets. Then the present, for a habit.
  'want-to': { text: 'Θέλω _', roman: 'Thélo _', form: 'subjunctive · εγώ', point: 'el.na' },
  'want-to-every-day': { text: 'Θέλω να _ κάθε μέρα', roman: 'Thélo na _ káthe méra', form: 'present · εγώ', point: 'el.na' },
  'favorite': { text: 'Ο _ είναι ο αγαπημένος μου', lesson: 'The articles and **αγαπημένος** match the word\'s gender: **Ο καφές είναι ο αγαπημένος μου**, **Η σοκολάτα είναι η αγαπημένη μου**, **Το ψωμί είναι το αγαπημένο μου**.', roman: 'O _ íne o agapiménos mu', genders: {
    m: { text: 'Ο _ είναι ο αγαπημένος μου', roman: 'O _ íne o agapiménos mu' },
    f: { text: 'Η _ είναι η αγαπημένη μου', roman: 'I _ íne i agapiméni mu' },
    n: { text: 'Το _ είναι το αγαπημένο μου', roman: 'To _ íne to agapiméno mu' },
  } },
};
