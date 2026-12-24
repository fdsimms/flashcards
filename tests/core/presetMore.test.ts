import { describe, expect, it } from 'vitest';
import { easyDaysOf, groupSummary, moreChanges, moreTexts, ownForm, parseMoreTexts, parseOwnForm, PRESET_GROUPS, secondsIn, type PresetMore } from '../../src/core/presetMore';

const MORE: PresetMore = {
  buryNew: false, buryReviews: false, buryInterdayLearning: false, leechThreshold: 8, leechAction: 1,
  easyDays: [1, 1, 1, 1, 1, 1, 1], autoplay: true, replayQuestion: true, maxAnswerSecs: 60, showTimer: false, stopTimerOnAnswer: false,
  questionSecs: 0, answerSecs: 0, questionAction: 0, answerAction: 0, waitForAudio: true,
  newGatherPriority: 0, newSortOrder: 0, newMix: 0, interdayLearningMix: 0, reviewOrder: 0,
};
const OPTIONS = { newPerDay: 20, reviewsPerDay: 1500, learnSteps: [1, 10], relearnSteps: [10], maxInterval: 36500, desiredRetention: 0.9 };

describe("Anki options' groups", () => {
  it('lists every group once, in Anki order', () => {
    expect(PRESET_GROUPS.map((g) => g.id)).toEqual(['limits', 'thisDeck', 'steps', 'scheduling', 'burying', 'leeches', 'easyDays', 'audio', 'autoAdvance', 'order']);
  });

  it("says what each group is set to on the list", () => {
    const at = (group: Parameters<typeof groupSummary>[0], more: Partial<PresetMore> = {}, own = {}) => groupSummary(group, { options: OPTIONS, more: { ...MORE, ...more }, own });
    expect(at('limits')).toBe('20 new, 1,500 reviews');
    expect(at('thisDeck')).toBe('None');
    expect(at('thisDeck', {}, { newLimit: 3, reviewToday: 40 })).toBe('3 new, 40 reviews today');
    expect(at('steps')).toBe('Learning steps: 1m 10m\nRelearning steps: 10m');
    expect(groupSummary('steps', { options: { ...OPTIONS, learnSteps: [], relearnSteps: [] }, more: MORE, own: {} })).toBe('No learning steps\nNo relearning steps');
    expect(at('scheduling')).toBe('0.90 retention, up to 36,500 days');
    expect(at('burying')).toBe('None');
    expect(at('burying', { buryNew: true, buryInterdayLearning: true })).toBe('New siblings, Interday learning');
    expect(at('leeches')).toBe('8 lapses, tag only');
    expect(at('easyDays')).toBe('Every day normal');
    expect(at('easyDays', { easyDays: [1, 1, 1, 1, 1, 0.5, 0] })).toBe('Sat reduced, Sun minimum');
    expect(at('audio', { showTimer: true })).toBe('Plays on its own, timer shown');
    expect(at('autoAdvance')).toBe('No times set');
    expect(at('autoAdvance', { questionSecs: 4.5, answerSecs: 3 })).toBe('4.5s question, 3s answer');
    expect(at('order', { reviewOrder: 11 })).toBe('Deck, descending retrievability');
  });

  it('reads easy days as Anki stores them, missing ones as normal', () => {
    expect(easyDaysOf(undefined)).toEqual([1, 1, 1, 1, 1, 1, 1]);
    expect(easyDaysOf([1, 0.5, 0, 0.9, 0.3, 0.1])).toEqual([1, 0.5, 0, 1, 0.5, 0, 1]);
  });
});

describe('typed options', () => {
  it('reads seconds as Anki allows them, to a tenth', () => {
    expect(secondsIn('4.55')).toBe(4.6);
    expect(secondsIn('0')).toBe(0);
    for (const bad of ['', '-1', 'x', '3601']) expect(typeof secondsIn(bad)).toBe('string');
  });

  it('takes the typed fields into the options, or says what is wrong with each', () => {
    const texts = { ...moreTexts(MORE), leechThreshold: '5', questionSecs: '2.5' };
    expect(parseMoreTexts(MORE, texts)).toEqual({ more: { ...MORE, leechThreshold: 5, questionSecs: 2.5 } });
    const bad = parseMoreTexts(MORE, { ...texts, leechThreshold: '0', maxAnswerSecs: '10' });
    expect(Object.keys('errors' in bad ? bad.errors : {})).toEqual(['leechThreshold', 'maxAnswerSecs']);
  });

  it('writes only what changed', () => {
    expect(moreChanges(MORE, { ...MORE })).toEqual({});
    expect(moreChanges(MORE, { ...MORE, buryNew: true, easyDays: [1, 1, 1, 1, 1, 0.5, 1] })).toEqual({ buryNew: true, easyDays: [1, 1, 1, 1, 1, 0.5, 1] });
  });
});

describe('This deck only', () => {
  it('sets what was typed, takes off what was emptied, and leaves the rest', () => {
    const own = { newLimit: 3, reviewToday: 40 };
    expect(ownForm(own)).toEqual({ newLimit: '3', reviewLimit: '', desiredRetention: '', newToday: '', reviewToday: '40' });
    expect(parseOwnForm(own, { newLimit: '3', reviewLimit: '50', desiredRetention: '85%', newToday: '', reviewToday: ' ' })).toEqual({ change: { reviewLimit: 50, desiredRetention: 0.85, reviewToday: null } });
    // A retention shown rounded to two places isn't a change.
    expect(parseOwnForm({ desiredRetention: 0.8512 }, ownForm({ desiredRetention: 0.8512 }))).toEqual({ change: {} });
    expect(parseOwnForm(own, ownForm(own))).toEqual({ change: {} });
  });

  it('refuses a limit that is not a whole number from 0, and a retention out of range', () => {
    const r = parseOwnForm({}, { newLimit: '-1', reviewLimit: '2.5', desiredRetention: '0.5', newToday: '0', reviewToday: '' });
    expect('errors' in r && Object.keys(r.errors)).toEqual(['newLimit', 'reviewLimit', 'desiredRetention']);
  });
});
