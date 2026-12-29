import { studyDayKey } from '../core/day';
import { isSettled } from '../core/progress';
import { isBuried, isDue, studiable } from '../core/queue';
import { atOnce } from '../core/slices';
import { GRAMMAR_STEP_PREFIX, SKILL_TAG, setAsideOf } from '../core/skillTag';
import type { Card, Note } from '../core/types';
import type { Language } from '../reader/api';
import { noteRank } from './drillOrder';
import { adjectiveMissing } from './adjectiveDrills';
import type { FrameFiller } from './frames';
import { pointMissing } from './grammarCards';
import { neededPoints, wordsToCome } from './lessonFirst';
import { lessonKind, type LessonDays, type LessonKind } from './lessonKeys';
import { hasSentenceWords } from './oddSentence';
import { drillOfTags, fillerOf, fillersIn, languageOfDeck, skillLanguageDeck, isFormStep, verbsIn, type ArticleStep, type GrammarStep, type SkillCardState } from './skills';
import { TENSE_KEEP_VERBS, tenseVerbCount, tenseVerbOf, type TenseVerb } from './tenseCards';
import { irregularQuestions, runningTenses, verbCardOf, verbCardTenses, verbStep, type WordCardKind } from './verbCards';
import { cardLesson, lessonTenses, type VerbDrill } from './verbLessons';
import { deckTeaching, groupKey, stepTenses, studiedVerbs, type Teaching } from './verbTeaching';

/** The groups practiced (`groupKey`), and the study day a new one of each kind was last practiced or put off. */
export interface TableState {
  done: readonly string[];
  days: LessonDays;
}

/**
 * Grammar cards started before what they're built on was known well (`neededPoints`): θα is made from the simple past's
 * stem. One not started is suspended for that (`holdable`); one already started stays out of reviews here, with its
 * progress, until the earlier point has settled. A card that has settled itself is never held.
 */
export function heldForGrammar(cards: readonly Card[], notes: ReadonlyMap<string, Note>): Set<string> {
  const points = cards.flatMap((card) => {
    const note = notes.get(card.noteId);
    const drill = note && !card.retired ? drillOfTags(note.tags) : undefined;
    return note && drill?.step.group === 'grammar' ? [{ card, note, drill }] : [];
  });
  const early = points.filter((p) => p.card.sched.state !== 0 && !isSettled(p.card));
  if (!early.length) return new Set();
  const toCome = wordsToCome(notes.values(), cards, (n, deck) => fillerOf(n, languageOfDeck(deck)?.language));
  const states = points.map(({ card, note, drill }): SkillCardState => ({
    id: card.id, stepId: drill.step.id, language: drill.language, suspended: !!card.suspended, settled: isSettled(card), setAside: setAsideOf(note.tags),
    // Read only of a suspended card: one the deck has no words for can't start, so nothing waits for it.
    missing: card.suspended && drill.step.id.startsWith(GRAMMAR_STEP_PREFIX)
      && pointMissing(drill.language, (drill.step as GrammarStep).point, toCome(skillLanguageDeck(note.deck)), false) ? ['words'] : undefined,
  }));
  const state = new Map(states.map((s) => [s.id, s]));
  return new Set(early.filter((p) => neededPoints(state.get(p.card.id)!, states).length).map((p) => p.card.id));
}

/** What the lessons on forms do to today's cards. */
export interface LessonHolds {
  held: Set<string>;
  /** The groups cards teach today (`groupKey`), each until it's practiced or put off: at most one of each kind. */
  picks: ReadonlySet<string>;
}

/** Every card held for a lesson's sake: a grammar card started too early, and the cards waiting on a lesson past today's one. */
export const heldForLessons = (cards: readonly Card[], notes: ReadonlyMap<string, Note>, state: TableState | undefined, now: Date, dayStartsAtHour: number): LessonHolds =>
  atOnce(heldForLessonsSteps(cards, notes, state, now, dayStartsAtHour));

/** `heldForLessons` a card at a time (`inSlices`): the first card of a rung makes every phrase of it from the deck's nouns. */
export function* heldForLessonsSteps(cards: readonly Card[], notes: ReadonlyMap<string, Note>, state: TableState | undefined, now: Date, dayStartsAtHour: number): Generator<void, LessonHolds> {
  const early = heldForGrammar(cards, notes);
  yield;
  if (!state) return { held: early, picks: new Set() };
  const { held, picks } = yield* heldForTablesSteps(cards, notes, state, now, dayStartsAtHour, early);
  return { held: new Set([...early, ...held]), picks };
}

/**
 * The cards that can ask nothing until a group has been practiced (`cardLesson`), which stay out of today's reviews but for the
 * one that teaches it: one new group of verbs a day, and one of nouns or adjectives, whatever the language (the owner's choice, 26
 * December 2026, over one lesson a day of any kind). A card that has something to ask already is never held, and
 * teaches the next group when none is waiting. The order: a started card with nothing to ask, a started one with a
 * group to come, a new one. With today's lesson of a kind used (practiced or put off), none of it is picked. The deck list and Review both hold these.
 */
