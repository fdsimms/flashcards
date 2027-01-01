import { drillDeck, type DrillRules } from '../core/drillLimit';
import { isSettled } from '../core/progress';
import { atOnce } from '../core/slices';
import { drillDueTooFar, setAsideOf } from '../core/skillTag';
import type { Card, Note } from '../core/types';
import { correctedPlace } from './drillOrder';
import { earCardStates, earCoverable, earReleasable } from './earTraining/cards';
import { pointMissing } from './grammarCards';
import { neededPoints, wordsToCome } from './lessonFirst';
import { pictureWaits } from './pictureCard/waits';
import { isTalkStep } from './unitTalk';
import { coverable, drillMaxDays, drillOfTags, fillerOf, fillersIn, headwordsToCome, languageOfDeck, skillLanguageDeck, type GrammarStep, holdable, knownIn, missingByCardSteps, pointWordsWanted, releasable, retiredGroupCards, uncoverable, verbsIn, type SkillCardState } from './skills';

/**
 * What a review session does to a collection's skill cards when it opens (`useSkillRelease`, which writes it), worked
 * out from the cards and notes alone. Apart from the hook so it can be tested, and so the learner simulation
 * (sim/) opens its sessions with the same decision as the app.
 */
export interface SkillReleasePlan {
  /** Suspended cards to unsuspend: the next step of a ladder, or one whose words are now known (`releasable`). */
  release: Card[];
  /** Live cards to suspend until their words are known again, or the grammar an unstarted one waits for is (`holdable`). */
  hold: Card[];
  /** Cards a later step or a grammar point's card now asks everything of (`coverable`): tagged covered and suspended. */
  cover: Card[];
  /** Cards covered by a point that no longer asks their frame (`uncoverable`): the tag comes off. */
  uncover: Card[];
  /** Drill cards due further out than their cap (`drillDueTooFar`), to bring within it, by the cap's days (`drillMaxDays`). */
  far: { days: number; cards: Card[] }[];
  /** Cards of a group their language no longer offers (`retiredGroupCards`): tagged covered. */
  retired: Card[];
}

/** A skill card with what the ladder reads of it (`SkillCardState`): what a session's plan and the Skill cards screen both go by. `perDay` is each deck's New drill cards a day, which only releasing needs. */
export const skillCardStates = (a: SkillCardsInput): SkillCardOf[] => atOnce(skillCardStatesSteps(a));

/** Whether this phone has something for a Listening or Replying card's step to ask. Without it, as in the simulation, every one does. */
type HaveTalks = (stepId: string) => boolean;

interface SkillCardsInput { cards: readonly Card[]; notes: Map<string, Note>; paused: (deck: string) => boolean; perDay?: DrillRules['perDay']; haveTalks?: HaveTalks }
interface SkillCardOf { card: Card; state: SkillCardState }

function* skillCardStatesSteps(a: SkillCardsInput): Generator<void, SkillCardOf[]> {
  const { cards, notes } = a;
  const missing = yield* missingByCardSteps(cards, notes, knownIn(notes.values(), cards), fillersIn(notes.values(), cards), verbsIn(notes.values(), cards));
  for (const [id, words] of pictureWaits(cards, notes)) missing.set(id, words);
  yield;
  const toCome = wordsToCome(notes.values(), cards, (n, deck) => fillerOf(n, languageOfDeck(deck)?.language));
  const headwords = headwordsToCome(notes.values(), cards);
  // A lesson short of words whose deck has enough of them still to learn, its own included: it will start, so what comes after it waits.
  const coming = (card: Card, deck: string, { step, language }: NonNullable<ReturnType<typeof drillOfTags>>) =>
    step.group === 'grammar' && missing.has(card.id) && !pointMissing(language, (step as GrammarStep).point, toCome(skillLanguageDeck(deck)), false)
    && !pointWordsWanted(step.id, language, { settled: [], started: headwords(skillLanguageDeck(deck)) }).length;
  const out: SkillCardOf[] = [];
  for (const card of cards) {
    const note = notes.get(card.noteId);
    const drill = note && drillOfTags(note.tags);
    if (!note || !drill || card.retired) continue;
    yield;
    out.push({ card, state: { id: card.id, stepId: drill.step.id, language: drill.language, suspended: !!card.suspended, settled: isSettled(card), fresh: card.sched.state === 0, paused: a.paused(note.deck), missing: missing.get(card.id), setAside: setAsideOf(note.tags), coming: coming(card, note.deck, drill), atOnce: a.perDay?.(drillDeck(note.deck)), corrected: correctedPlace(drill.language, drill.step), unwritten: isTalkStep(drill.step) && a.haveTalks?.(drill.step.id) === false } });
  }
  return out;
}

