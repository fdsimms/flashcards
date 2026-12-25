import type { FramePattern } from '../frames';

/*
 * German's frames (src/tools/frames.ts). After a helper (a modal or a short phrase) the slot takes the verb as its headword,
 * which is its infinitive, so nothing is conjugated. A grammar point's own sentences (`point`, grammarCards.ts) may ask for a
 * form of the word (`form`), read from the note's Forms field as Forms practice reads it.
 * Everyday speech in the first person. Hand-written, and not checked against a live source: a native speaker's look is worth
 * more than the tests here.
 */

/** German verbs whose perfect takes sein (ich bin gegangen), so "Ich habe ___" doesn't fit them. */
const SEIN_VERBS = ['gehen', 'kommen', 'fahren', 'fliegen', 'laufen', 'rennen', 'reisen', 'bleiben', 'sein', 'werden', 'fallen', 'sterben', 'wachsen', 'passieren', 'geschehen', 'landen', 'aufstehen', 'einschlafen', 'aufwachen', 'ankommen', 'umziehen', 'verschwinden', 'steigen', 'springen', 'schwimmen', 'folgen', 'begegnen', 'gelingen', 'verblassen'];

// The verb ends the clause, as in Ich kann morgen kommen.
export const GERMAN_FRAMES: Readonly<Record<string, FramePattern>> = {
  'going-to': { text: 'Ich werde _', point: 'de.future', withObject: { text: 'Ich werde es _' } },
  'can': { text: 'Ich kann _', lesson: 'In a German sentence the second verb goes last, in its infinitive (**Ich kann dir helfen**). In this pattern that verb is the last word.\n\n**Können** changes with who is speaking: **du kannst**, **wir können**.', withObject: { text: 'Ich kann es _' } },
  'need-to': { text: 'Ich muss _', lesson: 'The second verb goes last, in its infinitive (**Ich muss gehen**).\n\n**Müssen** changes with who is speaking: **du musst**, **wir müssen**.', withObject: { text: 'Ich muss es _' } },
  'might': { text: 'Ich könnte _', lesson: '**Ich könnte** means "I could" or "I might". The second verb goes last, in its infinitive (**Ich könnte kommen**).', withObject: { text: 'Ich könnte es _' } },
  'want-to': { text: 'Ich möchte _', lesson: '**Ich möchte** means "I would like", more polite than **ich will** ("I want"). The second verb goes last, in its infinitive (**Ich möchte essen**).', withObject: { text: 'Ich möchte es _' } },
  'should': { text: 'Du solltest _', lesson: '**Du solltest** means "you should". The second verb goes last, in its infinitive (**Du solltest schlafen**). To someone you address as **Sie**, say **Sie sollten**.', withObject: { text: 'Du solltest es _' } },
  'would': { text: 'Ich würde _', point: 'de.subjunctive', withObject: { text: 'Ich würde es _' } },
  'i-did': { text: 'Ich _', form: 'past · ich', point: 'de.past' },
  'i-have': { text: 'Ich habe _', form: 'perfect · participle', skip: SEIN_VERBS, point: 'de.perfect', withObject: { text: 'Ich habe es _' } },
  'i-had': { text: 'Ich hatte _', form: 'perfect · participle', skip: SEIN_VERBS, point: 'de.pluperfect', withObject: { text: 'Ich hatte es _' } },
  // The first clause is fixed; what is practiced is the verb going to the end after weil, the modal last of all.
  'because-must': { text: 'Ich bleibe, weil ich _ muss', point: 'de.subordinate', withObject: { text: 'Ich bleibe, weil ich es _ muss' } },
  'think-must': { text: 'Ich glaube, dass ich _ muss', point: 'de.subordinate', withObject: { text: 'Ich glaube, dass ich es _ muss' } },
  'even-though': { text: 'Ich komme, obwohl ich _ muss', point: 'de.subordinate', withObject: { text: 'Ich komme, obwohl ich es _ muss' } },
  // Favorit is masculine whatever the word, so only the article changes.
  'favorite': { text: 'Der _ ist mein Favorit', commonNouns: true, lesson: '**Der**, **Die** and **Das** match the word\'s gender: **Der Kaffee ist mein Favorit**, **Die Suppe ist mein Favorit**, **Das Brot ist mein Favorit**. **Mein Favorit** stays the same.', genders: { m: { text: 'Der _ ist mein Favorit' }, f: { text: 'Die _ ist mein Favorit' }, n: { text: 'Das _ ist mein Favorit' } } },
};
