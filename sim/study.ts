import { dayKeyOf } from '../src/core/day';
import type { RatingValue } from '../src/core/scheduler';
import type { Card, Note } from '../src/core/types';
import { listenMinutes, pickListenWords } from '../src/core/listenWords';
import { unitMet, wordsUnit } from '../src/tools/courses';
import { drillsFor } from '../src/tools/extras';
import { frameSaying, fillersFor } from '../src/tools/frames';
import { framesOfPoint, newLessons } from '../src/tools/grammarCards';
import { dayNumberOf, DEFAULT_PLAN_PREFS, planDay, type PlanItem, UNIT_READ_WORDS } from '../src/tools/plan';
import { drillOfTags, drillQuestions, fillersIn, suggestedRating, type DrillStep, type FramesStep, type GrammarStep } from '../src/tools/skills';
import { planUnit } from '../src/tools/courseCard';
import { TEXTS_AT } from '../src/core/fromZero';
import type { Franki } from './franki';
import { hash, normal, type Learner, type Way } from './learner';

/** How the learner spends a day's study: answering cards, and doing what Today's plan lists. */

/** Seconds an answer takes an experienced learner, before the profile's slowness (README, "How long things take"). */
const SECONDS = { see: 5, say: 6.2, hear: 5.4, case: 6, question: 5.7, firstLook: 3, lesson: 55, frameIntro: 12 };
const WAY: Record<Card['kind'], Way> = { forward: 'see', reverse: 'say', audio: 'hear' } as Record<Card['kind'], Way>;

/** What practice outside a card counts for, by `strength` (1; the sensitivity runs use 0.5 and 2). Assumed sizes. */
export interface PracticeSizes { passing: number; recalled: number }
export const PRACTICE: PracticeSizes = { passing: 0.25, recalled: 1 };

export class Student {
  /** The words in the deck the learner has been asked at least once, for reading and speaking with. */
  readonly started: string[] = [];
  /** Frames met in a grammar lesson or a sentence card. */
  readonly frames = new Set<string>();
  /** Day of the first sentence card, the first grammar lesson. */
  firstFrame?: Date;
  firstLesson?: Date;
  lessonsHeard = new Set<string>();

  constructor(readonly app: Franki, readonly learner: Learner, readonly practice = PRACTICE) {}

  private seconds(base: number): number {
    return base * this.learner.profile.slowness * Math.exp(normal(this.learner.random) * 0.45 - 0.1);
  }
  private pick<T>(from: readonly T[]): T | undefined { return from[Math.floor(this.learner.random() * from.length)]; }

  answer = (card: Card, note: Note, at: Date): { rating: RatingValue; seconds: number } => {
    const now = at.getTime() / 1000;
    const drill = drillOfTags(note.tags);
    if (drill) return this.drill(card, note, drill.step, now, at);
    const wordId = this.app.wordOf.get(note.id);
    // A Which case card: a preposition or verb and the case it takes, one fact to remember.
    if (!wordId) {
      const id = `case:${note.id}`;
      const p = Math.max(card.sched.reps === 0 ? 0.15 : 0, this.learner.knowsPattern(id, now));
      const right = this.learner.random() < p;
      this.learner.studiesPattern(id, now, 1);
      return { rating: right ? 3 : 1, seconds: this.seconds(SECONDS.case) + (card.sched.reps === 0 ? this.seconds(SECONDS.firstLook) : 0) };
    }
    const way = WAY[card.kind];
    const isNew = !this.learner.hasStudied(wordId);
    if (isNew) this.started.push(wordId);
    const right = this.learner.answersWord(wordId, way, now);
    // The back's example sentence, read in passing: a little of one pattern met already.
    const seen = this.pick([...this.frames]);
    if (seen && way !== 'say') this.learner.studiesPattern(`understand:${seen}`, now, this.practice.passing / 2);
    return { rating: right ? 3 : 1, seconds: this.seconds(SECONDS[way]) + (isNew ? this.seconds(SECONDS.firstLook) : 0) };
  };

  /** A drill card: its questions one by one, then the rating the app suggests, which the learner takes. */
  private drill(card: Card, note: Note, step: DrillStep, now: number, at: Date): { rating: RatingValue; seconds: number } {
    const { language } = this.app.setup;
    const first = card.sched.reps === 0;
    const frames = step.group === 'grammar' ? framesOfPoint(language, (step as GrammarStep).point, true) : step.group === 'frames' ? [(step as FramesStep).frame] : [];
    let spent = 0;
    if (step.group === 'grammar') { this.firstLesson ??= at; } else if (step.group === 'frames') this.firstFrame ??= at;
    if (first) {
      // The lesson: what the pattern does and a few examples, before the questions.
      spent += this.seconds(step.group === 'grammar' ? SECONDS.lesson : SECONDS.frameIntro);
      for (const f of frames) { this.learner.studiesPattern(`say:${f}`, now + spent, 0.6); this.learner.studiesPattern(`understand:${f}`, now + spent, 1); this.frames.add(f); }
    }
    const fillers = frames.length ? fillersIn([...this.app.notes.values()], this.app.cardList)(this.app.deck) : [];
    const results: boolean[] = [];
    const think: number[] = [];
    const count = drillQuestions(step);
    for (let i = 0; i < count; i++) {
      const t = now + spent;
      const took = this.seconds(SECONDS.question);
      const frame = frames.length ? frames[(Math.floor(this.learner.random() * frames.length))] : undefined;
      const saying = frame && frameSaying(language, frame);
      const word = saying ? this.pick(fillersFor(fillers, saying))?.text : this.pick(this.drillWords(step));
      const pattern = frame ? `say:${frame}` : `drill:${step.id}`;
      // A drill without a frame asks the learner to put known pieces together, which can be worked out the first time.
      const knowsRule = Math.max(frame ? 0 : 0.35, this.learner.knowsPattern(pattern, t));
      const knowsWord = word && this.learner.hasStudied(word) ? this.learner.knows(word, 'say', t) : 1;
      results.push(this.learner.random() < knowsRule * knowsWord);
      think.push(took * 700);
      this.learner.studiesPattern(pattern, t, 1);
      if (frame) this.learner.studiesPattern(`understand:${frame}`, t, 0.6);
      if (word && this.learner.hasStudied(word)) this.learner.studiesWord(word, 'say', t, 0.5);
      spent += took;
    }
    return { rating: suggestedRating(results, think, step.group), seconds: spent };
  }

