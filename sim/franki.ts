import { missingWordDrafts } from '../src/anki/skillCards';
import { heldByAnswer, heldNow, type HoldInput } from '../src/core/answerHolds';
import { cardKindsFor, makeCards } from '../src/core/cards';
import { DEFAULT_COLLECTION_SETTINGS } from '../src/core/config';
import { neverRaisedToday, studyPace, tune, type GoalResult } from '../src/core/dailyGoal';
import { addCalendarDays, nextStudyDayStart, studyDayStart } from '../src/core/day';
import { deckRows, queueInput, treeQueue, type DeckRow } from '../src/core/deckTree';
import { FROM_ZERO_NEW_PER_DAY } from '../src/core/fromZero';
import { balancerFor, buildLoadSnapshot, loadDayIndex, recordAnswer, type LoadSnapshot } from '../src/core/loadBalance';
import { lookalikeIndex, SEEN_LOOKBACK_DAYS, seenEvents, type SeenEvent } from '../src/core/lookalikes';
import { ankiToday, fnvHash } from '../src/core/order';
import { boostFor } from '../src/core/priority';
import { isSettled } from '../src/core/progress';
import { answerCounts, siblingsToBury, type StudiedToday } from '../src/core/queue';
import { cardAnswerParams } from '../src/core/cardParams';
import { newSchedState, review, type RatingValue } from '../src/core/scheduler';
import { bumpStudied } from '../src/core/session';
import { afterAnswer, comesBackToday, presentSession, sessionOf } from '../src/core/sessionQueue';
import { isSkillNote, SKILL_COVERED_TAG } from '../src/core/skillTag';
import { goodSkipsSteps } from '../src/core/stepSkip';
import type { Answer } from '../src/core/stats';
import type { Card, DeckParams, DeckSettings, Note, ReviewLogEntry } from '../src/core/types';
import type { Language } from '../src/reader/api';
import { lowDecks, wordsToTick } from '../src/reader/newWords';
import { COURSES, courseProgress, courseSuggestions, courseWordsIn, type CourseProgress } from '../src/tools/courses';
import { drillRules } from '../src/tools/drillOrder';
import { planSkillRelease } from '../src/tools/skillRelease';
import { drillOfTags, SKILL_NOTE_TYPE, skillDrafts, skillGroups, type SkillGroup } from '../src/tools/skills';
import { slotWordsWanted } from '../src/tools/slotWords';
import type { SimWord } from './wordList';

/**
 * Franki, run without a phone: one language deck set up the way Start from zero sets one up, studied through the
 * app's own code. The queue, the limits, the holds, the boosts, the skill cards' release, FSRS, the daily goal and
 * the prompt to add words are all the functions the screens call; this file only does what the screens do between
 * them (src/ui/Review.tsx, src/ui/useSkillRelease.ts, src/anki/skillCards.ts). Nothing here decides anything about
 * learning: how the learner answers is in study.ts and learner.ts.
 */
const COLLECTION = DEFAULT_COLLECTION_SETTINGS;
const H = COLLECTION.dayStartsAtHour;
/** Anki's own defaults for a deck's options, which a new deck gets. */
const PRESET: DeckParams = { weights: [], desiredRetention: 0.9, maxInterval: 36500, reviewsPerDay: 200, learnSteps: [1, 10], relearnSteps: [10], presetId: 1 };

export interface FrankiSetup {
  language: Language;
  languageName: string;
  /** The deck's daily goal in minutes, or none: Start from zero's 15 new cards a day. */
  goalMinutes?: number;
  /** Keep the words in this subdeck, as a language brought from Anki in tiers does; its Skills subdeck then sorts ahead of them. */
  wordsIn?: string;
  /** The deck's New drill cards a day, or the app's own when not given. */
  drillsPerDay?: number;
  /** Follow the language's course (its words first, in its order). Off, words come most common first. */
  course: boolean;
  /** Take the finished session's offer of skill cards. */
  skillCards: boolean;
  /** Leave the deck's limit of 200 reviews a day alone when the goal offers to raise it. */
  keepsReviewLimit?: boolean;
}

/** What a card is to the learner, for counting how the day's cards were made up. */
export type CardSort = 'word' | 'reverse' | 'listening' | 'skill word' | 'skill word again' | 'case card' | 'drill';

export class Franki {
  readonly deck: string;
  readonly notes = new Map<string, Note>();
  readonly cards = new Map<string, Card>();
  private readonly cardsOf = new Map<string, string[]>();
  /** What the review logs tell the app (src/ui/settledOnce.ts): the cards an answer has settled. */
  private readonly settledOnce = new Set<string>();
  /** Note id to the word it teaches. */
  readonly wordOf = new Map<string, string>();
  private readonly params: Map<string, DeckParams>;
  private settings = new Map<string, DeckSettings>();
  readonly answers: Answer[] = [];
  private recent: ReviewLogEntry[] = [];
  private studied = new Map<string, StudiedToday>();
  private startedToday = new Set<string>();
  private index: Map<string, Set<string>> | undefined;
  private made = 0;
  readonly added = new Set<string>();

