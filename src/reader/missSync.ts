// The phone's misses sent to Read & Listen (docs/read-and-listen/architecture.md, "Weekly review"): the
// reason given on Again (`ReviewLogEntry.miss`) and each Forms practice miss, so the weekly review and the
// MCP's `weekly_review` see every device's. Sent as grammar answers are (rotation.ts): everything at or
// after the last one the server has, the boundary again rather than risk missing one, each kept once by its
// key. Pure, so it's tested; src/ui/missSync.ts does the sending.
import type { PracticeRecord } from '../core/forms';
import type { ReviewLogEntry } from '../core/types';
import { formsReason } from '../core/week';
import type { Language, MissRecord } from './api';

/** Every miss in `reviews` and `practice` in a language the server has, oldest first. */
export function missRecords(input: {
  reviews: readonly ReviewLogEntry[];
  practice: readonly PracticeRecord[];
  languageOfCard: (cardId: string) => Language | undefined;
  languageOfNote: (noteId: string) => Language | undefined;
}): MissRecord[] {
  const out: MissRecord[] = [];
  for (const r of input.reviews) {
    const language = r.miss ? input.languageOfCard(r.cardId) : undefined;
    if (r.miss && language) out.push({ key: `c:${r.cardId}@${r.reviewedAt}`, language, source: 'card', reason: r.miss, answeredAt: r.reviewedAt });
  }
  for (const p of input.practice) {
    const language = p.correct ? undefined : input.languageOfNote(p.noteId);
    if (language) out.push({ key: `f:${p.noteId}:${p.key}@${p.practicedAt}`, language, source: 'forms', reason: formsReason(p.key), answeredAt: p.practicedAt });
  }
  return out.sort((a, b) => a.answeredAt.localeCompare(b.answeredAt));
}