export const heldForTables = (cards: readonly Card[], notes: ReadonlyMap<string, Note>, state: TableState, now: Date, dayStartsAtHour: number): LessonHolds =>
  atOnce(heldForTablesSteps(cards, notes, state, now, dayStartsAtHour, new Set()));

function* heldForTablesSteps(cards: readonly Card[], notes: ReadonlyMap<string, Note>, state: TableState, now: Date, dayStartsAtHour: number, early: ReadonlySet<string>): Generator<void, LessonHolds> {
  const teachings = new Map<string, Teaching>();
  const teachingFor = (deck: string, language: Language): Teaching => {
    let found = teachings.get(deck);
    if (!found) teachings.set(deck, found = deckTeaching(language, deck, studiedVerbs(notes.values(), cards, deck), state.done));
    return found;
  };
  const verbs = verbsIn(notes.values(), cards);
  const fillers = fillersIn(notes.values(), cards);
  const running = new Map<string, ReadonlySet<string>>();
  const runningIn = (deck: string, kind: WordCardKind): ReadonlySet<string> => {
    const key = `${kind}|${deck}`;
    let found = running.get(key);
    if (!found) running.set(key, found = runningTenses(notes.values(), cards, deck, kind));
    return found;
  };
  const waiting: { card: Card; note: Note; key: string; kind: LessonKind; blocked: boolean }[] = [];
  for (const card of cards) {
    const note = notes.get(card.noteId);
    if (!note?.tags.includes(SKILL_TAG) || early.has(card.id) || !studiable([card]).length || isBuried(card, now, dayStartsAtHour)) continue;
    if (card.sched.state !== 0 && !isDue(card, now, dayStartsAtHour)) continue;
    const deck = skillLanguageDeck(note.deck);
    const drill = verbDrillOf(note, () => verbs(deck), () => fillers(deck), notes, (kind) => runningIn(deck, kind));
    yield;
    if (!drill) continue;
    const teaching = teachingFor(deck, drill.language);
    for (const tense of lessonTenses(drill)) yield* teaching.readSteps(tense);
    const lesson = cardLesson(drill, teaching);
    yield;
    if (lesson?.next) waiting.push({ card, note, key: groupKey(drill.language, lesson.next.tense, lesson.next.group), kind: lessonKind(lesson.next.tense), blocked: lesson.blocked });
  }
  const order = (w: (typeof waiting)[number]) => (w.card.sched.state === 0 ? 2 : w.blocked ? 0 : 1);
  const inOrder = waiting.sort((a, b) => order(a) - order(b)
    || (a.card.sched.state === 0 ? noteRank(a.note) - noteRank(b.note) : a.card.sched.due.localeCompare(b.card.sched.due))
    || a.card.id.localeCompare(b.card.id));
  const today = studyDayKey(now, dayStartsAtHour);
  const picks = new Set((['verb', 'noun'] as const).flatMap((kind) => (state.days[kind] === today ? [] : inOrder.find((w) => w.kind === kind)?.key ?? [])));
  return { held: new Set(waiting.filter((w) => w.blocked && !picks.has(w.key)).map((w) => w.card.id)), picks };
}

/** A card's drill as far as its words' forms go, or undefined for one that asks none, or has too few words and shows as a plain card (Review's `drill`). */
function verbDrillOf(note: Note, verbs: () => readonly TenseVerb[], fillers: () => readonly FrameFiller[], notes: ReadonlyMap<string, Note>, running: (kind: WordCardKind) => ReadonlySet<string>): VerbDrill | undefined {
  const verbCard = verbCardOf(note.tags);
  if (verbCard) {
    const word = notes.get(verbCard.wordNoteId);
    const verb = word && tenseVerbOf(word);
    if (!verb) return undefined;
    const tenses = verbCardTenses(verbCard.language, running(verbCard.kind), verbCard.kind);
    return irregularQuestions(verbCard.language, verb, tenses).length ? { step: verbStep(verb.noteId, verb.entry, verbCard.kind), language: verbCard.language, verbs: [verb], tenses } : undefined;
  }
  const drill = drillOfTags(note.tags);
  if (!drill || !stepTenses(drill.step, drill.language).length) return undefined;
  if (drill.step.group === 'articles') {
    return adjectiveMissing(drill.language, (drill.step as ArticleStep).rung, verbs(), fillers(), true) ? undefined : { ...drill, verbs: verbs(), fillers: fillers() };
  }
  if (isFormStep(drill.step)) return tenseVerbCount(drill.step.tense, verbs()) >= TENSE_KEEP_VERBS ? { ...drill, verbs: verbs() } : undefined;
  return hasSentenceWords(drill.step, drill.language, fillers()) ? { ...drill, fillers: fillers() } : undefined;
}
