import type { Language } from '../reader/api';
import { grammarPoint } from '../core/grammar';
import { isInDeck } from '../core/deckTree';
import { GRAMMAR_STEP_PREFIX, SKILL_TAG } from '../core/skillTag';
import type { Card, Note } from '../core/types';
import type { FrameFiller } from './frames';

/**
 * Teach before asking: which grammar lesson a typed case or tense drill waits for, and whether a lesson short of words
 * will get them. `releasable` (skills.ts) reads both, so a drill never asks for a form its lesson hasn't explained, and
 * a course's lessons come in the order it teaches them.
 */

/** The points that teach a case or tense under another name than its own (`pl.accusative` teaches the Polish accusative). */
export const LESSON_NAMES: Partial<Record<Language, Readonly<Record<string, string>>>> = {
  pl: { nominative: 'pl.plural' },
  ja: { polite: 'ja.masu', 'te-form': 'ja.te_kudasai', desire: 'ja.tai' },
  es: { perfect: 'es.present_perfect' },
  fr: { perfect: 'fr.passe_compose' },
  de: { 'subjunctive II': 'de.subjunctive' },
  el: { future: 'el.tha', subjunctive: 'el.na' },
};

/** The grammar card that teaches what a typed drill asks (`drill` is its case or tense), or undefined where no point does. Whether the deck has that card is for the caller to look up. */
export function lessonStepId(language: Language, drill: string): string | undefined {
  const point = LESSON_NAMES[language]?.[drill] ?? `${language}.${drill.replace(/[^a-z]+/g, '_')}`;
  return grammarPoint(point) ? `${GRAMMAR_STEP_PREFIX}${point}` : undefined;
}

/**
 * The words a deck's sentences could use once they're learned: every note with a card that can come up, known or not.
 * What tells a lesson whose words are on their way, which holds the ones after it, from one whose words the deck
 * doesn't have, which must not hold them for good.
 */
export function wordsToCome(notes: Iterable<Note>, cards: Iterable<Pick<Card, 'noteId' | 'suspended' | 'retired'>>, fillerOf: (n: Note, deck: string) => FrameFiller | undefined): (deck: string) => FrameFiller[] {
  const live = new Set<string>();
  for (const c of cards) if (!c.suspended && !c.retired) live.add(c.noteId);
  const words = [...notes].filter((n) => live.has(n.id) && !n.tags.includes(SKILL_TAG));
  const memo = new Map<string, FrameFiller[]>();
  return (deck) => {
    let found = memo.get(deck);
    if (!found) memo.set(deck, found = words.filter((n) => isInDeck(n.deck, deck)).flatMap((n) => fillerOf(n, deck) ?? []));
    return found;
  };
}
