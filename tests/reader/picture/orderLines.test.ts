import { describe, expect, it } from 'vitest';
import type { Language } from '../../../src/reader/api';
import { FRIENDS } from '../../../src/reader/justTalk';
import { checkLine, foodLines } from '../../../src/reader/picture/orderLines';
import { newTab, type Tab } from '../../../src/reader/picture/orders';
import { makeStranger } from '../../../src/reader/picture/strangers';

const TAB = newTab(makeStranger('th'));
const WRONG: Tab = { ...TAB, items: [{ id: 'fish', count: 1 }], dishes: [{ id: 'salad', asked: 'fish' }] };
const said = (...of: Parameters<typeof foodLines>) => foodLines(...of).map((l) => l.line);

describe('what to say about the food', () => {
  it('is how to order it and how to ask what it’s called, on the menu', () => {
    expect(foodLines('th', 'fish', TAB, 'menu', 'khrap')).toEqual([{ line: 'ขออันนี้ครับ', english: "I'll have this, please." }, { line: 'อันนี้เรียกว่าอะไรครับ', english: "What's this called?" }]);
    expect(said('th', 'fish', TAB, 'menu', 'kha')).toEqual(['ขออันนี้ค่ะ', 'อันนี้เรียกว่าอะไรคะ']);
  });

  it('is that it isn’t what they ordered, only for a dish that isn’t', () => {
    expect(said('en', 'salad', WRONG, 'table', 'khrap')).toEqual(["This isn't what I ordered.", "What's this called?", 'Could we get the check, please?']);
    expect(said('en', 'salad', { ...WRONG, dishes: [{ id: 'salad', asked: 'salad' }] }, 'table', 'khrap')).toEqual(["What's this called?", 'Could we get the check, please?']);
    expect(said('en', 'salad', { ...WRONG, billed: true, dishes: [{ id: 'salad', asked: 'salad' }] }, 'table', 'khrap')).toEqual(["What's this called?"]);
  });

  it('is there in every language, with nothing that says a man or a woman says it', () => {
    for (const language of Object.keys(FRIENDS) as Language[]) {
      const all = [...foodLines(language, 'fish', TAB, 'menu', 'kha'), ...foodLines(language, 'salad', WRONG, 'table', 'kha'), checkLine(language, 'kha')];
      for (const { line, english } of all) expect(line.trim() && english.trim() && !/undefined|[!]/.test(line), line).toBeTruthy();
      expect(new Set(all.map((l) => l.line)).size).toBe(4);
      expect(all.map((l) => l.line).join(' ')).not.toMatch(/заказывал|zamawiał/);
    }
  });
});
