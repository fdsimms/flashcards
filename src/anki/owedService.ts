import type { AnkiLink } from '../db/ankiLink';
import type { Repo } from '../db/repo';

/**
 * Writes the answers still owed to the kept Anki collection (owedAnswers.ts): the ones an earlier
 * run of the app saved in Franki's tables but never got into the collection, because it was closed
 * while the collection was busy. In the order they were given. Each card is saved again after its
 * answer, as Review does: a sync that finished in between read the collection, without the answer,
 * back over it. Returns how many the collection refused; those are dropped, not tried forever.
 */
export async function settleOwedAnkiAnswers(repo: Pick<Repo, 'saveCard'> & Pick<AnkiLink, 'owedAnkiAnswers' | 'writeAnkiAnswer' | 'forgetOwedAnkiAnswer'>): Promise<number> {
  let refused = 0;
  for (const { id, owed } of await repo.owedAnkiAnswers()) {
    try {
      // Undefined when there was nothing to write: already written, or the card isn't in this collection.
      if (!(await repo.writeAnkiAnswer({ ...owed.answer, owedId: id }))) continue;
      await repo.saveCard(owed.answer.after);
      for (const b of owed.buried) await repo.saveCard(b);
    } catch {
      refused++;
      await repo.forgetOwedAnkiAnswer(id).catch(() => undefined);
    }
  }
  return refused;
}

/**
 * At launch: reads the kept collection into Franki's decks when a run before this one was closed between a
 * sync's commit and that refresh (`owedRefresh`), without waiting for a server. Returns whether it did. Run it
 * after `settleOwedAnkiAnswers`, or the refresh would read the collection without those answers over
 * their cards. A whole download owed stays owed: only a sync can do it.
 */
export async function settleOwedRefresh(repo: Pick<AnkiLink, 'lockAnki' | 'owedRefresh' | 'setOwedRefresh'>, refresh: () => Promise<void>): Promise<boolean> {
  return repo.lockAnki(async () => {
    const owed = await repo.owedRefresh();
    if (!owed) return false;
    await refresh();
    if (owed === 'refresh') await repo.setOwedRefresh(null);
    return true;
  });
}
