import { languageOfDeck } from '../tools/skills';
import { LANGUAGE_ORDER, LANGUAGES } from '../reader/languages';
import type { Language } from '../reader/api';

/**
 * Which languages "Answer before you see it" leaves out (Settings, Decks and cards, Languages to ask; the owner's
 * choice from a mock, 28 December 2026: a row that opens a list, over switches on the page). A card's language is its
 * deck's, the same reading the list of languages is made from (`languagesWithCards`). The ones turned off are what's
 * kept, so a language added later is asked.
 */

/** The languages turned off in a kept value (`["th"]`), in the app's order; anything else in it is dropped. */
export function parseAnswerFirstOff(value: string | undefined): Language[] {
  let saved: unknown;
  try { saved = JSON.parse(value ?? '[]'); } catch { return []; }
  return Array.isArray(saved) ? LANGUAGE_ORDER.filter((l) => saved.includes(l)) : [];
}

/** Whether a card in `deck` asks for its word before the answer. A deck named after no language goes by the main switch alone. */
export function asksFirst(on: boolean, off: readonly Language[], deck: string): boolean {
  if (!on) return false;
  const language = off.length ? languageOfDeck(deck)?.language : undefined;
  return !language || !off.includes(language);
}

/** The row's value, for the languages there are cards in. Nothing with no such language. */
export function askedSummary(languages: readonly Language[], off: readonly Language[]): string | undefined {
  if (!languages.length) return undefined;
  const left = languages.filter((l) => off.includes(l));
  if (!left.length) return 'All';
  if (left.length === languages.length) return 'None';
  if (left.length === 1) return `All but ${LANGUAGES[left[0]].name}`;
  return `${languages.length - left.length} of ${languages.length}`;
}
