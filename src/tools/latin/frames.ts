import type { FramePattern } from '../frames';

/*
 * Frames for the languages written in Latin letters whose verb comes bare after a helper (a modal or a short phrase
 * with de, a, que): the slot takes the verb as its headword, which is its infinitive, so no conjugating is needed.
 * Only the grammar words that work that way are here. A frame that needs the verb conjugated for the speaker
 * ("Don't ___", "I'm ___ right now") or declined for a gender or a case (Polish "You should ___") is not written.
 * A grammar point's own sentences (`point`, grammarCards.ts) are here too, and those may ask for a form of the verb
 * (`form`), read from the note's Forms field as Forms practice reads it ("preterite · yo"): the point's card in Review
 * asks them, and they get no frames card.
 * Everyday speech in the first person. Hand-written from standard textbook patterns and not checked against a live
 * source: a native speaker's look is worth more than the tests here.
 */
export const SPANISH_FRAMES: Readonly<Record<string, FramePattern>> = {
  'going-to': { text: 'Voy a _' },
  'planning': { text: 'Pienso _' },
  'can': { text: 'Puedo _' },
  'need-to': { text: 'Tengo que _' },
  'just': { text: 'Acabo de _' },
  'want-to': { text: 'Quiero _' },
  'should': { text: 'Deberías _', point: 'es.conditional' },
  // Ya comí is "I already ate" and "I've already eaten" alike.
  'have-done': { text: 'Ya _', form: 'preterite · yo', point: 'es.preterite' },
  'didnt-yesterday': { text: 'Ayer no _', form: 'preterite · yo', point: 'es.preterite' },
  'used-to': { text: 'Antes _', form: 'imperfect · yo', point: 'es.imperfect' },
  'will-do': { text: '_', form: 'future · yo', point: 'es.future' },
  'wont': { text: 'No _', form: 'future · yo', point: 'es.future', later: true },
  'would': { text: '_', form: 'conditional · yo', point: 'es.conditional' },
  'want-you-to': { text: 'Quiero que _', form: 'present subjunctive · tú', point: 'es.present_subjunctive' },
};

export const FRENCH_FRAMES: Readonly<Record<string, FramePattern>> = {
  'going-to': { text: 'Je vais _', point: 'fr.near_future' },
  'planning': { text: 'Je compte _' },
  'can': { text: 'Je peux _' },
  'need-to': { text: 'Je dois _' },
  'might': { text: 'Je risque de _' },
  'just': { text: 'Je viens de _' },
  'want-to': { text: 'Je voudrais _', point: 'fr.conditional' },
  'should': { text: 'Tu devrais _', point: 'fr.conditional' },
};

// The verb ends the clause, as in Ich kann morgen kommen.
export const GERMAN_FRAMES: Readonly<Record<string, FramePattern>> = {
  'going-to': { text: 'Ich werde _', point: 'de.future' },
  'can': { text: 'Ich kann _', point: 'de.modals' },
  'need-to': { text: 'Ich muss _', point: 'de.modals' },
  'might': { text: 'Ich könnte _', point: 'de.subjunctive' },
  'want-to': { text: 'Ich möchte _', point: 'de.modals' },
  'should': { text: 'Du solltest _', point: 'de.modals' },
  'would': { text: 'Ich würde _', point: 'de.subjunctive' },
};

// "You should" is left out: Polish says it with a form that changes for the listener's gender.
export const POLISH_FRAMES: Readonly<Record<string, FramePattern>> = {
  'planning': { text: 'Zamierzam _' },
  'can': { text: 'Mogę _', point: 'pl.modals' },
  'need-to': { text: 'Muszę _', point: 'pl.modals' },
  'want-to': { text: 'Chcę _', point: 'pl.modals' },
  // About a man, so the verb's form doesn't depend on who is speaking: "I" in the past changes with the speaker's gender.
  'he-has': { text: 'On już _', form: 'past · on', point: 'pl.past' },
};

// After a modal the infinitive has no å, as in Jeg kan komme.
export const NORWEGIAN_FRAMES: Readonly<Record<string, FramePattern>> = {
  'going-to': { text: 'Jeg skal _', point: 'nb.future' },
  'can': { text: 'Jeg kan _' },
  'need-to': { text: 'Jeg må _' },
  'want-to': { text: 'Jeg vil _' },
  'should': { text: 'Du bør _' },
};
