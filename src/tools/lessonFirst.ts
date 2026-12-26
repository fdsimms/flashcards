import type { Language } from '../reader/api';
import { grammarPoint } from '../core/grammar';
import { isInDeck } from '../core/deckTree';
import { GRAMMAR_STEP_PREFIX, SKILL_TAG } from '../core/skillTag';
import type { Card, Note } from '../core/types';
import type { FrameFiller } from './frames';
import type { SkillCardState } from './skills';

/**
 * Teach before asking: which grammar lesson a typed case or tense drill waits for, which points a grammar point is built
 * on, and whether a lesson short of words will get them. `releasable` (skills.ts) reads all three, so a drill never asks
 * for a form its lesson hasn't explained, a point doesn't start on a form the learner doesn't know yet, and a course's
 * lessons come in the order it teaches them.
 */

/** A card that waits for words the deck doesn't have: it can't start, so nothing may wait for it. */
export const cantStart = (o: SkillCardState): boolean => o.suspended && !!o.missing?.length && !o.coming;

/**
 * The points a grammar card's own is built on (`needs`, grammar_points.json) that the learner doesn't know well yet, by
 * id: θα γράψω is made from the stem of έγραψα, so θα waits for the simple past. Known well is settled (`isSettled`),
 * the line every "Starts once you know" goes by. A point whose card isn't in the deck, is paused, was stopped, or can't
 * start for want of words is left out, or this one would never come. `releasable` and `holdable` ask it of a card not
 * started, `heldForGrammar` (tableHolds.ts) of one started and not yet settled, and Skill cards says it. A settled θα is
 * never taken away by forgetting the simple past later.
 */
export function neededPoints(card: Pick<SkillCardState, 'language' | 'stepId'>, cards: readonly SkillCardState[]): string[] {
  if (!card.stepId.startsWith(GRAMMAR_STEP_PREFIX)) return [];
  return (grammarPoint(card.stepId.slice(GRAMMAR_STEP_PREFIX.length))?.needs ?? []).filter((need) => {
    const own = cards.filter((o) => o.language === card.language && o.stepId === `${GRAMMAR_STEP_PREFIX}${need}` && !o.paused && !o.setAside);
    return own.length > 0 && !own.some((o) => o.settled || cantStart(o));
  });
}

/** A point in the middle of a sentence: "the simple past", "てください", "classifiers". Its name without the examples in parentheses. */
export function pointInLine(point: string): string {
  const found = grammarPoint(point);
  if (!found) return point;
  const name = found.name.replace(/\s*\([^()]*\)$/, '');
  if (!/^[A-Z]/.test(name)) return name;
  return `${found.wordNamed ? '' : 'the '}${name[0].toLowerCase()}${name.slice(1)}`;
}

/** The points that teach a case or tense under another name than its own (`pl.accusative` teaches the Polish accusative). */
export const LESSON_NAMES: Partial<Record<Language, Readonly<Record<string, string>>>> = {
  pl: { nominative: 'pl.plural' },
  ru: { nominative: 'ru.plural' },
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
