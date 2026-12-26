import type { Language } from '../reader/api';

/**
 * A reflexive verb's infinitive for whoever a sentence is about. An Entry is written for anyone (levantarse, se lever,
 * sich waschen, skynde seg), and after a helper verb its pronoun still follows the person: "Quiero levantarme.", "Tu
 * devrais te lever.", "Ich muss mich waschen." A conjugated form needs none of this, since the note's Forms line has its
 * pronoun (me levanto). Polish się and Russian -ся never change, so those languages aren't here. Pure, so it's tested.
 */
type Doer = 'I' | 'you' | 'we';

const PRONOUNS: Partial<Record<Language, { found: RegExp; said: Record<Doer, string> }>> = {
  es: { found: /(?<=^\S*[aeií]r)se(?= |$)/, said: { I: 'me', you: 'te', we: 'nos' } },
  fr: { found: /^s(?=e |['’])/, said: { I: 'm', you: 't', we: 'n' } },
  de: { found: /^sich(?= )/, said: { I: 'mich', you: 'dich', we: 'uns' } },
  nb: { found: /(?<= )seg(?= |$)/, said: { I: 'meg', you: 'deg', we: 'oss' } },
};

/** German reflexives whose sich is dative, since they have an object of their own (Ich will mir das merken, mir die Hände waschen, mir Sorgen machen). */
const GERMAN_DATIVE = /^sich (?:(?:\S+ )*(?:merken|leisten|überlegen|einbilden|vorstellen|ansehen|anhören|wünschen)|(?:die|den|das|eine?|einen) .+|Sorgen machen)$/;

/** Who does the verb in a sentence, by its English: "I want to {}." is I, "You should {}." and "Could you {}?" are you, "Shall we {}?" is we. */
export function doerOf(english: string): Doer | undefined {
  if (/^(?:Let's|Shall we|If you have time, we)\b/.test(english)) return 'we';
  if (/^(?:I|I'm|I'll|I'd|I've|How do I|Do I|Can I|Since I|My)\b/.test(english)) return 'I';
  if (/^(?:You|Can you|Could you|Do you|Are you|Have you|Would you|Try|(?:What|When|Where|Why) (?:are|do) you|Excuse me, do you|Hi, do you)\b/.test(english)) return 'you';
  return undefined;
}

/** The infinitive as the sentence says it, or as it is where it isn't reflexive or nobody in particular does it. */
export function reflexiveFor(language: Language, infinitive: string, english: string): string {
  const rule = PRONOUNS[language];
  const who = rule && doerOf(english);
  if (!rule || !who || !rule.found.test(infinitive)) return infinitive;
  if (language === 'de' && who !== 'we' && GERMAN_DATIVE.test(infinitive)) return infinitive.replace(rule.found, who === 'I' ? 'mir' : 'dir');
  // "Nous" is a word of its own before a vowel too: s'habiller is nous habiller.
  if (language === 'fr' && who === 'we') return infinitive.replace(/^(?:se |s['’])/, 'nous ');
  return infinitive.replace(rule.found, rule.said[who]);
}
