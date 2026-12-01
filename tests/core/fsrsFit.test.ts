import { describe, expect, it } from 'vitest';
import { changeToGoBackFrom, chosenLabel, decksPhrase, fitVerdict, fromReviews, logLoss, nothingToApply, parseFsrsAuto, proposalsReady, rescheduleChoice, rmse, sameWeights, serverDate, weightsLabel, weightsText, type OptimizeResult } from '../../src/core/fsrsFit';

const RESULT: OptimizeResult = {
  preset: 'Languages', preset_id: 1, decks_sharing_it: ['Languages'], reviews_used: 3412,
  current_params: [1], new_params: [2], changed: true, current_fit: { log_loss: 0.3123, rmse: 4.12 }, new_fit: { log_loss: 0.297, rmse: 3.2 },
};

describe("what Optimize and Evaluate show", () => {
  it('names the weights, the fit and the history', () => {
    expect(weightsLabel([])).toBe("Anki's defaults");
    expect(weightsLabel(new Array(21).fill(1))).toBe('Optimized, 21');
    expect([logLoss(RESULT.current_fit!), rmse(RESULT.current_fit!)]).toEqual(['0.312', '4.1%']);
    expect(fromReviews(3412, ['Languages', 'Polski', 'Polski::Verbs'])).toBe('From 3,412 reviews of Languages, Polski and Polski::Verbs.');
    expect(fromReviews(1, ['Thai'])).toBe('From 1 review of Thai.');
  });

  it("says why there's nothing to apply when Anki kept the weights", () => {
    expect(nothingToApply(RESULT)).toBeUndefined();
    expect(nothingToApply({ ...RESULT, changed: false, reviews_used: 412 })).toContain('412 reviews are too few');
    expect(nothingToApply({ ...RESULT, changed: false })).toContain("couldn't find better ones");
  });
});

describe("what the server's monthly check keeps", () => {
  const ready = { ...RESULT, preset_id: 7, current_params: [0.4, 1.2], new_params: [0.5, 1.1], found_at: 1_800_000_000 };
  const last = { previous: [], params: [0.4, 1.2], at: 1_799_000_000 };
  const text = JSON.stringify({ 7: { checked_at: 1_800_000_000, reviews: 3412, ready, last }, 8: { checked_at: 1 }, x: { ready }, 9: 'no' });

  it('reads new weights and the last change by preset, and drops what is neither', () => {
    const auto = parseFsrsAuto(text);
    expect([...auto.keys()]).toEqual([7]);
    expect(auto.get(7)).toEqual({ ready, last });
    expect(parseFsrsAuto(null).size + parseFsrsAuto('not json').size + parseFsrsAuto('[1]').size).toBe(0);
    // New weights with something missing (no fit to compare) aren't offered; the last change still is.
    const broken = parseFsrsAuto(JSON.stringify({ 7: { ready: { ...ready, new_fit: null }, last } }));
    expect(broken.get(7)).toEqual({ last });
  });

  it('offers new weights only against the weights the preset still has', () => {
    const auto = parseFsrsAuto(text);
    // Anki keeps weights as 32-bit floats, so they read back a hair off.
    expect(proposalsReady(auto, new Map([[7, [0.4000000059, 1.2000000477]]]))).toEqual([ready]);
    expect(proposalsReady(auto, new Map([[7, [0.41, 1.2]]]))).toEqual([]);
    expect(proposalsReady(auto, new Map([[8, [0.4, 1.2]]]))).toEqual([]);
    expect(sameWeights([], [])).toBe(true);
    expect(sameWeights([0.4], [0.4, 1])).toBe(false);
  });

  it('goes back only from the weights the last change left', () => {
    const auto = parseFsrsAuto(text).get(7);
    expect(changeToGoBackFrom(auto, [0.4, 1.2])).toEqual(last);
    expect(changeToGoBackFrom(auto, [0.5, 1.1])).toBeUndefined();
    expect(changeToGoBackFrom(undefined, [])).toBeUndefined();
  });

  it('names the decks, writes the weights out and dates what the server timed', () => {
    expect(decksPhrase(['Thai'])).toBe('Thai');
    expect(decksPhrase(['Thai', 'Polski'])).toBe('Thai and Polski');
    expect(decksPhrase(['Thai', 'Polski', 'Deutsch'])).toBe('Thai, Polski and 1 more deck');
    expect(decksPhrase(['Thai', 'Polski', 'Deutsch', 'Trivia'])).toBe('Thai, Polski and 2 more decks');
    expect(weightsText([])).toBe("Anki's defaults");
    expect(weightsText([0.4000000059, 1.25, 3])).toBe('0.4, 1.25, 3');
    expect(serverDate(1_800_000_000).getTime()).toBe(1_800_000_000_000);
  });
});

describe('the verdict on new weights', () => {
  it('recommends applying when log loss fell and RMSE did not rise', () => {
    const v = fitVerdict(RESULT);
    expect(v.recommend).toBe(true);
    expect(v.tag).toBe('Recommended: apply');
    expect(v.detail).toBe('For "Languages", the app\'s guess at whether you\'ll remember a card is off by 3.2% instead of 4.1%.');
  });

  it('names log loss when RMSE reads the same', () => {
    const v = fitVerdict({ ...RESULT, new_fit: { log_loss: 0.297, rmse: 4.12 } });
    expect(v.recommend).toBe(true);
    expect(v.detail).toContain('log loss 0.297 instead of 0.312');
  });

  it("doesn't recommend when one measure got worse or there is nothing to compare", () => {
    expect(fitVerdict({ ...RESULT, new_fit: { log_loss: 0.297, rmse: 5 } }).recommend).toBe(false);
    expect(fitVerdict({ ...RESULT, new_fit: { log_loss: 0.4, rmse: 3 } }).tag).toBe('Your call');
    expect(fitVerdict({ ...RESULT, current_fit: null }).tag).toBe('No comparison');
  });
});

describe('the due-date choice', () => {
  it('says it for one card and for several, and for the weights the cards move to', () => {
    const many = rescheduleChoice(235, 'US Presidents', 'new');
    expect(many.heading).toBe('Due dates for 235 cards');
    expect(many.move.label).toBe('Reschedule 235 cards');
    expect(many.keep.hint).toContain('Each card keeps its date');
    expect(many.move.hint).toContain('match the new weights');
    const one = rescheduleChoice(1, 'US Presidents', 'earlier');
    expect(one.heading).toBe('Due dates for 1 card');
    expect(one.keep.hint).toContain('This card keeps its date');
    expect(one.move.hint).toContain('its due date');
    expect(one.move.hint).toContain('the earlier weights');
  });

  it('names the main button after the choice, and leaves it alone with no cards to move', () => {
    expect(chosenLabel('Apply', 'Apply', 235, false)).toBe('Apply, keep due dates');
    expect(chosenLabel('Apply', 'Apply', 235, true)).toBe('Apply and reschedule 235 cards');
    expect(chosenLabel('Go back', 'Go back to the earlier weights', 1, true)).toBe('Go back and reschedule 1 card');
    expect(chosenLabel('Go back', 'Go back to the earlier weights', 0, true)).toBe('Go back to the earlier weights');
  });
});
