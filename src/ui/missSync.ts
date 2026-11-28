import { readerLanguageOf } from '../core/leechHint';
import { addCalendarDays } from '../core/day';
import type { Repo } from '../db/repo';
import type { Api, Language } from '../reader/api';
import { missRecords } from '../reader/missSync';
import { allSent, answersToSend, sentThroughAfter } from '../reader/rotation';
import { loadMissesSentThrough, saveMissesSentThrough } from '../reader/storage';

/** At most this many batches a send; the rest go next time. */
const MAX_BATCHES = 20;
/** Before anything was sent, misses this far back are: the weekly review looks back a few weeks at most. */
const FIRST_DAYS = 90;

let sending: Promise<void> | null = null;

/**
 * Sends the phone's misses (src/reader/missSync.ts) the server doesn't have yet, for the weekly review
 * and the MCP. Asked when Today shows and when the review opens; one call at a time. Offline or refused,
 * it stops quietly and they go next time: nothing is lost, as the phone keeps its own.
 */
export function sendMisses(api: Api, repo: Repo): Promise<void> {
  sending ??= (async () => {
    try {
      let mark = await loadMissesSentThrough();
      const since = mark ? new Date(mark) : addCalendarDays(new Date(), -FIRST_DAYS);
      const [notes, cards, reviews, practice] = await Promise.all([repo.listNotes(), repo.listCards(), repo.listReviews(since), repo.listPractice(since)]);
      const noteLanguage = new Map<string, Language>();
      for (const n of notes) { const l = readerLanguageOf(n); if (l) noteLanguage.set(n.id, l); }
      const cardNote = new Map(cards.map((c) => [c.id, c.noteId]));
      const all = missRecords({ reviews, practice, languageOfCard: (id) => noteLanguage.get(cardNote.get(id) ?? ''), languageOfNote: (id) => noteLanguage.get(id) });
      for (let i = 0; i < MAX_BATCHES && !allSent(all, mark); i++) {
        const batch = answersToSend(all, mark);
        await api.sendMisses(batch);
        mark = sentThroughAfter(batch, mark);
        if (mark) saveMissesSentThrough(mark);
      }
    } catch {
      // Sent the next time Today shows or the weekly review opens.
    } finally {
      sending = null;
    }
  })();
  return sending;
}
