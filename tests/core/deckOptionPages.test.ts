import { describe, expect, it } from 'vitest';
import { DECK_OPTION_PAGES, deckOptionPage, fontsValue, gateValue, goalValue, onOff } from '../../src/core/deckOptionPages';
import { CYCLE_FONTS } from '../../src/core/fonts';

describe('deckOptionPage', () => {
  it('names a page it knows', () => {
    for (const page of Object.keys(DECK_OPTION_PAGES)) expect(deckOptionPage(page)).toBe(page);
  });
  it('is the row page for nothing, a list, or a name it does not know', () => {
    expect(deckOptionPage(undefined)).toBeUndefined();
    expect(deckOptionPage(['goal'])).toBeUndefined();
    expect(deckOptionPage('toString')).toBeUndefined();
    expect(deckOptionPage('limits')).toBeUndefined();
  });
});

describe('goalValue', () => {
  it('is Off with no goal', () => expect(goalValue({})).toBe('Off'));
  it('counts cards', () => {
    expect(goalValue({ dailyGoal: 120 })).toBe('120 cards a day');
    expect(goalValue({ dailyGoal: 1 })).toBe('1 card a day');
  });
  it('counts minutes', () => expect(goalValue({ dailyGoal: 20, goalUnit: 'minutes' })).toBe('20 min a day'));
  it('is Shared in the daily time budget, whatever goal is kept', () => expect(goalValue({ budgetWeight: 2, dailyGoal: 50 })).toBe('Shared'));
});

describe('gateValue', () => {
  it('is Off with no cap, else the cap', () => {
    expect(gateValue({})).toBe('Off');
    expect(gateValue({ gateCap: 40 })).toBe('40');
  });
});

describe('fontsValue', () => {
  it('says which way the fonts are chosen', () => {
    expect(fontsValue([])).toBe('App font');
    expect(fontsValue([CYCLE_FONTS[0]])).toBe('Deck font');
    expect(fontsValue([CYCLE_FONTS[0], CYCLE_FONTS[1]])).toBe('Randomize');
  });
});

it('onOff', () => {
  expect(onOff(true)).toBe('On');
  expect(onOff(false)).toBe('Off');
});
