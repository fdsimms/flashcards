// How to ask what something is called or how it's said, in the language itself (docs/read-and-listen/architecture.md,
// Situations, "Asking for a word"): what "How do I ask?" shows and says. Asking is a line the learner says, so this is
// only for whoever has forgotten the question too. Pure, so it's tested.
import type { Language } from './api';
import type { Particle } from './lessons';
import { isSomebody, isThing, THINGS, type ThingId, type WornId } from './picture/things';

/** Thai's polite ending goes on either question. */
const polite = (particle: Particle) => (particle === 'kha' ? 'คะ' : 'ครับ');

/** With the thing there to see: "What's this called in Thai?" */
const CALLED: Record<Language, string> = {
  th: 'อันนี้ภาษาไทยเรียกว่าอะไร',
  es: '¿Cómo se llama esto en español?',
  de: 'Wie heißt das auf Deutsch?',
  fr: 'Comment ça s’appelle en français ?',
  ru: 'Как это называется по-русски?',
  el: 'Πώς το λένε αυτό στα ελληνικά;',
  pl: 'Jak to się nazywa po polsku?',
  nb: 'Hva heter dette på norsk?',
  ja: 'これは日本語で何と言いますか。',
  en: "What's this called in English?",
};

/** With the word in English: "How do you say “chopsticks” in Thai?" It works for any word. English has none, having no other word to give. */
const SAID: Record<Exclude<Language, 'en'>, (word: string) => string> = {
  th: (w) => `“${w}” ภาษาไทยพูดว่าอะไร`,
  es: (w) => `¿Cómo se dice «${w}» en español?`,
  de: (w) => `Wie sagt man „${w}“ auf Deutsch?`,
  fr: (w) => `Comment dit-on « ${w} » en français ?`,
  ru: (w) => `Как сказать «${w}» по-русски?`,
  el: (w) => `Πώς λέμε «${w}» στα ελληνικά;`,
  pl: (w) => `Jak się mówi „${w}” po polsku?`,
  nb: (w) => `Hvordan sier man «${w}» på norsk?`,
  ja: (w) => `「${w}」は日本語で何と言いますか。`,
};

const ended = (question: string, language: Language, particle: Particle) => (language === 'th' ? question + polite(particle) : question);

/** The word "How do I ask for a word?" asks for. */
export const EXAMPLE_WORD = 'chopsticks';

/** Asks how an English word is said, in `language`; null in English itself. */
export const askHowToSay = (language: Language, word: string, particle: Particle): string | null => (language === 'en' ? null : ended(SAID[language](word), language, particle));

/**
 * What to do with a thing picked in a picture, and how to ask it. "What's this called?" is for things: nobody says it of a
 * person standing there, so a person is asked about with the English word.
 */
export function askAbout(language: Language, thing: ThingId | WornId, particle: Particle): { ask: string; question: string } {
  if (!isThing(thing) || !isSomebody(thing)) return { ask: 'Ask what this is called', question: ended(CALLED[language], language, particle) };
  const { english } = THINGS[thing];
  const said = askHowToSay(language, english, particle);
  return said ? { ask: `Ask how to say “${english}”`, question: said } : { ask: 'Ask what to call this person', question: 'What do you call this person in English?' };
}
