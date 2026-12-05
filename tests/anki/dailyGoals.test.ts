import { copyFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { keptSql } from '../../src/anki/attachedSql';
import { DAILY_GOAL_AVERAGE_KEY, DAILY_GOAL_MINUTES_KEY, DAILY_GOALS_KEY, dailyGoalAverageDecks, dailyGoalMinutesByName, dailyGoalsByName, GOAL_REPLACED_KEY, goalReplacedByName, setAnkiDailyGoal, setAnkiGoalAverage, setAnkiGoalReplaced, withCollectionGoals } from '../../src/anki/dailyGoals';
import { gatesByName, PROGRESS_GATES_KEY, setAnkiProgressGate } from '../../src/anki/progressGates';
import { MAX_DAILY_GOAL, MAX_DAILY_MINUTES } from '../../src/core/dailyGoal';
import { nodeSyncDb } from '../support/syncDb';

const FIXTURE = join(__dirname, '..', 'fixtures', 'anki', 'collection.anki2');
const NOW = new Date(2026, 10, 11, 12);
const LANGUAGES = 1794408857989;
const TRIVIA = 1794408857991;
const DECKS = [{ id: LANGUAGES, name: '👅 Languages' }, { id: TRIVIA, name: '🧠 Trivia' }];

async function kept() {
  const dir = mkdtempSync(join(tmpdir(), 'goals-'));
  copyFileSync(FIXTURE, join(dir, 'collection.anki2'));
  return nodeSyncDb(join(dir, 'collection.anki2'));
}

describe('reading the goals in a config value', () => {
  it('names each deck the collection has with its goal, and drops what a goal can\'t be', () => {
    expect(dailyGoalsByName(DECKS, `{"${LANGUAGES}": 120, "${TRIVIA}": 0, "99": 40}`)).toEqual(new Map([['👅 Languages', 120]]));
    expect(dailyGoalsByName(DECKS, `{"${LANGUAGES}": ${MAX_DAILY_GOAL + 1}, "${TRIVIA}": 2.5}`)).toEqual(new Map());
    for (const bad of [undefined, null, '', 'nope', '[1]']) expect(dailyGoalsByName(DECKS, bad)).toEqual(new Map());
  });
});

describe("a deck's goal in the settings", () => {
  const anki = new Set(['Polski', 'Deutsch']);

  it('takes a deck Anki has from the collection, and a deck Anki doesn\'t have keeps the phone\'s', () => {
    const local = new Map([['Polski', { gateCap: 10 }], ['Mine', { dailyGoal: 30 }]]);
    const settings = withCollectionGoals(local, new Map([['Polski', 80], ['Deutsch', 40]]), new Map(), new Set<string>(), new Map(), anki);
    expect(settings.get('Polski')).toEqual({ gateCap: 10, dailyGoal: 80 });
    expect(settings.get('Deutsch')).toEqual({ dailyGoal: 40 });
    expect(settings.get('Mine')).toEqual({ dailyGoal: 30 });
    expect(local.get('Polski')).toEqual({ gateCap: 10 });
  });

  it('has no goal for a deck Anki has with none in the collection, whatever the phone kept', () => {
    expect(withCollectionGoals(new Map([['Polski', { dailyGoal: 50 }]]), new Map(), new Map(), new Set<string>(), new Map(), anki).get('Polski')?.dailyGoal).toBeUndefined();
  });

  it("takes what a deck Anki has replaced from the collection, so any device puts it back; a deck Anki doesn't have keeps the phone's", () => {
    const local = new Map([['Polski', { dailyGoal: 80, goalReplaced: 12 }], ['Deutsch', { dailyGoal: 40, goalReplaced: 3 }], ['Mine', { dailyGoal: 30, goalReplaced: 5 }]]);
    const settings = withCollectionGoals(local, new Map([['Polski', 80], ['Deutsch', 40]]), new Map(), new Set<string>(), new Map([['Polski', null]]), anki);
    expect(settings.get('Polski')?.goalReplaced).toBeNull();
    expect(settings.get('Mine')?.goalReplaced).toBe(5);
    // Kept on the phone before it was kept in the collection: it stays while the goal does, for the next save to move.
    expect(settings.get('Deutsch')?.goalReplaced).toBe(3);
    // The goal turned off on another device: that one put the value back, so this phone's copy goes.
    expect(withCollectionGoals(local, new Map(), new Map(), new Set<string>(), new Map(), anki).get('Deutsch')?.goalReplaced).toBeUndefined();
  });
});

describe('a goal in minutes in the settings', () => {
  const anki = new Set(['Polski', 'Deutsch']);

  it('reads a minutes goal as its own kind, so a deck is kept to cards or to minutes and never reads 20 minutes as 20 cards', () => {
    const settings = withCollectionGoals(new Map([['Deutsch', { dailyGoal: 40 }]]), new Map([['Deutsch', 40]]), new Map([['Polski', 20]]), new Set<string>(), new Map(), anki);
    expect(settings.get('Polski')).toMatchObject({ dailyGoal: 20, goalUnit: 'minutes' });
    expect(settings.get('Deutsch')?.goalUnit).toBeUndefined();
    // Both on one deck (two devices changing the unit at once) reads as minutes.
    expect(withCollectionGoals(new Map(), new Map([['Polski', 80]]), new Map([['Polski', 20]]), new Set<string>(), new Map(), anki).get('Polski')).toMatchObject({ dailyGoal: 20, goalUnit: 'minutes' });
    // Turned off on another device: neither value is there, so the phone's goal and its unit go.
    const off = withCollectionGoals(new Map([['Polski', { dailyGoal: 20, goalUnit: 'minutes' as const }]]), new Map(), new Map(), new Set<string>(), new Map(), anki).get('Polski');
    expect(off?.dailyGoal).toBeUndefined();
    expect(off?.goalUnit).toBeUndefined();
  });

  it('drops a minutes value that is no goal', () => {
    expect(dailyGoalMinutesByName(DECKS, `{"${LANGUAGES}": 20, "${TRIVIA}": ${MAX_DAILY_MINUTES + 1}, "99": 5}`)).toEqual(new Map([['👅 Languages', 20]]));
  });
});

describe('a goal in the kept collection', () => {
  const read = async (db: Awaited<ReturnType<typeof kept>>) => dailyGoalsByName(DECKS, (await db.first<{ val: Uint8Array }>(keptSql('main').dailyGoals))?.val);

  it('is written as a config row a sync will send, beside the gates and apart from them', async () => {
    const db = await kept();
    await setAnkiProgressGate(db, '🧠 Trivia', 10, NOW);
    expect(await setAnkiDailyGoal(db, '👅 Languages', 120, 'cards', NOW)).toBe(true);
    expect(await read(db)).toEqual(new Map([['👅 Languages', 120]]));
    expect(gatesByName(DECKS, (await db.first<{ val: Uint8Array }>(keptSql('main').gates))?.val)).toEqual(new Map([['🧠 Trivia', 10]]));
    const row = (await db.first<{ usn: number }>('SELECT usn FROM config WHERE KEY = ?', DAILY_GOALS_KEY))!;
    expect(row.usn).toBe(-1);
    expect(DAILY_GOALS_KEY).not.toBe(PROGRESS_GATES_KEY);
    await setAnkiDailyGoal(db, '👅 Languages', undefined, 'cards', NOW);
    expect(await read(db)).toEqual(new Map());
    db.close();
  });

  it('keeps what a goal replaced beside it, "none of its own" included, and takes it off with undefined', async () => {
    const db = await kept();
    const replaced = async () => goalReplacedByName(DECKS, (await db.first<{ val: Uint8Array }>(keptSql('main').goalReplaced))?.val);
    expect(await setAnkiGoalReplaced(db, '👅 Languages', null, NOW)).toBe(true);
    expect(await setAnkiGoalReplaced(db, '🧠 Trivia', 0, NOW)).toBe(true);
    expect(await replaced()).toEqual(new Map<string, number | null>([['👅 Languages', null], ['🧠 Trivia', 0]]));
    expect((await db.first<{ usn: number }>('SELECT usn FROM config WHERE KEY = ?', GOAL_REPLACED_KEY))!.usn).toBe(-1);
    await setAnkiGoalReplaced(db, '👅 Languages', undefined, NOW);
    expect(await replaced()).toEqual(new Map([['🧠 Trivia', 0]]));
    await expect(setAnkiGoalReplaced(db, '🧠 Trivia', -2, NOW)).rejects.toThrow(RangeError);
    db.close();
  });

  it('keeps a goal in the value for its unit and takes it out of the other, so changing the unit never leaves two', async () => {
    const db = await kept();
    const cards = async () => dailyGoalsByName(DECKS, (await db.first<{ val: Uint8Array }>(keptSql('main').dailyGoals))?.val);
    const minutes = async () => dailyGoalMinutesByName(DECKS, (await db.first<{ val: Uint8Array }>(keptSql('main').dailyGoalMinutes))?.val);
    await setAnkiDailyGoal(db, '👅 Languages', 120, 'cards', NOW);
    expect(await setAnkiDailyGoal(db, '👅 Languages', 20, 'minutes', NOW)).toBe(true);
    expect(await cards()).toEqual(new Map());
    expect(await minutes()).toEqual(new Map([['👅 Languages', 20]]));
    expect((await db.first<{ usn: number }>('SELECT usn FROM config WHERE KEY = ?', DAILY_GOAL_MINUTES_KEY))!.usn).toBe(-1);
    // Back to cards, then off: no value is left in either.
    await setAnkiDailyGoal(db, '👅 Languages', 100, 'cards', NOW);
    expect(await minutes()).toEqual(new Map());
    expect(await cards()).toEqual(new Map([['👅 Languages', 100]]));
    await setAnkiDailyGoal(db, '👅 Languages', 20, 'minutes', NOW);
    await setAnkiDailyGoal(db, '👅 Languages', undefined, 'cards', NOW);
    expect(await minutes()).toEqual(new Map());
    expect(await cards()).toEqual(new Map());
    // Minutes are held to a day's worth, not to Anki's card limit.
    await expect(setAnkiDailyGoal(db, '🧠 Trivia', MAX_DAILY_MINUTES + 1, 'minutes', NOW)).rejects.toThrow(RangeError);
    await expect(setAnkiDailyGoal(db, '🧠 Trivia', MAX_DAILY_GOAL, 'minutes', NOW)).rejects.toThrow(RangeError);
    db.close();
  });

  it('says when Anki has no such deck, and refuses a goal out of range', async () => {
    const db = await kept();
    expect(await setAnkiDailyGoal(db, 'Nope', 5, 'cards', NOW)).toBe(false);
    for (const bad of [0, 1.5, MAX_DAILY_GOAL + 1]) await expect(setAnkiDailyGoal(db, '🧠 Trivia', bad, 'cards', NOW)).rejects.toThrow(RangeError);
    db.close();
  });
});

describe('a goal held to the average in the settings', () => {
  const anki = new Set(['Polski', 'Deutsch']);

  it('reads the mark from the collection for a deck that has a goal, and from nowhere else', () => {
    const local = new Map([['Polski', { dailyGoal: 20, goalFit: 'average' as const }], ['Mine', { dailyGoal: 20, goalFit: 'average' as const }]]);
    const settings = withCollectionGoals(local, new Map([['Polski', 80], ['Deutsch', 40]]), new Map(), new Set(['Deutsch']), new Map(), anki);
    expect(settings.get('Deutsch')?.goalFit).toBe('average');
    // Unmarked on another device, so this phone's copy goes; a deck Anki doesn't have keeps the phone's.
    expect(settings.get('Polski')?.goalFit).toBeUndefined();
    expect(settings.get('Mine')?.goalFit).toBe('average');
    // A mark with no goal behind it (the goal was turned off elsewhere) is not an average goal.
    expect(withCollectionGoals(new Map(), new Map(), new Map(), new Set(['Polski']), new Map(), anki).get('Polski')?.goalFit).toBeUndefined();
  });

  it('keeps the mark in a value of its own that an older reader never takes for a goal, and reads only a 1', async () => {
    const db = await kept();
    const marked = async () => dailyGoalAverageDecks(DECKS, (await db.first<{ val: Uint8Array }>(keptSql('main').dailyGoalAverage))?.val);
    expect(await setAnkiGoalAverage(db, '👅 Languages', true, NOW)).toBe(true);
    expect(await marked()).toEqual(new Set(['👅 Languages']));
    expect((await db.first<{ usn: number }>('SELECT usn FROM config WHERE KEY = ?', DAILY_GOAL_AVERAGE_KEY))!.usn).toBe(-1);
    // Neither goal value is touched by it.
    expect(dailyGoalsByName(DECKS, (await db.first<{ val: Uint8Array }>(keptSql('main').dailyGoals))?.val)).toEqual(new Map());
    await setAnkiGoalAverage(db, '👅 Languages', false, NOW);
    expect(await marked()).toEqual(new Set());
    expect(await setAnkiGoalAverage(db, 'Nope', true, NOW)).toBe(false);
    expect(dailyGoalAverageDecks(DECKS, `{"${LANGUAGES}": 2, "${TRIVIA}": 0}`)).toEqual(new Set());
    db.close();
  });
});