  constructor(readonly setup: FrankiSetup, private readonly random: () => number) {
    this.deck = setup.languageName;
    this.params = new Map([[this.deck, { ...PRESET, newPerDay: FROM_ZERO_NEW_PER_DAY }], [`${this.deck}::Skills`, { ...PRESET, newPerDay: 20 }]]);
    this.settings.set(this.deck, { ...(setup.goalMinutes ? { dailyGoal: setup.goalMinutes, goalUnit: 'minutes' as const } : {}), ...(setup.drillsPerDay === undefined ? {} : { drillsPerDay: setup.drillsPerDay }) });
  }

  private save(note: Omit<Note, 'id'>, word: string | undefined, now: Date, suspended = false): void {
    const id = `n${++this.made}`;
    const full: Note = { ...note, id };
    this.notes.set(id, full);
    if (word) this.wordOf.set(id, word);
    const cards = makeCards(full, now).map((c): Card => ({ ...c, suspended, position: this.made, sched: newSchedState(now) }));
    for (const c of cards) this.cards.set(c.id, c);
    this.cardsOf.set(id, cards.map((c) => c.id));
    this.index = undefined;
  }

  addWord(w: SimWord, now: Date): void {
    this.added.add(w.entry);
    this.save({ deck: this.setup.wordsIn ? `${this.deck}::${this.setup.wordsIn}` : this.deck, model: 'Omnilanguage', tags: w.tags, fields: { ...w.fields, Language: this.setup.languageName.toLowerCase() } }, w.entry, now);
  }

  /** The finished session's "Add skill cards": every group, and the words they need that the deck lacks (`addSkillCards`). */
  addSkillCards(now: Date) {
    const { language, languageName } = this.setup;
    const groups: SkillGroup[] = skillGroups(language).map((g) => g.id);
    const words = missingWordDrafts(this.notes.values(), this.deck, language, groups);
    for (const d of skillDrafts(language, languageName, groups)) {
      this.save({ deck: `${this.deck}::Skills`, model: SKILL_NOTE_TYPE, fields: d.fields, tags: d.tags }, undefined, now, !!d.suspended);
    }
    for (const d of words) {
      this.added.add(d.fields.Entry);
      this.save({ deck: `${this.deck}::Skills`, model: 'Omnilanguage', fields: { ...d.fields } as Record<string, string>, tags: d.tags }, d.fields.Entry, now);
    }
    return words;
  }

  get cardList(): Card[] { return [...this.cards.values()]; }
  get progress(): CourseProgress | undefined {
    const { language, course } = this.setup;
    return course && COURSES[language] ? courseProgress(language, this.deck, [...this.notes.values()], this.cardList, this.settledOnce) : undefined;
  }
  get newPerDay(): number { return this.params.get(this.deck)!.newPerDay ?? 0; }

  sortOf(card: Card): CardSort {
    const note = this.notes.get(card.noteId)!;
    if (drillOfTags(note.tags)) return 'drill';
    if (isSkillNote(note)) return 'case card';
    if (note.tags.includes('skill::words')) return card.kind === 'forward' ? 'skill word' : 'skill word again';
    return card.kind === 'reverse' ? 'reverse' : card.kind === 'audio' ? 'listening' : 'word';
  }

  // ---- the day ----

  /** A new study day: yesterday's counts are gone, and the skill cards' release runs as Review does when it opens. */
  startDay(now: Date): void {
    this.studied = new Map();
    this.startedToday = new Set();
    const since = addCalendarDays(studyDayStart(now, H), -SEEN_LOOKBACK_DAYS).getTime();
    this.recent = this.recent.filter((r) => Date.parse(r.reviewedAt) >= since);
    this.releaseSkills(now);
  }

  private releaseSkills(now: Date): void {
    const plan = planSkillRelease({ cards: this.cardList, notes: this.notes, paused: () => false, drills: drillRules(this.settings, this.params), now, dayStartsAtHour: H });
    if (!plan) return;
    const set = (c: Card, over: Partial<Card>) => this.cards.set(c.id, { ...this.cards.get(c.id)!, ...over });
    const tag = (c: Card, on: boolean) => {
      const n = this.notes.get(c.noteId)!;
      this.notes.set(n.id, { ...n, tags: on ? [...n.tags, SKILL_COVERED_TAG] : n.tags.filter((t) => t !== SKILL_COVERED_TAG) });
    };
    for (const c of [...plan.cover, ...plan.retired]) tag(c, true);
    for (const c of plan.uncover) tag(c, false);
    for (const c of plan.release) set(c, { suspended: false });
    for (const c of [...plan.hold, ...plan.cover]) set(c, { suspended: true });
    // Set Due Date, a day picked within the cap (`setDueDates`).
    for (const { days, cards } of plan.far) for (const c of cards) set(c, { sched: { ...c.sched, due: addCalendarDays(now, Math.floor(this.random() * (days + 1))).toISOString() } });
  }

