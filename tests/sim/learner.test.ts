import { describe, expect, it } from 'vitest';
import { newSchedState, review } from '../../src/core/scheduler';
import { AVERAGE, BEGINNER, Learner, Memory, normal, seeded } from '../../sim/learner';

const DAY = 86_400;

/** The share remembered at each gap when a card is studied on FSRS's default schedule, over many cards. */
function onSchedule(memory: number): Map<string, number> {
  const random = seeded(5);
  const bands = new Map<string, { n: number; p: number }>();
  for (let i = 0; i < 400; i++) {
    const m = new Memory(memory + normal(random) * AVERAGE.spread);
    const start = new Date(2026, 0, 5, 18);
    let sched = newSchedState(start);
    let at = start;
    for (let k = 0; k < 12; k++) {
      const now = at.getTime() / 1000;
      const p = m.recall(now);
      // A new word is missed on first sight, as an unknown one is, then passes its steps.
      const right = sched.state === 0 ? false : sched.state !== 2 || random() < p;
      if (sched.state === 2) {
        const days = sched.scheduledDays;
        const band = days <= 3 ? 'days' : days <= 21 ? 'weeks' : 'months';
        const b = bands.get(band) ?? bands.set(band, { n: 0, p: 0 }).get(band)!;
        b.n++;
        b.p += p;
      }
      m.study(now);
      sched = review(sched, right ? 3 : 1, at).sched;
      at = new Date(sched.due);
    }
  }
  return new Map([...bands].map(([k, b]) => [k, b.p / b.n]));
}

describe('the simulated learner’s memory', () => {
  it('remembers about what FSRS’s average learner does, at gaps of days, weeks and months', () => {
    const at = onSchedule(AVERAGE.memory);
    for (const band of ['days', 'weeks', 'months']) {
      expect(at.get(band)).toBeGreaterThan(0.82);
      expect(at.get(band)).toBeLessThan(0.95);
    }
  });

  it('remembers less as the beginner than as the average learner', () => {
    const [average, beginner] = [onSchedule(AVERAGE.memory), onSchedule(BEGINNER.memory)];
    for (const band of ['days', 'weeks', 'months']) expect(beginner.get(band)!).toBeLessThan(average.get(band)!);
  });

  it('gains more from the same practice spread over days than crammed into one', () => {
    const crammed = new Memory(0);
    const spaced = new Memory(0);
    for (let i = 0; i < 5; i++) { crammed.study(i * 60); spaced.study(i * 3 * DAY); }
    expect(spaced.recall(12 * DAY + 30 * DAY)).toBeGreaterThan(crammed.recall(240 + 30 * DAY));
  });

  it('never knows what was never studied', () => {
    expect(new Memory(3).recall(DAY)).toBe(0);
  });
});

describe('the simulated learner', () => {
  const learner = () => {
    const l = new Learner({ ...AVERAGE, spread: 0 }, seeded(1));
    for (const id of ['czerwony', 'niebieski', 'zielony']) l.meets({ id, cognate: false, set: 'colors' });
    l.meets({ id: 'dom', cognate: false });
    l.meets({ id: 'telefon', cognate: true });
    return l;
  };

  it('knows a word less well right after learning others of its kind', () => {
    const alone = learner();
    alone.studiesWord('czerwony', 'see', 0, 1);
    const among = learner();
    for (const id of ['czerwony', 'niebieski', 'zielony']) among.studiesWord(id, 'see', 0, 1);
    expect(among.knows('czerwony', 'see', DAY)).toBeLessThan(alone.knows('czerwony', 'see', DAY));
    // A week on, they no longer get in each other's way.
    expect(among.knows('czerwony', 'see', 8 * DAY)).toBeCloseTo(alone.knows('czerwony', 'see', 8 * DAY), 10);
  });

  it('can guess a word that looks like English before studying it, and no other', () => {
    expect(learner().knows('telefon', 'see', 0)).toBe(0.5);
    expect(learner().knows('dom', 'see', 0)).toBe(0);
  });

  it('recognizes a word better than it says one', () => {
    const l = learner();
    l.studiesWord('dom', 'see', 0, 1);
    expect(l.knows('dom', 'see', DAY)).toBeGreaterThan(l.knows('dom', 'say', DAY));
  });
});
