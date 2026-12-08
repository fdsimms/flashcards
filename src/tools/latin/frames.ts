import type { FramePattern } from '../frames';

/*
 * Frames for the languages written in Latin letters whose verb comes bare after a helper (a modal or a short phrase
 * with de, a, que): the slot takes the verb as its headword, which is its infinitive, so no conjugating is needed.
 * Only the grammar words that work that way are here. A frame that needs the verb conjugated for the speaker
 * ("Don't ___", "I'm ___ right now") or declined for a gender or a case (Polish "You should ___") is not written.
 * A grammar point's own sentences (`point`, grammarCards.ts) are here too (never a modal's: each of those is a frame of its own), and those may ask for a form of the verb
 * (`form`), read from the note's Forms field as Forms practice reads it ("preterite · yo"): the point's card in Review
 * asks them, and they get no frames card.
 * Everyday speech in the first person. Hand-written from standard textbook patterns and not checked against a live
 * source: a native speaker's look is worth more than the tests here.
 */
/** French verbs whose passé composé takes être (il est allé), so "Il a ___" doesn't fit them. */
const ETRE_VERBS = ['aller', 'venir', 'arriver', 'partir', 'entrer', 'sortir', 'monter', 'descendre', 'naître', 'mourir', 'rester', 'tomber', 'retourner', 'rentrer', 'revenir', 'devenir', 'passer'];

/** German verbs whose perfect takes sein (ich bin gegangen), so "Ich habe ___" doesn't fit them. */
const SEIN_VERBS = ['gehen', 'kommen', 'fahren', 'fliegen', 'laufen', 'rennen', 'reisen', 'bleiben', 'sein', 'werden', 'fallen', 'sterben', 'wachsen', 'passieren', 'geschehen', 'landen', 'aufstehen', 'einschlafen', 'aufwachen', 'ankommen', 'umziehen', 'verschwinden', 'steigen', 'springen', 'schwimmen', 'folgen', 'begegnen', 'gelingen', 'verblassen'];

export const SPANISH_FRAMES: Readonly<Record<string, FramePattern>> = {
  'going-to': { text: 'Voy a _', withObject: { text: 'Voy a _lo' } },
  'planning': { text: 'Pienso _', withObject: { text: 'Pienso _lo' } },
  'can': { text: 'Puedo _', withObject: { text: 'Puedo _lo' } },
  'need-to': { text: 'Tengo que _', withObject: { text: 'Tengo que _lo' } },
  'just': { text: 'Acabo de _', withObject: { text: 'Acabo de _lo' } },
  'want-to': { text: 'Quiero _', withObject: { text: 'Quiero _lo' } },
  'should': { text: 'Deberías _', withObject: { text: 'Deberías _lo' } },
  // Ya comí is "I already ate" and "I've already eaten" alike.
  'have-done': { text: 'Ya _', form: 'preterite · yo', point: 'es.preterite' },
  'didnt-yesterday': { text: 'Ayer no _', form: 'preterite · yo', point: 'es.preterite' },
  'used-to': { text: 'Antes _', form: 'imperfect · yo', point: 'es.imperfect' },
  'will-do': { text: '_', form: 'future · yo', point: 'es.future' },
  'wont': { text: 'No _', form: 'future · yo', point: 'es.future', later: true },
  'would': { text: '_', form: 'conditional · yo', point: 'es.conditional' },
  'want-you-to': { text: 'Quiero que _', form: 'present subjunctive · tú', point: 'es.present_subjunctive' },
  'i-have': { text: 'He _', form: 'perfect · participle', point: 'es.present_perfect' },
  'i-had': { text: 'Había _', form: 'perfect · participle', point: 'es.pluperfect' },
  'i-am-doing': { text: 'Estoy _', form: 'progressive · gerund', point: 'es.progressive' },
  'favorite': { text: 'El _ es mi favorito', genders: { m: { text: 'El _ es mi favorito' }, f: { text: 'La _ es mi favorita' } } },
};