/** The points each grammar card not yet settled still waits for, by card id (`neededPoints`): what Skill cards says a locked one waits for, as the next session decides it. */
export function neededByCard(states: readonly { state: SkillCardState }[]): Map<string, string[]> {
  const all = states.map((s) => s.state);
  return new Map(all.flatMap((state): [string, string[]][] => {
    const needs = state.settled ? [] : neededPoints(state, all);
    return needs.length ? [[state.id, needs]] : [];
  }));
}

/** The whole plan at once (tests and the simulation; a review session runs `skillReleaseSteps` in slices). */
export const planSkillRelease = (a: SkillReleaseInput): SkillReleasePlan | undefined => atOnce(skillReleaseSteps(a));

export interface SkillReleaseInput {
  cards: readonly Card[];
  notes: Map<string, Note>;
  paused: (deck: string) => boolean;
  /** How many new drills each deck starts a day: as many grammar points can be waiting at once. */
  drills: Pick<DrillRules, 'perDay'>;
  haveTalks?: HaveTalks;
  now: Date;
  dayStartsAtHour: number;
}

/**
 * The session's plan, or undefined with nothing to do. `paused` says whether a deck's skill cards are switched off
 * (`skillsPausedIn`): nothing there is released or held. It reads the whole collection while the session's first card
 * is up, so it stops between cards and the session runs it in slices (`inSlices`): run at once, it held up Show answer.
 */
export function* skillReleaseSteps(a: SkillReleaseInput): Generator<void, SkillReleasePlan | undefined> {
  const { cards, notes, now, dayStartsAtHour } = a;
  const skill = yield* skillCardStatesSteps({ cards, notes, paused: a.paused, perDay: a.drills.perDay, haveTalks: a.haveTalks });
  // A frames card covered by a grammar point that no longer asks its frame goes back to being a frame of its own: the tag comes off, and it is released as if it had never been set aside.
  const uncover = new Set(uncoverable(skill.map((s) => s.state)));
  const states = skill.map((s) => (uncover.has(s.state.id) ? { ...s.state, setAside: undefined } : s.state));
  yield;
  const release = new Set(releasable(states));
  yield;
  const cover = new Set(coverable(states));
  yield;
  const hold = new Set(holdable(states).filter((id) => !cover.has(id)));
  for (const id of cover) release.delete(id);
  yield;
  // Ear training's cards have no language, so none of the above is about them: their ladder has rules of its own.
  const ear = earCardStates(cards, notes, a.paused);
  const earCover = new Set(earCoverable(ear));
  const earRelease = new Set(earReleasable(ear).filter((id) => !earCover.has(id)));
  const earIds = new Set(ear.map((s) => s.id));
  const earCards = cards.filter((card) => earIds.has(card.id));
  yield;
  // A drill card due further out than its cap (scheduled before it, or answered in Anki) is brought within it, as Set Due Date does. A drill that is one thing to know has none (`drillMaxDays`).
  const byCap = new Map<number, Card[]>();
  for (const card of [...skill.filter((sk) => !cover.has(sk.card.id) && !hold.has(sk.card.id)).map((sk) => sk.card), ...earCards.filter((c) => !earCover.has(c.id))]) {
    const days = drillMaxDays(notes.get(card.noteId)?.tags ?? []);
    if (days !== undefined && drillDueTooFar(card, now, dayStartsAtHour, days)) byCap.set(days, [...(byCap.get(days) ?? []), card]);
  }
  yield;
  const far = [...byCap].map(([days, list]) => ({ days, cards: list }));
  // A group its language no longer offers (Thai's classifiers, which every noun's card now asks) is set aside as covered.
  const retired = retiredGroupCards(cards, notes);
  if (!release.size && !hold.size && !cover.size && !far.length && !uncover.size && !retired.length && !earCover.size && !earRelease.size) return undefined;
  const targets = (ids: Set<string>) => skill.filter((s) => ids.has(s.card.id)).map((s) => s.card);
  const earOf = (ids: Set<string>) => earCards.filter((card) => ids.has(card.id));
  return { release: [...targets(release), ...earOf(earRelease)], hold: targets(hold), cover: [...targets(cover), ...earOf(earCover)], uncover: targets(uncover), far, retired };
}
