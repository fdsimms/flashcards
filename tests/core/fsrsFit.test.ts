import { describe, expect, it } from 'vitest';
import { fromReviews, logLoss, nothingToApply, rmse, weightsLabel, type OptimizeResult } from '../../src/core/fsrsFit';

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
