import { describe, expect, it } from 'vitest';
import type { SubdeckLimitHold } from '../../src/core/dailyGoal';
import { subdeckLimitWords } from '../../src/core/subdeckLimits';

const hold = (decks: [string, number][], raiseTo = 20): SubdeckLimitHold => ({ decks: decks.map(([deck, limit]) => ({ deck: `Languages::Polski::${deck}`, limit })), raiseTo });
const words = (h: SubdeckLimitHold, over: Partial<Parameters<typeof subdeckLimitWords>[2]> = {}) => subdeckLimitWords(h, 'Languages::Polski', { unit: 'minutes', budget: false, ...over });

describe('subdeckLimitWords', () => {
  it('names the tiers, what each allows, and what the button raises them to', () => {
    expect(words(hold([['Tier 1', 1], ['Tier 2', 1], ['Tier 3', 1]]))).toEqual({
      message: "This deck's tier limits are holding new cards back. Tier 1, Tier 2 and Tier 3 each allow 1 new card a day, and this goal has time for more.",
      button: 'Raise the tier limits to 20',
    });
  });
  it('says one deck on its own, and subdecks that are not all tiers', () => {
    expect(words(hold([['Tier 1', 2]]))).toEqual({
      message: "This deck's Tier 1 limit is holding new cards back. Tier 1 allows 2 new cards a day, and this goal has time for more.",
      button: 'Raise the Tier 1 limit to 20',
    });
    expect(words(hold([['Skills', 5], ['Tier 1', 1]]))).toEqual({
      message: "This deck's subdeck limits are holding new cards back. Skills and Tier 1 each allow 1 to 5 new cards a day, and this goal has time for more.",
      button: 'Raise the subdeck limits to 20',
    });
  });
  it('counts the rest of a long list', () => {
    const six = Array.from({ length: 6 }, (_, i): [string, number] => [`Tier ${i + 1}`, 1]);
    expect(words(hold(six)).message).toContain('Tier 1, Tier 2, Tier 3 and 3 more each allow');
    expect(words(hold(six.slice(0, 4))).message).toContain('Tier 1, Tier 2, Tier 3 and Tier 4 each allow');
  });
  it('tells two decks with the same last name apart by the deck above', () => {
    expect(words(hold([['Nouns::Tier 1', 1], ['Verbs::Tier 1', 1]])).message).toContain('Nouns / Tier 1 and Verbs / Tier 1 each allow');
  });
  it('says what a goal in cards and the time budget have for more', () => {
    expect(words(hold([['Tier 1', 1]]), { unit: 'cards' }).message).toContain('and this goal has room for more.');
    expect(words(hold([['Tier 1', 1]]), { budget: true }).message).toContain('and the budget has time for more.');
  });
});
