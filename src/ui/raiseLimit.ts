import type { RecordedChange } from '../anki/changeUndo';
import { raiseReviewLimitRecorded, raiseSubdeckLimitsRecorded } from '../anki/optionsUndo';
import { refreshFromKeptCollection } from '../anki/transfer';
import { goalTarget, type LimitHold } from '../core/dailyGoal';
import { newLimitOf } from '../core/deckTree';
import { failureText, Refusal } from '../core/failure';
import { subdeckLimitsName } from '../core/subdeckLimits';
import { inBudget } from '../core/timeBudget';
import { reviewWrites } from '../core/writeQueue';
import type { AnkiLink } from '../db/ankiLink';
import type { Repo } from '../db/repo';
import { queued, tuneOnce } from './dailyGoals';
import { tuneBudgetOnce } from './useTimeBudget';

/**
 * Raises the limit that holds a deck's daily goal back, or the daily time budget it is in, to what that has time for
 * (its review limit, or the new card limits of the decks under it), and works out today's values again
 * (LimitNotice.tsx). In the queue with the tunings, so one running now
 * can't set a value for the old limit. `record` puts it on Undo, which takes back both. A failure says which
 * half failed, as a `Refusal` to show with nothing put before it: the raise stands when only the values couldn't
 * be worked out.
 */
export function raiseLimit(repo: Repo & AnkiLink, deck: string, hold: LimitHold, record: (change: RecordedChange | undefined) => void): Promise<void> {
  const said = (e: unknown, what: string) => new Refusal(failureText(e, { what, next: 'Try again.' }));
  const what = 'review' in hold ? 'review limit' : subdeckLimitsName(hold.subdecks);
  return queued(async () => {
    await reviewWrites.idle();
    const [settings, params] = await Promise.all([repo.listDeckSettings(), repo.listDeckParams()]);
    const own = settings.get(deck);
    const retune = () => (inBudget(own) ? tuneBudgetOnce(repo) : tuneOnce(repo, deck));
    const raise = () => {
      if ('review' in hold) {
        const target = goalTarget(deck, own, params);
        return target && raiseReviewLimitRecorded(repo, deck, target, hold.review.raiseTo, { refresh: () => refreshFromKeptCollection(repo), retune });
      }
      const { decks, raiseTo } = hold.subdecks;
      const low = decks.flatMap(({ deck: d }) => {
        const target = goalTarget(d, settings.get(d), params);
        // One raised past this since, on another screen or device, keeps what it has.
        return target && newLimitOf(d, params, settings.get(d)) < raiseTo ? [{ deck: d, target }] : [];
      });
      return raiseSubdeckLimitsRecorded(repo, deck, low, raiseTo, what, { retune });
    };
    const done = await Promise.resolve(raise()).catch((e) => { throw said(e, `Couldn't raise the ${what}.`); });
    if (!done) return;
    record(done.change);
    if (done.problem) throw said(done.problem, `Raised the ${what}, but couldn't work out today's new cards.`);
  });
}
