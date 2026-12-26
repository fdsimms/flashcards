import { describe, expect, it } from 'vitest';
import { makeCards } from '../../src/core/cards';
import { isSettled } from '../../src/core/progress';
import { review } from '../../src/core/scheduler';
import { answerParams, DRILL_MAX_INTERVAL_DAYS, drillDueTooFar, FORMS_MAX_INTERVAL_DAYS, isDrillNote, setAsideOf } from '../../src/core/skillTag';
import type { DeckParams } from '../../src/core/types';
import { NOW, omniNote } from '../support/fixtures';

const DRILL = { tags: ['skill', 'skill::drill::dates-day', 'skill::lang::pl'] };
const CONSONANT = { tags: ['skill', 'skill::consonants', 'skill::lang::th'] };
const PRESET: DeckParams = { weights: [], desiredRetention: 0.9, maxInterval: 36500 };

describe('a drill card is answered with a week as its longest interval', () => {
  it('caps a drill card only, and keeps the rest of its preset', () => {
    expect(answerParams(PRESET, DRILL, DRILL_MAX_INTERVAL_DAYS)).toEqual({ ...PRESET, maxInterval: DRILL_MAX_INTERVAL_DAYS });
    // One fixed fact (a consonant's class) is scheduled as any card; so is a word, and a card with no note yet.
    expect(answerParams(PRESET, CONSONANT, DRILL_MAX_INTERVAL_DAYS)).toBe(PRESET);
    expect(answerParams(PRESET, { tags: ['skill::words'] }, DRILL_MAX_INTERVAL_DAYS)).toBe(PRESET);
    expect(answerParams(PRESET, undefined, DRILL_MAX_INTERVAL_DAYS)).toBe(PRESET);
    // A drill that is one thing to know (a grammar point that takes its words as written, a frame of one sentence) is told apart by its step, which the caller knows.
    expect(answerParams(PRESET, DRILL, undefined)).toBe(PRESET);
    // A shorter maximum of the preset's own stays, and a deck with no preset still gets the cap.
    const short = { ...PRESET, maxInterval: 3 };
    expect(answerParams(short, DRILL, DRILL_MAX_INTERVAL_DAYS)).toBe(short);
    expect(answerParams(undefined, DRILL, DRILL_MAX_INTERVAL_DAYS)?.maxInterval).toBe(DRILL_MAX_INTERVAL_DAYS);
  });

  it("brings a mature drill card back within the week, and that still counts as settled for the ladder", () => {
    const [card] = makeCards(omniNote(), NOW);
    const sched = { ...card.sched, state: 2, stability: 200, difficulty: 5, reps: 8, scheduledDays: 120, lastReview: new Date(2026, 6, 14, 12).toISOString() };
    expect(review(sched, 3, NOW, PRESET).sched.scheduledDays).toBeGreaterThan(30);
    const capped = review(sched, 4, NOW, answerParams(PRESET, DRILL, DRILL_MAX_INTERVAL_DAYS)).sched;
    expect(capped.scheduledDays).toBe(DRILL_MAX_INTERVAL_DAYS);
    // The next step opens once this one is settled (a week or more out): a cap any shorter would stop the ladder.
    expect(isSettled({ sched: capped })).toBe(true);
  });

  it('holds a new card answered well twice to a month, where its preset would send it further', () => {
    const [card] = makeCards(omniNote(), NOW);
    const good = (cap: number | undefined) => {
      let sched = { ...card.sched, state: 2, stability: 30, difficulty: 2, reps: 2, scheduledDays: 30, lastReview: new Date(2026, 9, 12, 12).toISOString() };
      sched = review(sched, 3, NOW, answerParams(PRESET, DRILL, cap)).sched as typeof sched;
      return sched.scheduledDays;
    };
    expect(good(undefined)).toBeGreaterThan(FORMS_MAX_INTERVAL_DAYS);
    expect(good(FORMS_MAX_INTERVAL_DAYS)).toBeLessThanOrEqual(FORMS_MAX_INTERVAL_DAYS);
  });

  it('tells a drill note from the other skill notes', () => {
    expect(isDrillNote(DRILL)).toBe(true);
    expect(isDrillNote(CONSONANT)).toBe(false);
    expect(isDrillNote({ tags: ['skill::drill::dates-day'] })).toBe(false);
  });
});

describe('a drill card due further out than the week', () => {
  const [card] = makeCards(omniNote(), NOW);
  const due = (d: Date, over = {}) => ({ ...card, sched: { ...card.sched, state: 2, due: d.toISOString() }, ...over });

  it('is one due past the seventh study day from today, counted by study days', () => {
    // NOW is noon on 11 November; the day starts at 4 AM, so the 18th before 4 AM is still the 17th's.
    expect(drillDueTooFar(due(new Date(2026, 10, 18, 12)), NOW, 4, DRILL_MAX_INTERVAL_DAYS)).toBe(false);
    expect(drillDueTooFar(due(new Date(2026, 10, 19, 3)), NOW, 4, DRILL_MAX_INTERVAL_DAYS)).toBe(false);
    expect(drillDueTooFar(due(new Date(2026, 10, 19, 12)), NOW, 4, DRILL_MAX_INTERVAL_DAYS)).toBe(true);
    expect(drillDueTooFar(due(new Date(2027, 8, 1, 12)), NOW, 4, DRILL_MAX_INTERVAL_DAYS)).toBe(true);
    // A month's cap counts thirty: 11 December is the last day within it.
    expect(drillDueTooFar(due(new Date(2026, 11, 11, 12)), NOW, 4, FORMS_MAX_INTERVAL_DAYS)).toBe(false);
    expect(drillDueTooFar(due(new Date(2026, 11, 12, 12)), NOW, 4, FORMS_MAX_INTERVAL_DAYS)).toBe(true);
  });

  it('leaves a suspended, retired, new or learning card alone', () => {
    const far = new Date(2027, 8, 1, 12);
    expect(drillDueTooFar(due(far, { suspended: true }), NOW, 4, DRILL_MAX_INTERVAL_DAYS)).toBe(false);
    expect(drillDueTooFar(due(far, { retired: true }), NOW, 4, DRILL_MAX_INTERVAL_DAYS)).toBe(false);
    expect(drillDueTooFar({ ...card, sched: { ...card.sched, state: 1, due: far.toISOString() } }, NOW, 4, DRILL_MAX_INTERVAL_DAYS)).toBe(false);
    expect(drillDueTooFar(card, NOW, 4, DRILL_MAX_INTERVAL_DAYS)).toBe(false);
  });
});

describe('a step set aside', () => {
  it('reads why from its tags, the learner\'s stop first', () => {
    expect(setAsideOf(['skill', 'skill::stopped'])).toBe('stopped');
    expect(setAsideOf(['skill', 'skill::covered'])).toBe('covered');
    expect(setAsideOf(['skill', 'skill::covered', 'skill::stopped'])).toBe('stopped');
    expect(setAsideOf(['skill'])).toBeUndefined();
  });
});
