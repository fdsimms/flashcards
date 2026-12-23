import { drillDeck, type DrillRules } from '../core/drillLimit';
import { isSettled } from '../core/progress';
import { drillDueTooFar, setAsideOf } from '../core/skillTag';
import type { Card, Note } from '../core/types';
import { correctedPlace } from './drillOrder';
import { pointMissing } from './grammarCards';
import { wordsToCome } from './lessonFirst';
import { coverable, drillCapped, drillOfTags, fillerOf, fillersIn, languageOfDeck, skillLanguageDeck, type GrammarStep, holdable, knownIn, missingByCard, releasable, retiredGroupCards, uncoverable, verbsIn } from './skills';

/**
 * What a review session does to a collection's skill cards when it opens (`useSkillRelease`, which writes it), worked
 * out from the cards and notes alone. Apart from the hook so it can be tested, and so the learner simulation
 * (sim/) opens its sessions with the same decision as the app.
 */
export interface SkillReleasePlan {
  /** Suspended cards to unsuspend: the next step of a ladder, or one whose words are now known (`releasable`). */
  release: Card[];
  /** Live cards to suspend until their words are known again (`holdable`). */
  hold: Card[];
  /** Cards a later step or a grammar point's card now asks everything of (`coverable`): tagged covered and suspended. */
  cover: Card[];
  /** Cards covered by a point that no longer asks their frame (`uncoverable`): the tag comes off. */
  uncover: Card[];
  /** Drill cards due more than a week out, to bring into the week (`drillDueTooFar`). */
  far: Card[];
  /** Cards of a group their language no longer offers (`retiredGroupCards`): tagged covered. */
  retired: Card[];
}

/** The session's plan, or undefined with nothing to do. `paused` says whether a deck's skill cards are switched off (`skillsPausedIn`): nothing there is released or held. */
export function planSkillRelease(a: {
  cards: readonly Card[];
  notes: Map<string, Note>;
  paused: (deck: string) => boolean;
  /** How many new drills each deck starts a day: as many grammar points can be waiting at once. */
  drills: Pick<DrillRules, 'perDay'>;
  now: Date;
  dayStartsAtHour: number;
}): SkillReleasePlan | undefined {
  const { cards, notes, now, dayStartsAtHour } = a;
  const missing = missingByCard(cards, notes, knownIn(notes.values(), cards), fillersIn(notes.values(), cards), verbsIn(notes.values(), cards));
  const toCome = wordsToCome(notes.values(), cards, (n, deck) => fillerOf(n, languageOfDeck(deck)?.language));
  // A lesson short of words whose deck has enough of them still to learn: it will start, so what comes after it waits.
  const coming = (card: Card, deck: string, { step, language }: NonNullable<ReturnType<typeof drillOfTags>>) =>
    step.group === 'grammar' && missing.has(card.id) && !pointMissing(language, (step as GrammarStep).point, toCome(skillLanguageDeck(deck)), false);
  const skill = cards.flatMap((card) => {
    const note = notes.get(card.noteId);
    const drill = note && drillOfTags(note.tags);
    if (!note || !drill || card.retired) return [];
    return [{ card, state: { id: card.id, stepId: drill.step.id, language: drill.language, suspended: !!card.suspended, settled: isSettled(card), fresh: card.sched.state === 0, paused: a.paused(note.deck), missing: missing.get(card.id), setAside: setAsideOf(note.tags), coming: coming(card, note.deck, drill), atOnce: a.drills.perDay(drillDeck(note.deck)), corrected: correctedPlace(drill.language, drill.step) } }];
  });
  // A frames card covered by a grammar point that no longer asks its frame goes back to being a frame of its own: the tag comes off, and it is released as if it had never been set aside.
  const uncover = new Set(uncoverable(skill.map((s) => s.state)));
  const states = skill.map((s) => (uncover.has(s.state.id) ? { ...s.state, setAside: undefined } : s.state));
  const release = new Set(releasable(states));
  const cover = new Set(coverable(states));
  const hold = new Set(holdable(states).filter((id) => !cover.has(id)));
  for (const id of cover) release.delete(id);
  // A drill card due more than a week out (scheduled before the weekly cap, or answered in Anki) is brought into the week, as Set Due Date does. A grammar point's card and a frame of one sentence have no cap (`drillCapped`).
  const far = skill.filter((sk) => !cover.has(sk.card.id) && !hold.has(sk.card.id) && drillCapped(notes.get(sk.card.noteId)?.tags ?? []) && drillDueTooFar(sk.card, now, dayStartsAtHour)).map((sk) => sk.card);
  // A group its language no longer offers (Thai's classifiers, which every noun's card now asks) is set aside as covered.
  const retired = retiredGroupCards(cards, notes);
  if (!release.size && !hold.size && !cover.size && !far.length && !uncover.size && !retired.length) return undefined;
  const targets = (ids: Set<string>) => skill.filter((s) => ids.has(s.card.id)).map((s) => s.card);
  return { release: targets(release), hold: targets(hold), cover: targets(cover), uncover: targets(uncover), far, retired };
}