export const FRENCH_FRAMES: Readonly<Record<string, FramePattern>> = {
  'going-to': { text: 'Je vais _', point: 'fr.near_future', withObject: { text: 'Je vais le _' } },
  'planning': { text: 'Je compte _', withObject: { text: 'Je compte le _' } },
  'can': { text: 'Je peux _', withObject: { text: 'Je peux le _' } },
  'need-to': { text: 'Je dois _', withObject: { text: 'Je dois le _' } },
  'might': { text: 'Je risque de _', withObject: { text: 'Je risque de le _' } },
  'just': { text: 'Je viens de _', withObject: { text: 'Je viens de le _' } },
  'want-to': { text: 'Je voudrais _', withObject: { text: 'Je voudrais le _' } },
  'should': { text: 'Tu devrais _', withObject: { text: 'Tu devrais le _' } },
  // Said of "il", so no form starts with a vowel after je (j'aimais).
  'he-did': { text: 'Il a _', form: 'perfect · participle', skip: ETRE_VERBS, point: 'fr.passe_compose', withObject: { text: "Il l'a _" } },
  'he-used-to': { text: 'Il _', form: 'imperfect · il', point: 'fr.imperfect', withObject: { text: 'Il le _' } },
  'he-will': { text: 'Il _', form: 'future · il', point: 'fr.future', withObject: { text: 'Il le _' } },
  'he-would-do': { text: 'Il _', form: 'conditional · il', point: 'fr.conditional', withObject: { text: 'Il le _' } },
  'want-him-to': { text: "Je veux qu'il _", form: 'subjunctive · il', point: 'fr.subjunctive', withObject: { text: "Je veux qu'il le _" } },
  'favorite': { text: 'Le _ est mon préféré', genders: { m: { text: 'Le _ est mon préféré' }, f: { text: 'La _ est ma préférée' } } },
};

// The verb ends the clause, as in Ich kann morgen kommen.
export const GERMAN_FRAMES: Readonly<Record<string, FramePattern>> = {
  'going-to': { text: 'Ich werde _', point: 'de.future', withObject: { text: 'Ich werde es _' } },
  'can': { text: 'Ich kann _', withObject: { text: 'Ich kann es _' } },
  'need-to': { text: 'Ich muss _', withObject: { text: 'Ich muss es _' } },
  'might': { text: 'Ich könnte _', withObject: { text: 'Ich könnte es _' } },
  'want-to': { text: 'Ich möchte _', withObject: { text: 'Ich möchte es _' } },
  'should': { text: 'Du solltest _', withObject: { text: 'Du solltest es _' } },
  'would': { text: 'Ich würde _', point: 'de.subjunctive', withObject: { text: 'Ich würde es _' } },
  'i-did': { text: 'Ich _', form: 'past · ich', point: 'de.past' },
  'i-have': { text: 'Ich habe _', form: 'perfect · participle', skip: SEIN_VERBS, point: 'de.perfect', withObject: { text: 'Ich habe es _' } },
  'i-had': { text: 'Ich hatte _', form: 'perfect · participle', skip: SEIN_VERBS, point: 'de.pluperfect', withObject: { text: 'Ich hatte es _' } },
  // The first clause is fixed; what is practiced is the verb going to the end after weil, the modal last of all.
  'because-must': { text: 'Ich bleibe, weil ich _ muss', point: 'de.subordinate', withObject: { text: 'Ich bleibe, weil ich es _ muss' } },
  // Favorit is masculine whatever the word, so only the article changes.
  'favorite': { text: 'Der _ ist mein Favorit', genders: { m: { text: 'Der _ ist mein Favorit' }, f: { text: 'Die _ ist mein Favorit' }, n: { text: 'Das _ ist mein Favorit' } } },
};

