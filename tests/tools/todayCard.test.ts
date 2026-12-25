import { describe, expect, it } from 'vitest';
import type { PlanItem } from '../../src/tools/plan';
import { itemKey, itemName, itemRows, nextToDo, pickOf, planLine, todayCard, type WaitingDeck } from '../../src/tools/todayCard';

const item = (kind: PlanItem['kind'], over: Partial<PlanItem> = {}): PlanItem => ({ kind, title: kind, detail: '', minutes: 5, ...over });
const plan = (items: PlanItem[], over: Partial<{ on: boolean; testLocked: boolean }> = {}) => ({ on: true, testLocked: false, items, ...over });
const deck = (name: string, due: number, fresh = 0): WaitingDeck => ({ deck: name, name, due, fresh });

describe('the card on top on Today', () => {
  it('is the first item left to do', () => {
    const items = [item('reviews', { done: true }), item('new'), item('read')];
    expect(todayCard(plan(items), undefined, [deck('Trivia', 75, 6)])).toEqual({ kind: 'item', item: items[1] });
  });

  it('is what is waiting when the plan is off', () => {
    expect(todayCard(plan([item('reviews')], { on: false }), undefined, [deck('Trivia', 75, 6)])).toEqual({ kind: 'counts' });
  });

  it('is the first deck with cards waiting once the plan is done, or has nothing in it', () => {
    const decks = [deck('Languages', 0), deck('Trivia', 75, 6), deck('Music', 8, 5)];
    expect(todayCard(plan([item('reviews', { done: true })]), undefined, decks)).toEqual({ kind: 'deck', deck: decks[1] });
    expect(todayCard(plan([]), undefined, decks)).toEqual({ kind: 'deck', deck: decks[1] });
    expect(todayCard(plan([]), undefined, [deck('Polski', 0, 3)])).toEqual({ kind: 'deck', deck: deck('Polski', 0, 3) });
  });

  it('is what is waiting, which is nothing, when the plan is done and so is every deck', () => {
    expect(todayCard(plan([item('reviews', { done: true })]), undefined, [])).toEqual({ kind: 'counts' });
    expect(todayCard(plan([]), undefined, [deck('Trivia', 0)])).toEqual({ kind: 'counts' });
  });

  it('is an item picked from the row, done or not', () => {
    const items = [item('reviews', { done: true }), item('new'), item('read')];
    expect(todayCard(plan(items), { key: itemKey(items[2]), done: false }, [])).toEqual({ kind: 'item', item: items[2] });
    expect(todayCard(plan(items), { key: itemKey(items[0]), done: true }, [])).toEqual({ kind: 'item', item: items[0] });
  });

  it('moves on once the picked item has been done, or has left the plan', () => {
    const items = [item('reviews'), item('new'), item('read', { done: true })];
    expect(todayCard(plan(items), { key: itemKey(items[2]), done: false }, [])).toEqual({ kind: 'item', item: items[0] });
    expect(todayCard(plan(items), { key: 'write|', done: false }, [])).toEqual({ kind: 'item', item: items[0] });
  });

  it('goes back to what is next when the item on it is tapped again', () => {
    const watch = item('watch', { done: true });
    const decks = [deck('Trivia', 75, 6)];
    const picked = pickOf(watch, undefined);
    expect(todayCard(plan([watch]), picked, decks)).toEqual({ kind: 'item', item: watch });
    expect(pickOf(watch, itemKey(watch))).toBeUndefined();
    expect(todayCard(plan([watch]), pickOf(watch, itemKey(watch)), decks)).toEqual({ kind: 'deck', deck: decks[0] });
  });

  it('passes over a weekly test that is still locked, without calling the plan done', () => {
    const items = [item('reviews', { done: true }), item('test'), item('read')];
    expect(nextToDo(items, true)).toBe(items[2]);
    expect(nextToDo(items, false)).toBe(items[1]);
    expect(todayCard(plan(items.slice(0, 2), { testLocked: true }), undefined, [deck('Trivia', 75, 6)])).toEqual({ kind: 'counts' });
  });
});

describe('the line over the row of items', () => {
  const line = (items: PlanItem[], doneMinutes: number, languageName = 'Thai') =>
    planLine({ items, doneMinutes, planned: items.reduce((sum, i) => sum + i.minutes, 0), languageName });

  it('says how many minutes are done until all of it is', () => {
    expect(line([item('reviews', { done: true }), item('new')], 5)).toEqual({ text: '5 of 10 min', done: false });
    expect(line([item('watch', { done: true, minutes: 117 })], 117)).toEqual({ text: 'Thai plan done', detail: '117 min', done: true });
  });

  it('says when there is nothing in it', () => {
    expect(line([], 0)).toEqual({ text: 'Nothing to do in Thai today', done: false });
  });

  it('names no language when only an easy text in a maintained one is planned', () => {
    expect(line([item('ear', { language: 'pl', done: true })], 5, '')).toEqual({ text: 'Plan done', detail: '5 min', done: true });
    expect(line([], 0, '')).toEqual({ text: 'Nothing to do today', done: false });
  });
});

describe('the row of items', () => {
  it('tells two easy texts apart by language', () => {
    expect(itemKey(item('ear', { language: 'pl' }))).not.toBe(itemKey(item('ear', { language: 'ru' })));
  });

  it('calls a podcast something to listen to', () => {
    expect(itemName(item('watch', { title: 'Watch: Street food' }))).toBe('Watch');
    expect(itemName(item('watch', { title: 'Listen: Street food' }))).toBe('Listen');
    expect(itemName(item('new', { title: 'New words' }))).toBe('New');
  });

  it('stays in one row up to six, then splits evenly', () => {
    expect(itemRows([1, 2, 3, 4, 5, 6], 1)).toEqual([[1, 2, 3, 4, 5, 6]]);
    expect(itemRows([1, 2, 3, 4, 5, 6, 7], 1)).toEqual([[1, 2, 3, 4], [5, 6, 7]]);
    expect(itemRows([], 1)).toEqual([]);
  });

  it('holds fewer in a row as the text grows', () => {
    expect(itemRows([1, 2, 3, 4, 5, 6], 2)).toEqual([[1, 2, 3], [4, 5, 6]]);
    expect(itemRows([1, 2, 3, 4], 3.5)).toEqual([[1, 2], [3, 4]]);
  });
});
