import { describe, expect, it } from 'vitest';
import { deckCount, moveRescheduleQuestion, presetNameProblem, presetShareLine, removeQuestion } from '../../src/core/presetNames';

const PRESETS = [{ id: 1, name: 'Default' }, { id: 2, name: 'Thai' }];

describe('preset names', () => {
  it('refuses an empty name and one another preset has, ignoring case and spaces', () => {
    expect(presetNameProblem('  ', PRESETS)).toBe('Enter a name for the preset.');
    expect(presetNameProblem(' thai ', PRESETS)).toBe('A preset called "Thai" already exists.');
    expect(presetNameProblem('THAI', PRESETS, 2)).toBeUndefined();
    expect(presetNameProblem('Polski', PRESETS)).toBeUndefined();
  });

  it('counts decks and says who a change reaches', () => {
    expect([0, 1, 3].map(deckCount)).toEqual(['No decks', '1 deck', '3 decks']);
    expect(presetShareLine(1)).toBe('Only this deck uses it.');
    expect(presetShareLine(3)).toBe('Used by 3 decks, including this one. Changes here apply to all of them.');
  });

  it('says what Remove and a move to another preset will do', () => {
    expect(removeQuestion('Thai', 2).message).toMatch(/^Its 2 decks will use Default\. .*can't be undone\.$/);
    expect(removeQuestion('Thai', 0).message).toMatch(/^Your other devices/);
    expect(moveRescheduleQuestion(1).title).toBe('Reschedule 1 card?');
    expect(moveRescheduleQuestion(4).message).toContain('their due dates');
  });
});
