import type { FramePattern } from '../frames';

/*
 * French's frames (src/tools/frames.ts). After a helper (a modal or a short phrase) the slot takes the verb as its headword,
 * which is its infinitive, so nothing is conjugated. A grammar point's own sentences (`point`, grammarCards.ts) may ask for a
 * form of the word (`form`), read from the note's Forms field as Forms practice reads it.
 * Everyday speech in the first person. Hand-written, and not checked against a live source: a native speaker's look is worth
 * more than the tests here.
 */

/** French verbs whose passé composé takes être (il est allé), so "Il a ___" doesn't fit them. */
const ETRE_VERBS = ['aller', 'venir', 'arriver', 'partir', 'entrer', 'sortir', 'monter', 'descendre', 'naître', 'mourir', 'rester', 'tomber', 'retourner', 'rentrer', 'revenir', 'devenir', 'passer'];

export const FRENCH_FRAMES: Readonly<Record<string, FramePattern>> = {
  'going-to': { text: 'Je vais _', point: 'fr.near_future', withObject: { text: 'Je vais le _' } },
  'planning': { text: 'Je compte _', lesson: 'After **je compte**, the next verb stays in its infinitive (**Je compte partir**). It is like "I\'m planning to" in English.\n\nOnly **compter** changes with who is speaking: **tu comptes**, **nous comptons**.', withObject: { text: 'Je compte le _' } },
  'can': { text: 'Je peux _', lesson: 'After **je peux**, the next verb stays in its infinitive (**Je peux aider**).\n\n**Pouvoir** changes with who is speaking: **tu peux**, **nous pouvons**.', withObject: { text: 'Je peux le _' } },
  'need-to': { text: 'Je dois _', lesson: 'After **je dois**, the next verb stays in its infinitive (**Je dois partir**).\n\n**Devoir** changes with who is speaking: **tu dois**, **nous devons**.', withObject: { text: 'Je dois le _' } },
  'might': { text: 'Je pourrais _', lesson: '**Je pourrais** means "I could" or "I might". The next verb stays in its infinitive (**Je pourrais partir**).\n\n**Pouvoir** changes with who is speaking: **tu pourrais**, **nous pourrions**.', withObject: { text: 'Je pourrais le _' } },
  'risk': { text: 'Je risque de _', lesson: 'After **je risque de**, the next verb stays in its infinitive. It says something could happen, usually something unwanted (**Je risque d\'être en retard**).\n\n**De** becomes **d\'** before a vowel.', withObject: { text: 'Je risque de le _' } },
  'just': { text: 'Je viens de _', lesson: 'After **je viens de**, the next verb stays in its infinitive (**Je viens d\'arriver**). It says something happened a moment ago.\n\nOnly **venir** changes with who is speaking: **tu viens de**, **nous venons de**.', withObject: { text: 'Je viens de le _' } },
  'want-to': { text: 'Je voudrais _', lesson: '**Je voudrais** means "I would like", more polite than **je veux** ("I want"). The next verb stays in its infinitive (**Je voudrais manger**).', withObject: { text: 'Je voudrais le _' } },
  'should': { text: 'Tu devrais _', lesson: '**Tu devrais** means "you should", softer than **tu dois** ("you must"). The next verb stays in its infinitive (**Tu devrais dormir**).', withObject: { text: 'Tu devrais le _' } },
  // Said of "il", so no form starts with a vowel after je (j'aimais).
  'he-did': { text: 'Il a _', form: 'perfect · participle', skip: ETRE_VERBS, point: 'fr.passe_compose', withObject: { text: "Il l'a _" } },
  'he-used-to': { text: 'Il _', form: 'imperfect · il', point: 'fr.imperfect', withObject: { text: 'Il le _' } },
  'he-will': { text: 'Il _', form: 'future · il', point: 'fr.future', withObject: { text: 'Il le _' } },
  'he-would-do': { text: 'Il _', form: 'conditional · il', point: 'fr.conditional', withObject: { text: 'Il le _' } },
  'want-him-to': { text: "Je veux qu'il _", form: 'subjunctive · il', point: 'fr.subjunctive', withObject: { text: "Je veux qu'il le _" } },
  'favorite': { text: 'Le _ est mon préféré', commonNouns: true, lesson: '**Mon** and **préféré** agree with the word: **Le café est mon préféré**, **La soupe est ma préférée**. The pattern picks **le** or **la** for the word you are practicing.', genders: { m: { text: 'Le _ est mon préféré' }, f: { text: 'La _ est ma préférée' } } },
};
