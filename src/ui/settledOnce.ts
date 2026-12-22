import { settledOnce } from '../core/progress';
import type { Card } from '../core/types';
import type { AnkiLink } from '../db/ankiLink';
import type { Repo } from '../db/repo';

/** The ids of the cards that have settled at some time, from both review logs (`settledOnce`, src/core/progress.ts): what keeps a course's finished unit finished. */
export async function loadSettledOnce(repo: Pick<Repo, 'listSettledOnce'> & Pick<AnkiLink, 'ankiSettledOnce'>, cards: readonly Card[]): Promise<Set<string>> {
  const [franki, anki] = await Promise.all([repo.listSettledOnce(), repo.ankiSettledOnce()]);
  return settledOnce(cards, franki, anki);
}
