import { cuesAspect, isOmnilanguage, speechLangFor } from './cards';
import { inheritedSetting } from './deckTree';
import type { Card, DeckSettings, Note } from './types';
import { ASPECT_LANGUAGES, aspectOfTags, otherAspect, type Aspect } from './aspectTags';
import { htmlToText } from './html';
import { compareTypedAnswer } from './typedCompare';

/**
 * The aspect check on a Russian or Polish verb's front: "Imperfective or perfective?", answered
 * with a tap before Show answer, or skipped. It is a check, never a rating: Review only outlines
 * Hard after a wrong pick, and the learner still presses the rating (nothing feeds FSRS but the
 * answer button, as for a skill card's drill).
 */

export type { Aspect };

/** The rating outlined after a wrong pick: Hard (2). */
export const ASPECT_MISS_RATING = 2;

/**
 * The aspect to ask about, when this card is the front of a Russian or Polish verb note tagged with
 * exactly one aspect (the tags the deck and Add to deck write). Undefined for anything else: other
 * languages, nouns, a verb tagged both, and the reverse and audio cards, whose front doesn't show the verb.
 */
export function aspectToCheck(note: Note, card: Pick<Card, 'kind'>): Aspect | undefined {
  if (card.kind !== 'forward' || !hasAspectLanguage(note)) return undefined;
  return aspectOfTags(note.tags);
}

/** Whether a note is in a language whose verbs have an aspect to ask about (`ASPECT_LANGUAGES`). */
export function hasAspectLanguage(note: Note): boolean {
  return isOmnilanguage(note) && ASPECT_LANGUAGES.includes(speechLangFor(note)?.split('-')[0] ?? '');
}

/**
 * Whether the aspect check can ever apply in a deck: some note in it or its subdecks is in Russian or
 * Polish. Deck options hides the setting otherwise, so a Toki Pona deck isn't offered it.
 */
export function deckHasAspectLanguage(deck: string, notes: Iterable<Note>): boolean {
  for (const n of notes) {
    if ((n.deck === deck || n.deck.startsWith(`${deck}::`)) && hasAspectLanguage(n)) return true;
  }
  return false;
}

/** Whether a deck asks it (its own setting, else its nearest ancestor's, else on). */
export function aspectCheckOn(deck: string, all: Map<string, DeckSettings>): boolean {
  return inheritedSetting(deck, all, 'aspectCheck') ?? true;
}

/** What a pick comes to: whether it was right, and the line shown for it. */
export function aspectVerdict(aspect: Aspect, pick: Aspect): { right: boolean; text: string } {
  const right = pick === aspect;
  const name = aspect[0].toUpperCase() + aspect.slice(1);
  return { right, text: right ? `${name}: correct` : `It's ${aspect}` };
}

/**
 * The line shown when a reverse card's typed or spoken answer is the verb's aspect partner: the
 * right verb in the other aspect. Undefined otherwise, and on a card whose front named no aspect.
 * `answers` are what the card accepts (`typeItAnswers`): an answer that matches one is never this,
 * which keeps a pair told apart only by its stress mark from being called the partner. It changes
 * no rating: the miss is still outlined as any wrong word is.
 */
export function partnerAspectLine(note: Note, card: Pick<Card, 'kind'>, answers: readonly string[], typed: string): { aspect: Aspect; text: string } | undefined {
  const asked = card.kind === 'reverse' ? cuesAspect(note) : undefined;
  const partner = htmlToText(note.fields.AspectPartner ?? '').trim();
  if (!asked || !partner || !typed.trim()) return undefined;
  const lang = speechLangFor(note);
  if (compareTypedAnswer(answers, typed, lang).sameLetters || !compareTypedAnswer([partner], typed, lang).sameLetters) return undefined;
  const aspect = otherAspect(asked);
  return { aspect, text: `That's the ${aspect}. This card asks for the ${asked}.` };
}