  /** The daily goal's tuning, as the app does it on the first look at a study day. */
  /** The day's goal, tuned. When its card offers to raise the review limit, or the limits of decks under this one, the learner does, and it's tuned again with the new ones. */
  tuneGoal(now: Date): number {
    const tuned = this.tuneOnce(now);
    const { reviewLimit, subdeckLimits } = tuned ?? {};
    if (reviewLimit && !this.setup.keepsReviewLimit) this.params.set(this.deck, { ...this.params.get(this.deck)!, reviewsPerDay: reviewLimit.raiseTo });
    else if (subdeckLimits) for (const d of subdeckLimits.decks) this.params.set(d.deck, { ...this.params.get(d.deck)!, newPerDay: subdeckLimits.raiseTo });
    else return this.newPerDay;
    this.tuneOnce(now);
    return this.newPerDay;
  }

  private tuneOnce(now: Date): GoalResult | undefined {
    const settings = this.settings.get(this.deck);
    if (!settings?.dailyGoal) return undefined;
    const notes = [...this.notes.values()];
    const tuned = neverRaisedToday(settings.goalTuned, tune({
      deck: this.deck, goal: settings.dailyGoal, unit: 'minutes', fit: 'ceiling', answers: this.answers, notes, cards: this.cardList, params: this.params,
      collection: COLLECTION, studied: this.studied, startedToday: this.startedToday, settings: this.settings, maintained: () => false, held: heldNow(this.cardList, this.holds(now)), now,
    }));
    this.settings.set(this.deck, { ...settings, goalTuned: tuned });
    this.params.set(this.deck, { ...this.params.get(this.deck)!, newPerDay: tuned.value });
    return tuned;
  }

  private holds(now: Date): HoldInput {
    this.index ??= lookalikeIndex([...this.notes.values()]);
    const noteOf = new Map(this.cardList.map((c) => [c.id, c.noteId]));
    return {
      notes: this.notes, deckOf: new Map([...this.notes.values()].map((n) => [n.id, n.deck])), index: this.index,
      events: seenEvents(this.recent, noteOf, []), settings: this.settings, now, dayStartsAtHour: H,
    };
  }

  private input(now: Date, holds = this.holds(now)) {
    const notes = [...this.notes.values()];
    const cards = this.cardList;
    const course = this.setup.course ? courseWordsIn(notes, cards) : new Set<string>();
    return queueInput({
      notes, cards, params: this.params, studied: this.studied, startedToday: this.startedToday, gateFor: () => undefined, ownLimitsFor: (d) => this.settings.get(d), drills: drillRules(this.settings, this.params), collection: COLLECTION, now,
      maintained: () => false, catchUpLimit: undefined, held: heldNow(cards, holds), cramNew: undefined,
      boostFor: boostFor({ notes, settings: this.settings, now, slotWords: slotWordsWanted(notes, cards), courseWords: course }),
    });
  }

  row(now: Date): DeckRow { return deckRows(this.input(now)).find((r) => r.deck === this.deck)!; }

  /** What the finished session's "Add new words" would tick, or none while the deck isn't running low (`lowDecks`). */
  wordsWanted(row: DeckRow): number {
    const [low] = lowDecks({ options: [{ deck: this.deck, language: this.setup.language }], rows: [row], waiting: new Set(), dismissed: () => false, paused: false });
    if (!low) return 0;
    const words = [...this.notes.values()].filter((n) => !isSkillNote(n));
    const cards = words.reduce((n, w) => n + cardKindsFor(w).length, 0);
    return wordsToTick(low.perDay, words.length ? cards / words.length : 1);
  }

  /** The next words Suggested words lists: the course's, then the most common ones the deck lacks. */
  suggested(count: number, list: ReadonlyMap<string, SimWord>): SimWord[] {
    const progress = this.progress;
    const none = this.setup.course && !this.notes.size ? COURSES[this.setup.language]!.flatMap((u) => u.words.map(([word]) => word)) : undefined;
    const course = none ?? courseSuggestions(progress, { limit: 1000 }).map((s) => s.word);
    const out: SimWord[] = [];
    for (const entry of new Set([...course, ...list.keys()])) {
      if (out.length >= count) break;
      const word = list.get(entry);
      if (word && !this.added.has(entry)) out.push(word);
    }
    return out;
  }