  /** The number, time and date words a drill draws on that the learner has started. */
  private drillWords(step: DrillStep): string[] {
    if (['tenses', 'declension', 'articles', 'contrast', 'verbs', 'nouns'].includes(step.group)) return this.started.filter((w) => hash(w) % 7 === hash(step.id) % 7);
    return this.started.filter((w) => this.learner.setOf(w) === (step.id === 'order-months' ? 'months' : step.id === 'order-weekdays' ? 'weekdays' : 'numbers'));
  }

  // ---- Today's plan ----

  /** The hour the way Today's plan lays it out. Ends when the plan is done or the hour is up. */
  planned(start: Date, until: Date, minutes: 60): { end: Date; items: PlanItem[]; done: string[] } {
    const { app } = this;
    const row = app.row(start);
    const notes = [...app.notes.values()];
    const pace = app.pace(start);
    const progress = app.progress;
    const u = progress && wordsUnit(progress);
    const current = progress && planUnit(progress, progress.units.filter((x) => this.lessonsHeard.has(x.unit.id)).map((x) => ({ scene: x.unit.scene, heard: true })));
    const dayStartsAtHour = 4;
    const listen = pickListenWords({ notes, cards: app.cardList, started: new Set(), deck: app.deck, now: start, dayStartsAtHour, count: 20 });
    const drill = drillsFor({ language: app.setup.language, marks: {}, noCounters: false, quiet: false, now: start, dayStartsAtHour })[0];
    const items = planDay({ ...DEFAULT_PLAN_PREFS, minutes }, {
      due: row.due, fresh: row.fresh, lessons: newLessons(notes, app.cardList, app.deck), secondsPerReview: pace.review, secondsPerNew: pace.new,
      ...(this.started.length >= TEXTS_AT ? { read: { id: 1, title: 'A text', minutes: 5, coverage: 0.95 } } : {}),
      ...(listen.length >= 3 ? { listen: { words: listen.length, minutes: listenMinutes(listen) } } : {}),
      ...(drill ? { drill: { ...drill, title: drill.tool } } : {}),
      speak: true, write: true,
      ...(u && progress ? { course: { unit: progress.units.indexOf(u) + 1, words: row.fromCourse ?? 0 } } : {}),
      ...(current && progress ? { unit: { number: progress.units.indexOf(current) + 1, id: current.unit.id, scene: current.unit.scene, open: unitMet(current), lesson: !this.lessonsHeard.has(current.unit.id), read: current.started >= UNIT_READ_WORDS } } : {}),
    }, dayNumberOf(dayKeyOf(start)));
    const wanted = items.find((i) => i.kind === 'new');
    let at = app.session(start, until, wanted ? row.fresh - (wanted.leaves ?? 0) : 0, this.answer);
    const done = ['reviews', ...(wanted ? ['new'] : [])];
    for (const item of items) {
      if (item.kind === 'reviews' || item.kind === 'new') continue;
      const end = new Date(at.getTime() + item.minutes * 60_000);
      if (end > until) break;
      if (item.kind === 'listen' && current && item.title.startsWith('Listen: Unit')) this.lessonsHeard.add(current.unit.id);
      this.does(item, at);
      done.push(item.kind);
      at = end;
    }
    return { end: at, items, done };
  }

  /** What an item of the plan practices, in the order of what the learner has started. Sizes are assumptions (README). */
  private does(item: PlanItem, at: Date): void {
    const now = at.getTime() / 1000;
    const { passing, recalled } = this.practice;
    const words = (n: number, way: Way, weight: number) => {
      // A text or a talk uses the words most lately learned more than their share, and any word.
      for (let i = 0; i < n; i++) {
        const lately = this.started.slice(-60);
        const w = this.pick(this.learner.random() < 0.5 ? lately : this.started);
        if (w) this.learner.studiesWord(w, way, now + (i * item.minutes * 60) / n, weight);
      }
    };
    const patterns = (n: number, side: 'say' | 'understand', weight: number) => {
      const all = [...this.frames];
      for (let i = 0; i < n; i++) { const f = this.pick(all); if (f) this.learner.studiesPattern(`${side}:${f}`, now + (i * item.minutes * 60) / n, weight); }
    };
    if (item.kind === 'read') { words(item.minutes * 20, 'see', passing); patterns(item.minutes * 2, 'understand', passing); }
    if (item.kind === 'listen') { words(item.minutes * 5, 'hear', passing); words(item.minutes * 3, 'say', recalled * 0.7); patterns(item.minutes, 'understand', passing); }
    if (item.kind === 'drill') patterns(item.minutes * 3, 'say', recalled);
    if (item.kind === 'speak') { words(item.minutes * 3, 'say', recalled); words(item.minutes * 3, 'hear', passing); patterns(item.minutes, 'say', recalled); }
    if (item.kind === 'write') { words(item.minutes * 2, 'say', recalled); patterns(item.minutes, 'say', recalled); }
  }
}
