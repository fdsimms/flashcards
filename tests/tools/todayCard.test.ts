import { describe, expect, it } from 'vitest';
import type { PlanItem } from '../../src/tools/plan';
import { itemKey, itemName, itemRows, nextToDo, pickOf, todayCard } from '../../src/tools/todayCard';

const item = (kind: PlanItem['kind'], over: Partial<PlanItem> = {}): PlanItem => ({ kind, title: kind, detail: '', minutes: 5, ...over });
const plan = (items: PlanItem[], over: Partial<{ on: boolean; testLocked: boolean }> = {}) => ({ on: true, testLocked: false, items, ...over });

describe('the card on top on Today', () => {
  it('is the first item left to do', () => {
    const items = [item('reviews', { done: true }), item('new'), item('read')];
    expect(todayCard(plan(items))).toEqual({ kind: 'item', item: items[1] });
  });

  it('is what is waiting when the plan is off', () => {
    expect(todayCard(plan([item('reviews')], { on: false }))).toEqual({ kind: 'counts' });
  });

  it('says the plan is done, or has nothing in it', () => {
    expect(todayCard(plan([item('reviews', { done: true })]))).toEqual({ kind: 'counts', plan: 'done' });
    expect(todayCard(plan([]))).toEqual({ kind: 'counts', plan: 'empty' });
  });

  it('is an item picked from the row, done or not', () => {
    const items = [item('reviews', { done: true }), item('new'), item('read')];
    expect(todayCard(plan(items), pickOf(items[2]))).toEqual({ kind: 'item', item: items[2] });
    expect(todayCard(plan(items), pickOf(items[0]))).toEqual({ kind: 'item', item: items[0] });
  });

  it('moves on once the picked item has been done, or has left the plan', () => {
    const items = [item('reviews'), item('new'), item('read', { done: true })];
    expect(todayCard(plan(items), { ...pickOf(items[2]), done: false })).toEqual({ kind: 'item', item: items[0] });
    expect(todayCard(plan(items), pickOf(item('write')))).toEqual({ kind: 'item', item: items[0] });
  });

  it('stays on what a picked item was swapped for', () => {
    const picked = pickOf(item('watch'));
    const items = [item('reviews'), item('read', { chosen: 5 })];
    expect(todayCard(plan(items), picked)).toEqual({ kind: 'item', item: items[1] });
  });

  it('passes over what was skipped, unless it is picked to put it back', () => {
    const read = item('read');
    const skipped = item('read', { skipped: true });
    const items = [item('reviews', { done: true }), skipped, item('drill')];
    expect(todayCard(plan(items))).toEqual({ kind: 'item', item: items[2] });
    // Skipped while it was the one picked: the next one comes up.
    expect(todayCard(plan(items), pickOf(read))).toEqual({ kind: 'item', item: items[2] });
    expect(todayCard(plan(items), pickOf(skipped))).toEqual({ kind: 'item', item: skipped });
    // Put back, it's still the one on the card.
    expect(todayCard(plan([items[0], read, items[2]]), pickOf(skipped))).toEqual({ kind: 'item', item: read });
  });

  it('is done once everything not skipped is, but not with all of it skipped', () => {
    const skipped = item('read', { skipped: true });
    expect(todayCard(plan([item('reviews', { done: true }), skipped]))).toEqual({ kind: 'counts', plan: 'done' });
    expect(todayCard(plan([skipped]))).toEqual({ kind: 'counts' });
  });

  it('passes over a weekly test that is still locked, without calling the plan done', () => {
    const items = [item('reviews', { done: true }), item('test'), item('read')];
    expect(nextToDo(items, true)).toBe(items[2]);
    expect(nextToDo(items, false)).toBe(items[1]);
    expect(todayCard(plan(items.slice(0, 2), { testLocked: true }))).toEqual({ kind: 'counts' });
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
