import type { RecordedChange } from '../anki/changeUndo';
import { raiseReviewLimitRecorded } from '../anki/optionsUndo';
import { refreshFromKeptCollection } from '../anki/transfer';
import { goalTarget } from '../core/dailyGoal';
import { failureText, Refusal } from '../core/failure';
import { inBudget } from '../core/timeBudget';
import { reviewWrites } from '../core/writeQueue';
import type { AnkiLink } from '../db/ankiLink';
import type { Repo } from '../db/repo';
import { queued, tuneOnce } from './dailyGoals';
import { tuneBudgetOnce } from './timeBudget';

/**
 * Raises a deck's review limit to what its daily goal, or the daily time budget it is in, has time for, and
 * works out today's values again (ReviewLimitNotice.tsx). In the queue with the tunings, so one running now
 * can't set a value for the old limit. `record` puts it on Undo, which takes back both. A failure says which
 * half failed, as a `Refusal` to show with nothing put before it: the raise stands when only the values couldn't
 * be worked out.
 */
export function raiseReviewLimit(repo: Repo & AnkiLink, deck: string, limit: number, record: (change: RecordedChange | undefined) => void): Promise<void> {
  const said = (e: unknown, what: string) => new Refusal(failureText(e, { what, next: 'Try again.' }));
  return queued(async () => {
    await reviewWrites.idle();
    const [settings, params] = await Promise.all([repo.listDeckSettings(), repo.listDeckParams()]);
    const own = settings.get(deck);
    const target = goalTarget(deck, own, params);
    if (!target) return;
    const { change, problem } = await raiseReviewLimitRecorded(repo, deck, target, limit, {
      refresh: () => refreshFromKeptCollection(repo),
      retune: () => (inBudget(own) ? tuneBudgetOnce(repo) : tuneOnce(repo, deck)),
    }).catch((e) => { throw said(e, "Couldn't raise the review limit."); });
    record(change);
    if (problem) throw said(problem, "Raised the review limit, but couldn't work out today's new cards.");
  });
}