// "You should" is left out: Polish says it with a form that changes for the listener's gender.
export const POLISH_FRAMES: Readonly<Record<string, FramePattern>> = {
  'planning': { text: 'Zamierzam _', withObject: { text: 'Zamierzam to _' } },
  'can': { text: 'Mogę _', withObject: { text: 'Mogę to _' } },
  'need-to': { text: 'Muszę _', withObject: { text: 'Muszę to _' } },
  'want-to': { text: 'Chcę _', withObject: { text: 'Chcę to _' } },
  // About a man, so the verb's form doesn't depend on who is speaking: "I" in the past changes with the speaker's gender.
  'he-has': { text: 'On już _', form: 'past · on', point: 'pl.past' },
  // Said of yourself, so the past takes the speaker's gender: zrobiłem or zrobiłam (Speaking about yourself).
  'have-done': { text: 'Już _', form: 'past · ja (m)', point: 'pl.past', speakers: { masculine: { text: 'Już _', form: 'past · ja (m)' }, feminine: { text: 'Już _', form: 'past · ja (f)' } } },
  // Negation and the genitive: a verb that takes the accusative takes the genitive once it has nie (mam kawę, nie mam kawy).
  // An activity in dont-like's slot is a verb, which has no genitive, so only nouns are asked.
  'dont-have': { text: 'Nie mamy _', form: 'genitive · singular', point: 'pl.negation' },
  'i-have-no': { text: 'Nie mam _', form: 'genitive · singular', point: 'pl.negation' },
  'there-is-no': { text: 'Nie ma _', form: 'genitive · singular', point: 'pl.negation' },
  'dont-like': { text: 'Nie lubię _', form: 'genitive · singular', point: 'pl.negation' },
  // The noun left unsaid after ulubiony, as in speech ("Kawa to moja ulubiona").
  'favorite': { text: '_ to mój ulubiony', genders: { m: { text: '_ to mój ulubiony' }, f: { text: '_ to moja ulubiona' }, n: { text: '_ to moje ulubione' } } },
  'where-is': { text: 'Gdzie jest _?' },
  'how-much': { text: 'Ile kosztuje _?' },
  'please-do': { text: 'Proszę _' },
  'afraid-of': { text: 'Boję się _', form: 'genitive · singular' },
  'craving': { text: 'Mam ochotę na _', form: 'accusative · singular' },
  // The course's grammar (src/tools/courses/polish.ts): czy, and each case after a verb or preposition that takes it.
  // The case is the only thing that changes, so a noun without that form in its Forms field isn't asked.
  'is-this': { text: 'Czy to jest _?', point: 'pl.czy' },
  'like': { text: 'Lubię _', form: 'accusative · singular', point: 'pl.accusative' },
  'can-i-have': { text: 'Poproszę _', form: 'accusative · singular', point: 'pl.accusative' },
  'thinking-about': { text: 'Myślę o _', form: 'locative · singular', point: 'pl.locative' },
  'talk-about': { text: 'Rozmawiamy o _', form: 'locative · singular', point: 'pl.locative' },
  'looking-for': { text: 'Szukam _', form: 'genitive · singular', point: 'pl.genitive' },
  'without': { text: 'Bez _, proszę.', form: 'genitive · singular', point: 'pl.genitive' },
  'interested-in': { text: 'Interesuję się _', form: 'instrumental · singular', point: 'pl.instrumental' },
  'miss': { text: 'Tęsknię za _', form: 'instrumental · singular', point: 'pl.instrumental' },
  'helping': { text: 'Pomagam _', form: 'dative · singular', point: 'pl.dative' },
  'trust': { text: 'Ufam _', form: 'dative · singular', point: 'pl.dative' },
  // About a man, like he-has, so the point has a sentence before Speaking about yourself is chosen: on by zrobił.
  'he-would-do': { text: 'On by _', form: 'past · on', point: 'pl.conditional' },
  // A verb's aspect decides which of these it fits (`aspect`, from the note's tag): będę takes an imperfective infinitive,
  // a finished action takes a perfective, and a whole day of doing something an imperfective.
  'he-will': { text: 'On będzie _', english: "He'll be {}.", inflect: 'gerund', aspect: 'imperfective', point: 'pl.future' },
  // A perfective's Forms field lists no present (its present is the future), so its point is said in the past: done, at last.
  'he-did': { text: 'On w końcu _', english: 'He finally {}.', form: 'past · on', aspect: 'perfective', point: 'pl.perfective' },
  'was-doing': { text: 'On cały dzień _', english: 'He was {} all day.', form: 'past · on', aspect: 'imperfective', point: 'pl.imperfective' },
  // Said of yourself, so it takes the speaker's gender: chciałbym or chciałabym (Speaking about yourself).
  'id-like-to': { text: 'Chciałbym _', point: 'pl.conditional', speakers: { masculine: { text: 'Chciałbym _' }, feminine: { text: 'Chciałabym _' } } },
  // The goal-led course's other points (src/tools/courses/polish.ts), each said the way its unit needs it.
  'i-am-doing': { text: 'Teraz _', english: "I'm {} now.", form: 'present · ja', aspect: 'imperfective', point: 'pl.present' },
  // Pani with the verb's third person is how you speak to a woman you don't know; the English says so.
  'where-do-you': { text: 'Gdzie pani _?', english: "Where do you {}, ma'am?", form: 'present · on', point: 'pl.formal' },
  'whose': { text: 'Czyj to _?', point: 'pl.possessive', genders: { m: { text: 'Czyj to _?' }, f: { text: 'Czyja to _?' }, n: { text: 'Czyje to _?' } } },
  'vocative-thanks': { text: 'Dziękuję, _!', form: 'vocative · singular', point: 'pl.vocative' },
  // Dwa takes the plural that 2 to 4 take (dwa jabłka); a feminine noun takes dwie.
  'two-of': { text: 'Poproszę dwa _', form: 'nominative · plural', point: 'pl.numbers', genders: { m: { text: 'Poproszę dwa _' }, f: { text: 'Poproszę dwie _' }, n: { text: 'Poproszę dwa _' } } },
  'this-is': { text: 'To są _', english: 'These are {}.', inflect: 'plural', form: 'nominative · plural', point: 'pl.plural' },
  'go-to': { text: 'Idę do _', english: "I'm going to the {}.", form: 'genitive · singular', point: 'pl.motion' },
  'think-its': { text: 'Myślę, że to _', point: 'pl.that' },
  'take-this': { text: 'Wezmę ten _', form: 'accusative · singular', point: 'pl.demonstratives', genders: { m: { text: 'Wezmę ten _' }, f: { text: 'Wezmę tę _' }, n: { text: 'Wezmę to _' } } },
  // A command not to do something takes the imperfective: nie mów, nie czekaj.
  'dont': { text: 'Nie _!', form: 'imperative · ty', aspect: 'imperfective', point: 'pl.imperative' },
  'one-must': { text: 'Trzeba _', point: 'pl.impersonal', withObject: { text: 'Trzeba to _' } },
  'like-most': { text: 'Najbardziej lubię _', form: 'accusative · singular', point: 'pl.superlative' },
  'that-i-like': { text: '_, który lubię', point: 'pl.relative', genders: { m: { text: '_, który lubię' }, f: { text: '_, którą lubię' }, n: { text: '_, które lubię' } } },
  'because-must': { text: 'Zostaję, bo muszę _', point: 'pl.because', withObject: { text: 'Zostaję, bo muszę to _' } },
  'like-more': { text: 'Bardziej lubię _', form: 'accusative · singular', point: 'pl.comparative' },
  'if-time': { text: 'Jeśli masz czas, możemy _', point: 'pl.if', withObject: { text: 'Jeśli masz czas, możemy to _' } },
  'so-i-can': { text: 'Oszczędzam, żeby _', point: 'pl.purpose', withObject: { text: 'Oszczędzam, żeby to _' } },
  // The course's frames: sentences each unit's goal needs, with the case each verb or preposition takes.
  'thanks-for-the': { text: 'Dziękuję za _', form: 'accusative · singular' },
  'add-too': { text: 'Poproszę też _', form: 'accusative · singular' },
  'do-you-have': { text: 'Czy macie _?', form: 'accusative · singular' },
  // "Last week" said on its own, as English does: zeszły agrees with the word.
  'last': { text: 'Zeszły _', genders: { m: { text: 'Zeszły _' }, f: { text: 'Zeszła _' }, n: { text: 'Zeszłe _' } } },
  'get-to': { text: 'Jak dojść do _?', form: 'genitive · singular' },
  'work-at': { text: 'Pracuję w _', form: 'locative · singular' },
  // Na with the accusative is going out for something: na kawę, na pizzę.
  'shall-we': { text: 'Może pójdziemy na _?', english: 'Shall we go for {}?', slot: ['food'], verb: false, form: 'accusative · singular' },
  'visit': { text: 'Odwiedzę _', form: 'accusative · singular' },
  'go-with': { text: 'Idę z _', form: 'instrumental · singular' },
  // A quality word is written in the masculine, so the sentence is about something masculine: jest za drogi.
  'too': { text: 'Jest za _' },
  'not-anymore': { text: 'Już nie jest _' },
  'very': { text: 'Jest bardzo _', english: "He's very {}." },
  'allergic': { text: 'Mam alergię na _', form: 'accusative · singular' },
  'how-long': { text: 'Ile się jedzie do _?', form: 'genitive · singular' },
  'dont-forget': { text: 'Pamiętaj o _', form: 'locative · singular' },
  'been-to': { text: 'Byłeś kiedyś w _?', form: 'locative · singular' },
  'should': { text: 'Powinieneś _', withObject: { text: 'Powinieneś to _' } },
  'hate': { text: 'Nienawidzę _', form: 'genitive · singular' },
  'worried': { text: 'Martwię się o _', form: 'accusative · singular' },
  // About a man, like he-has, so a course unit has its card before Speaking about yourself is chosen.
  'proud-of': { text: 'On jest dumny z _', english: "He's proud of {}.", form: 'genitive · singular' },
  'wish-you': { text: 'Życzę ci _', form: 'genitive · singular' },
  // The frame's English names Thai; asked in Polish it is the same question about Polish.
  'call-in-thai': { text: 'Jak się mówi po polsku _?', english: 'What do you call the {} in Polish?' },
  'just': { text: 'On właśnie _', english: "He's just {}.", form: 'past · on' },
  'almost': { text: 'On prawie _', english: "He's almost {}.", form: 'past · on' },
};

// After a modal the infinitive has no å, as in Jeg kan komme.
export const NORWEGIAN_FRAMES: Readonly<Record<string, FramePattern>> = {
  'going-to': { text: 'Jeg skal _', point: 'nb.future', withObject: { text: 'Jeg skal _ det' } },
  'can': { text: 'Jeg kan _', withObject: { text: 'Jeg kan _ det' } },
  'need-to': { text: 'Jeg må _', withObject: { text: 'Jeg må _ det' } },
  'want-to': { text: 'Jeg vil _', withObject: { text: 'Jeg vil _ det' } },
  'should': { text: 'Du bør _', withObject: { text: 'Du bør _ det' } },
  'i-did': { text: 'Jeg _', form: 'past · jeg', point: 'nb.past', withObject: { text: 'Jeg _ det' } },
  'i-have': { text: 'Jeg har _', form: 'perfect · participle', point: 'nb.perfect', withObject: { text: 'Jeg har _ det' } },
  'i-had': { text: 'Jeg hadde _', form: 'perfect · participle', point: 'nb.pluperfect', withObject: { text: 'Jeg hadde _ det' } },
  // Favoritten min whatever the word's gender, so no agreeing.
  'favorite': { text: '_ er favoritten min' },
};
