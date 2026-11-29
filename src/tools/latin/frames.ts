import type { FramePattern } from '../frames';

/*
 * Frames for the languages written in Latin letters whose verb comes bare after a helper (a modal or a short phrase
 * with de, a, que): the slot takes the verb as its headword, which is its infinitive, so no conjugating is needed.
 * Only the grammar words that work that way are here. A frame that needs the verb conjugated for the speaker
 * ("Don't ___", "I'm ___ right now") or declined for a gender or a case (Polish "You should ___") is not written.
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
  'should': { text: 'Deberías _' },
};

export const FRENCH_FRAMES: Readonly<Record<string, FramePattern>> = {
  'going-to': { text: 'Je vais _' },
  'planning': { text: 'Je compte _' },
  'can': { text: 'Je peux _' },
  'need-to': { text: 'Je dois _' },
  'might': { text: 'Je risque de _' },
  'just': { text: 'Je viens de _' },
  'want-to': { text: 'Je voudrais _' },
  'should': { text: 'Tu devrais _' },
};

// The verb ends the clause, as in Ich kann morgen kommen.
export const GERMAN_FRAMES: Readonly<Record<string, FramePattern>> = {
  'going-to': { text: 'Ich werde _' },
  'can': { text: 'Ich kann _' },
  'need-to': { text: 'Ich muss _' },
  'might': { text: 'Ich könnte _' },
  'want-to': { text: 'Ich möchte _' },
  'should': { text: 'Du solltest _' },
};

// "You should" is left out: Polish says it with a form that changes for the listener's gender.
export const POLISH_FRAMES: Readonly<Record<string, FramePattern>> = {
  'planning': { text: 'Zamierzam _' },
  'can': { text: 'Mogę _' },
  'need-to': { text: 'Muszę _' },
  'want-to': { text: 'Chcę _' },
};

// After a modal the infinitive has no å, as in Jeg kan komme.
export const NORWEGIAN_FRAMES: Readonly<Record<string, FramePattern>> = {
  'going-to': { text: 'Jeg skal _' },
  'can': { text: 'Jeg kan _' },
  'need-to': { text: 'Jeg må _' },
  'want-to': { text: 'Jeg vil _' },
  'should': { text: 'Du bør _' },
};