  pace(now: Date) { return studyPace({ notes: [...this.notes.values()], cards: this.cardList }, this.deck, this.answers, now, H); }

  cardsOfNote(noteId: string): Card[] { return (this.cardsOf.get(noteId) ?? []).map((id) => this.cards.get(id)!); }

  // ---- a review session ----

  /**
   * Studies the deck from `now` until the queue is done or `until` comes. `answer` is the learner: given a card, how it
   * was rated and how long it took. `newCards` stops new cards after that many (Today's plan asks for only some).
   */
  session(now: Date, until: Date, newCards: number, answer: (card: Card, note: Note, at: Date) => { rating: RatingValue; seconds: number }): Date {
    let at = now;
    let started = 0;
    const dayNumber = ankiToday(at, H, COLLECTION.collectionCreated, COLLECTION.creationOffset);
    const load: LoadSnapshot = buildLoadSnapshot(this.cardList, () => 1, (c) => loadDayIndex(c, at, H, dayNumber));
    const build = () => sessionOf(treeQueue(this.deck, this.input(at)));
    let holds = this.holds(at);
    const events: SeenEvent[] = holds.events;
    let queue = build();
    let answeredSince = 0;
    let mainLeft = queue.main.length;
    while (at < until) {
      let shown = presentSession(queue, at, COLLECTION.learnAheadMinutes);
      let card = shown.order.find((c) => c.sched.state !== 0 || started < newCards);
      // The mixed stretch has just run out, or nothing is left: Review builds the queue again then, which lets in what an answer freed.
      if ((!card || (mainLeft > 0 && !queue.main.length)) && answeredSince) {
        holds = { ...this.holds(at), events };
        queue = build();
        answeredSince = 0;
        shown = presentSession(queue, at, COLLECTION.learnAheadMinutes);
        card = shown.order.find((c) => c.sched.state !== 0 || started < newCards);
      }
      mainLeft = queue.main.length;
      if (!card) break;
      card = this.cards.get(card.id)!;
      const note = this.notes.get(card.noteId)!;
      const { rating, seconds } = answer(card, note, at);
      const when = new Date(at.getTime() + seconds * 1000);
      const wasNew = card.sched.state === 0;
      if (wasNew) started++;
      const params = cardAnswerParams(card, note, this.params);
      const seed = BigInt.asUintN(64, fnvHash(card.id) + BigInt(card.sched.reps));
      const balance = balancerFor(load, card, { preset: params?.presetId, seed, easyDays: params?.easyDays, buryReviews: !!params?.bury?.reviews, nextDayAt: nextStudyDayStart(when, H) });
      const result = review(card.sched, rating, when, params, { seed, dayStartsAtHour: H, balance, goodGraduates: goodSkipsSteps(card, note, this.cardsOfNote(note.id), when, H) });
      const updated: Card = { ...card, sched: result.sched, buriedAt: undefined };
      const siblings = siblingsToBury(card, this.cardsOf.get(note.id)!.map((id) => this.cards.get(id)!), params?.bury, when, H).map((s): Card => ({ ...s, buriedAt: when.toISOString() }));
      const counts = answerCounts(card, when, H, false, isSkillNote(note));
      this.studied = bumpStudied(this.studied, note.deck, counts, 1);
      if (counts === 'new') this.startedToday.add(card.id);
      if (isSettled(updated)) this.settledOnce.add(updated.id);
      if (updated.sched.state === 2) recordAnswer(load, updated, params?.presetId, updated.sched.scheduledDays);
      const before = this.cardsOf.get(note.id)!.map((id) => this.cards.get(id)!);
      for (const c of [updated, ...siblings]) this.cards.set(c.id, c);
      this.recent.push({ cardId: card.id, ...result.log, deck: note.deck });
      events.push({ noteId: note.id, at: when, how: 'review' });
      this.answers.push({
        cardId: card.id, at: when, rating, wasNew, deck: note.deck, takenMs: Math.round(Math.min(60, seconds) * 1000),
        kind: card.sched.state === 2 ? 'review' : card.sched.state === 3 ? 'relearn' : 'learn',
      });
      const buried = new Set(siblings.map((s) => s.id));
      const nowHeld = heldByAnswer(note.id, before, [updated, ...siblings], { ...holds, events, now: when });
      queue = afterAnswer(queue, {
        changed: [updated, ...siblings],
        leaves: (c) => buried.has(c.id) || nowHeld(c),
        returns: (c) => comesBackToday(c, { root: this.deck, noteDeck: note.deck, now: when, dayStartsAtHour: H }),
      });
      answeredSince++;
      at = when;
    }
    return at;
  }

}
