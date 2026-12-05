import { copyFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { keptSql } from '../../src/anki/attachedSql';
import { budgetFromConfig, changeAnkiTimeBudget, TIME_BUDGET_KEY, timeBudgetByName, withCollectionBudget } from '../../src/anki/timeBudget';
import { MAX_BUDGET_MINUTES, MAX_BUDGET_WEIGHT, type TimeBudget } from '../../src/core/timeBudget';
import { nodeSyncDb } from '../support/syncDb';

const FIXTURE = join(__dirname, '..', 'fixtures', 'anki', 'collection.anki2');
const NOW = new Date(2026, 10, 11, 12);
const LANGUAGES = 1794408857989;
const TRIVIA = 1794408857991;
const DECKS = [{ id: LANGUAGES, name: '👅 Languages' }, { id: TRIVIA, name: '🧠 Trivia' }];

async function kept() {
  const dir = mkdtempSync(join(tmpdir(), 'budget-'));
  copyFileSync(FIXTURE, join(dir, 'collection.anki2'));
  return nodeSyncDb(join(dir, 'collection.anki2'));
}

describe('reading the budget in a config value', () => {
  it('names each deck the collection has with its weight, and drops what a weight can’t be', () => {
    const b = timeBudgetByName(DECKS, `{"minutes": 45, "decks": {"${LANGUAGES}": 2, "${TRIVIA}": 0, "99": 4}}`);
    expect(b).toEqual({ minutes: 45, decks: new Map([['👅 Languages', 2]]) });
    expect(timeBudgetByName(DECKS, `{"minutes": 45, "decks": {"${LANGUAGES}": 2.5, "${TRIVIA}": ${MAX_BUDGET_WEIGHT + 1}}}`)?.decks.size).toBe(0);
  });

  it('is no budget when the total isn’t one, or the value isn’t a budget at all', () => {
    for (const bad of [undefined, null, '', 'nope', '[1]', '{"decks": {}}', '{"minutes": 0}', `{"minutes": ${MAX_BUDGET_MINUTES + 1}}`, '{"minutes": 4.5}', '{"minutes": "45"}']) {
      expect(budgetFromConfig(bad)).toBeUndefined();
    }
    // A budget with no decks is still a budget: the total is on.
    expect(budgetFromConfig('{"minutes": 30}')).toEqual({ minutes: 30, decks: new Map() });
  });
});

describe('the budget in the settings', () => {
  const anki = new Set(['Polski', 'Deutsch']);

  it('gives a deck Anki has its weight from the collection, and takes a goal of its own off it', () => {
    const local = new Map([['Polski', { dailyGoal: 40, goalUnit: 'minutes' as const }], ['Deutsch', { gateCap: 5 }], ['Mine', { dailyGoal: 30 }]]);
    const budget: TimeBudget = { minutes: 45, decks: new Map([['Polski', 4]]) };
    const settings = withCollectionBudget(local, budget, anki);
    expect(settings.get('Polski')).toMatchObject({ budgetWeight: 4, dailyGoal: undefined, goalUnit: undefined });
    expect(settings.get('Deutsch')).toEqual({ gateCap: 5 });
    expect(settings.get('Mine')).toEqual({ dailyGoal: 30 });
    expect(local.get('Polski')).toEqual({ dailyGoal: 40, goalUnit: 'minutes' });
  });

  it('has no weight for a deck Anki has that isn’t in the budget, or when there is no budget, whatever the phone kept', () => {
    const local = new Map([['Polski', { budgetWeight: 2 }], ['Mine', { budgetWeight: 2 }]]);
    expect(withCollectionBudget(local, undefined, anki).get('Polski')?.budgetWeight).toBeUndefined();
    expect(withCollectionBudget(local, { minutes: 30, decks: new Map() }, anki).get('Polski')?.budgetWeight).toBeUndefined();
    // A deck Anki doesn't have keeps the phone's.
    expect(withCollectionBudget(local, undefined, anki).get('Mine')?.budgetWeight).toBe(2);
  });
});

describe('the budget in the kept collection', () => {
  const read = async (db: Awaited<ReturnType<typeof kept>>) => timeBudgetByName(DECKS, (await db.first<{ val: Uint8Array }>(keptSql('main').timeBudget))?.val);

  it('is written as a config row a sync will send, and read back by deck name', async () => {
    const db = await kept();
    const written = await changeAnkiTimeBudget(db, () => ({ minutes: 45, decks: new Map([['👅 Languages', 4], ['🧠 Trivia', 1]]) }), NOW);
    expect(written).toEqual({ minutes: 45, decks: new Map([['👅 Languages', 4], ['🧠 Trivia', 1]]) });
    expect(await read(db)).toEqual(written);
    expect((await db.first<{ usn: number }>('SELECT usn FROM config WHERE KEY = ?', TIME_BUDGET_KEY))!.usn).toBe(-1);
    db.close();
  });

  it('changes what is there rather than replacing it: a weight changes beside the total and the other decks', async () => {
    const db = await kept();
    await changeAnkiTimeBudget(db, () => ({ minutes: 45, decks: new Map([['👅 Languages', 2]]) }), NOW);
    await changeAnkiTimeBudget(db, (cur) => ({ minutes: cur!.minutes, decks: new Map([...cur!.decks, ['🧠 Trivia', 1]]) }), NOW);
    await changeAnkiTimeBudget(db, (cur) => ({ ...cur!, minutes: 60 }), NOW);
    expect(await read(db)).toEqual({ minutes: 60, decks: new Map([['👅 Languages', 2], ['🧠 Trivia', 1]]) });
    db.close();
  });

  it('is removed with undefined, and starts from nothing when there is none', async () => {
    const db = await kept();
    let seen: TimeBudget | undefined | 'unset' = 'unset';
    await changeAnkiTimeBudget(db, (cur) => { seen = cur; return { minutes: 30, decks: new Map() }; }, NOW);
    expect(seen).toBeUndefined();
    expect(await read(db)).toEqual({ minutes: 30, decks: new Map() });
    expect(await changeAnkiTimeBudget(db, () => undefined, NOW)).toBeUndefined();
    expect(await read(db)).toBeUndefined();
    expect(await db.first('SELECT 1 FROM config WHERE KEY = ?', TIME_BUDGET_KEY)).toBeNull();
    db.close();
  });

  it('leaves out a deck Anki doesn’t have, and refuses a total or a weight out of range before writing anything', async () => {
    const db = await kept();
    await changeAnkiTimeBudget(db, () => ({ minutes: 45, decks: new Map([['Nope', 2], ['🧠 Trivia', 2]]) }), NOW);
    expect(await read(db)).toEqual({ minutes: 45, decks: new Map([['🧠 Trivia', 2]]) });
    for (const minutes of [0, 1.5, MAX_BUDGET_MINUTES + 1]) {
      await expect(changeAnkiTimeBudget(db, () => ({ minutes, decks: new Map() }), NOW)).rejects.toThrow(RangeError);
    }
    for (const weight of [0, 2.5, MAX_BUDGET_WEIGHT + 1]) {
      await expect(changeAnkiTimeBudget(db, () => ({ minutes: 45, decks: new Map([['🧠 Trivia', weight]]) }), NOW)).rejects.toThrow(RangeError);
    }
    expect(await read(db)).toEqual({ minutes: 45, decks: new Map([['🧠 Trivia', 2]]) });
    db.close();
  });
});

describe('what the budget holds to in the kept collection', () => {
  const read = async (db: Awaited<ReturnType<typeof kept>>) => timeBudgetByName(DECKS, (await db.first<{ val: Uint8Array }>(keptSql('main').timeBudget))?.val);

  it('is written beside the total only for the average, and read back', async () => {
    const db = await kept();
    await changeAnkiTimeBudget(db, () => ({ minutes: 45, decks: new Map([['👅 Languages', 2]]), fit: 'average' }), NOW);
    expect(await read(db)).toEqual({ minutes: 45, decks: new Map([['👅 Languages', 2]]), fit: 'average' });
    const raw = await db.first<{ val: Uint8Array }>('SELECT val FROM config WHERE KEY = ?', TIME_BUDGET_KEY);
    expect(JSON.parse(new TextDecoder().decode(raw!.val))).toMatchObject({ minutes: 45, fit: 'average' });
    // Back to every day: the key is left out, which is what an older app writes.
    await changeAnkiTimeBudget(db, (cur) => ({ minutes: cur!.minutes, decks: cur!.decks }), NOW);
    expect(await read(db)).toEqual({ minutes: 45, decks: new Map([['👅 Languages', 2]]) });
    const again = await db.first<{ val: Uint8Array }>('SELECT val FROM config WHERE KEY = ?', TIME_BUDGET_KEY);
    expect(JSON.parse(new TextDecoder().decode(again!.val))).not.toHaveProperty('fit');
    db.close();
  });

  it('reads only "average" as the average', () => {
    const val = (fit: unknown) => JSON.stringify({ minutes: 45, decks: {}, fit });
    expect(budgetFromConfig(val('average'))?.fit).toBe('average');
    for (const bad of ['ceiling', 'every_day', 1, null, true]) expect(budgetFromConfig(val(bad))?.fit).toBeUndefined();
  });
});
