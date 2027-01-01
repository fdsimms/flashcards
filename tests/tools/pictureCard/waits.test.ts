import { describe, expect, it } from 'vitest';
import { newSchedState } from '../../../src/core/scheduler';
import type { Card, Note } from '../../../src/core/types';
import { dealPicture, pictureText } from '../../../src/tools/pictureCard/deal';
import { pictureWaits, pictureWordsIn } from '../../../src/tools/pictureCard/waits';
import { isDrillQuestion } from '../../../src/tools/drillRound';
import { planSkillRelease } from '../../../src/tools/skillRelease';
import { drillAnswer, drillQuestions, drillStep, isOwnRound, questionKey, questionNote, questionText, type DrillQuestion } from '../../../src/tools/skills';
import { deckOf, everyRow, GREEK, seeded, THAI } from './decks';

const NOW = new Date(2027, 0, 1, 12);
const skillCard = (language: string, deck: string, over: Partial<Card> = {}): { note: Note; card: Card } => ({
  note: { id: `p-${language}`, deck: `${deck}::Skills`, model: 'Basic', fields: { Front: 'Picture', Back: '' }, tags: ['skill', `skill::drill::picture-${language}`, `skill::lang::${language}`] },
  card: { id: `c-${language}`, noteId: `p-${language}`, kind: 'forward', sched: newSchedState(NOW), suspended: true, ...over } as Card,
});
const byId = (notes: Note[]) => new Map(notes.map((n) => [n.id, n]));

describe('pictureWaits', () => {
  it('says what each language\'s card still waits for, from that language\'s own words', () => {
    const thai = deckOf('Thai', everyRow(THAI), () => true), greek = deckOf('Greek', GREEK.things.slice(0, 4), () => true);
    const th = skillCard('th', 'Thai'), el = skillCard('el', 'Greek');
    const waits = pictureWaits([...thai.cards, ...greek.cards, th.card, el.card], byId([...thai.notes, ...greek.notes, th.note, el.note]));
    expect(waits.has('c-th')).toBe(false);
    expect(waits.get('c-el')).toEqual(['4 more words for animals and things', '2 more words for furniture and places', 'πάνω, κάτω or μέσα', 'είμαι']);
  });
});

describe('a Picture card in a review', () => {
  const plan = (rows: ReturnType<typeof everyRow>, over: Partial<Card> = {}) => {
    const deck = deckOf('Thai', rows, () => true), th = skillCard('th', 'Thai', over);
    return planSkillRelease({ cards: [...deck.cards, th.card], notes: byId([...deck.notes, th.note]), paused: () => false, drills: { perDay: () => 1 }, now: NOW, dayStartsAtHour: 4 });
  };
  const few = [...THAI.where, ...THAI.places, ...THAI.things.slice(0, 3)];
  it('comes up once there are enough words for it, and waits again when too few are left for a picture', () => {
    expect(plan(few)).toBeUndefined();
    expect(plan(everyRow(THAI))!.release.map((c) => c.id)).toEqual(['c-th']);
    expect(plan(few, { suspended: false })!.hold.map((c) => c.id)).toEqual(['c-th']);
    const answered = { suspended: false, sched: { ...newSchedState(NOW), state: 2, scheduledDays: 3, reps: 1, due: new Date(2027, 0, 3, 12).toISOString() } } as Partial<Card>;
    expect(plan(few, answered)!.hold.map((c) => c.id)).toEqual(['c-th']);
    // One word short of what it started with: words come and go, and the card stays.
    const most = [...THAI.where, ...THAI.places, ...THAI.things.filter(([, meaning]) => meaning !== 'bird').slice(0, 7)];
    expect(plan(most)).toBeUndefined();
    expect(plan(most, answered)).toBeUndefined();
  });
});

describe('a picture\'s questions as a drill', () => {
  const deck = deckOf('Thai', everyRow(THAI), () => true);
  const words = pictureWordsIn('th', deck.notes, deck.cards)!;
  const round = (seed: number) => dealPicture('th', words, [], seeded(seed))!.map((q): DrillQuestion => ({ kind: 'picture', ...q }));
  it('are its own round, five of them, and come back the same after the app closes', () => {
    const step = drillStep('picture-th')!;
    expect(isOwnRound(step)).toBe(true);
    expect(drillQuestions(step)).toBe(5);
    for (let seed = 1; seed <= 30; seed++) {
      const qs = round(seed);
      expect(qs).toHaveLength(5);
      expect(new Set(qs.map(questionKey)).size).toBe(5);
      for (const q of qs) expect(isDrillQuestion(JSON.parse(JSON.stringify(q)))).toBe(true);
    }
    const [q] = round(1);
    expect(isDrillQuestion({ ...q, standing: [] })).toBe(false);
  });
  it('say what they ask, with nothing of the answer beside it', () => {
    for (let seed = 1; seed <= 30; seed++) {
      for (const q of round(seed)) {
        if (q.kind !== 'picture') throw new Error('not a picture');
        expect(questionText(q, 'th')).toBe(pictureText(q));
        expect(questionNote(q, 'th')).toBeUndefined();
        expect(drillAnswer(q, 'th')!.everyday.text).toBeTruthy();
      }
    }
  });
});
