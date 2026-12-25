import { describe, expect, it } from 'vitest';
import { drillsFor, EMPTY_EXTRA_STATE, EXTRA_ANSWERS, isDone, parseExtraState, recordAnswer, recordRead, type DrillInput } from '../../src/tools/extras';
import { recordMark } from '../../src/tools/marks';

// A Saturday at noon, local time, with the study day starting at 4 AM.
const NOW = new Date(2026, 10, 14, 12);
const START = new Date(2026, 10, 14, 4).getTime();

const input = (over: Partial<DrillInput> = {}): DrillInput => ({ language: 'th', marks: {}, noCounters: false, quiet: false, now: NOW, dayStartsAtHour: 4, ...over });

describe("Today's plan's drill", () => {
  it('offers the drill missed most lately, saying so', () => {
    let marks = recordMark({}, 'script:th', ['ก'], false, NOW.getTime());
    marks = recordMark(marks, 'script:th', ['ก'], false, NOW.getTime());
    marks = recordMark(marks, 'counting:th', ['คน'], false, NOW.getTime());
    expect(drillsFor(input({ marks }))[0]).toEqual({ tool: 'script', missed: true });
  });

  it('ranks the rest after it, for swapping it', () => {
    const marks = recordMark({}, 'script:th', ['ก'], false, NOW.getTime());
    const drills = drillsFor(input({ marks }));
    expect(drills.length).toBeGreaterThan(2);
    expect(drills.map((d) => d.missed)).toEqual([true, ...drills.slice(1).map(() => false)]);
    expect(new Set(drills.map((d) => d.tool)).size).toBe(drills.length);
  });

  it('offers Writing by hand once it is the drill missed most', () => {
    const marks = recordMark({}, 'writing:th', ['letter:ข'], false, NOW.getTime());
    expect(drillsFor(input({ marks }))[0]?.tool).toBe('writing');
  });

  it('keeps the same drill all study day when nothing was missed, and may change the next', () => {
    const morning = drillsFor(input({ now: new Date(2026, 10, 14, 5) }))[0];
    expect(drillsFor(input({ now: new Date(2026, 10, 15, 2) }))[0]).toEqual(morning);
    expect(morning?.missed).toBe(false);
  });

  it('never offers a drill the language has no version of', () => {
    // Counting things has no Spanish version; Reading the script and Writing by hand have none either.
    for (let day = 0; day < 20; day++) {
      const drill = drillsFor(input({ language: 'es', now: new Date(2026, 10, 1 + day, 12) }))[0];
      expect(['counting', 'script', 'writing']).not.toContain(drill?.tool);
    }
  });

  it("doesn't offer Counting things while the deck knows no counter", () => {
    const marks = recordMark({}, 'counting:th', ['คน'], false, NOW.getTime());
    expect(drillsFor(input({ marks, noCounters: true }))[0]?.tool).not.toBe('counting');
  });

  it('offers nothing that needs sound in Quiet mode', () => {
    const marks = recordMark({}, 'hearing:th', ['x'], false, NOW.getTime());
    expect(drillsFor(input({ marks }))[0]?.tool).toBe('hearing');
    expect(drillsFor(input({ marks, quiet: true }))[0]?.tool).not.toBe('hearing');
  });

  it('never offers a drill that a deck has as skill cards', () => {
    for (let day = 0; day < 20; day++) {
      expect(['time', 'dates', 'money', 'numbers']).not.toContain(drillsFor(input({ now: new Date(2026, 10, 1 + day, 12) }))[0]?.tool);
    }
  });
});

describe('done', () => {
  const extra = { language: 'th', kind: 'counting' } as const;

  it('needs the answers of today', () => {
    let state = EMPTY_EXTRA_STATE;
    for (let i = 0; i < EXTRA_ANSWERS - 1; i++) state = recordAnswer(state, 'counting', 'th', START + i * 1000);
    expect(isDone(state, extra, START)).toBe(false);
    expect(isDone(recordAnswer(state, 'counting', 'th', START + 99_000), extra, START)).toBe(true);
  });

  it("does not count yesterday's answers", () => {
    let state = EMPTY_EXTRA_STATE;
    for (let i = 0; i < EXTRA_ANSWERS; i++) state = recordAnswer(state, 'counting', 'th', START - 1000 - i);
    expect(isDone(state, extra, START)).toBe(false);
  });

  it('counts a text finished today', () => {
    const read = { language: 'th', kind: 'read' } as const;
    expect(isDone(recordRead(EMPTY_EXTRA_STATE, 'th', START + 5), read, START)).toBe(true);
    expect(isDone(recordRead(EMPTY_EXTRA_STATE, 'es', START + 5), read, START)).toBe(false);
  });

  it('keeps only the latest answers of a drill', () => {
    let state = EMPTY_EXTRA_STATE;
    for (let i = 0; i < 50; i++) state = recordAnswer(state, 'time', 'th', i);
    expect(state.answers['time|th']).toHaveLength(2 * EXTRA_ANSWERS);
    expect(state.answers['time|th'].at(-1)).toBe(49);
  });
});

describe('parsing', () => {
  it("round-trips the state and drops what it can't read, and Daily extras' old plan", () => {
    const state = recordRead(recordAnswer(EMPTY_EXTRA_STATE, 'time', 'th', 7), 'es', 9);
    expect(parseExtraState(JSON.stringify(state))).toEqual(state);
    expect(parseExtraState('nope')).toEqual(EMPTY_EXTRA_STATE);
    expect(parseExtraState(JSON.stringify({ answers: { 'time|th': [1, 'x', 3] }, reads: { th: 'x', es: 4 }, plan: { start: 1, sig: 's', extras: [] } })))
      .toEqual({ answers: { 'time|th': [1, 3] }, reads: { es: 4 } });
  });
});
