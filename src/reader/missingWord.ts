// The word a learner was missing last time (docs/read-and-listen/architecture.md, "Try to say"), for the next conversation:
// one they asked for in a past conversation, in [brackets] or by asking how to say it, or added to the deck after saying in
// How it went what they'd been trying to say. Worked out from the past conversations kept on the phone, so nothing else is
// kept. Pure, so it's tested.
import type { Language } from './api';
import { conversationsIn, type PastConversation } from './pastConversations';
import { triesOf, type Missing } from './trying';

/** A word asked for longer ago than this isn't brought back. */
export const MISSING_DAYS = 30;
/** How many conversations one is brought back in when it's never said, before another takes its place. */
export const MISSING_TRIES = 3;
const DAY_MS = 24 * 60 * 60 * 1000;
/** The longest word or meaning the server takes (its `MAX_REHEARSAL_WORD`). */
const LONGEST = 200;

const key = (word: string) => word.replace(/\s+/g, ' ').trim().toLowerCase();

/** The words the learner was missing in one conversation: the ones they said so about afterwards, then the ones they asked for in it. */
const wordsMissing = ({ wanted, feedback }: PastConversation): { word: string; english: string }[] =>
  [...(wanted ?? []), ...feedback.words.filter((w) => w.why === 'asked')].filter(({ word, english }) => !!word.trim() && !!english.trim() && word.length <= LONGEST && english.length <= LONGEST);

/** The newest word that was missing and hasn't been said from memory since; one tried `MISSING_TRIES` times gives way to the next. */
export function missingWord(past: readonly PastConversation[], language: Language, now: number): Missing | undefined {
  const lately = conversationsIn(past, language).filter((p) => now - p.at < MISSING_DAYS * DAY_MS).sort((a, b) => b.at - a.at);
  for (const p of lately) {
    for (const { word, english } of wordsMissing(p)) {
      const since = lately.filter(({ at, chat }) => at > p.at && !!chat.missing && key(chat.missing.word) === key(word));
      const remembered = since.some(({ chat }) => triesOf(chat).some((t) => t.id === 'word' && t.said && !t.looked));
      if (remembered || since.length >= MISSING_TRIES) continue;
      return { word: word.trim(), english: english.trim(), ...(since.length === MISSING_TRIES - 1 ? { last: true } : {}) };
    }
  }
  return undefined;
}

/** The list with a word the learner says they were missing put with the conversation from `at`. */
export const withWanted = (list: readonly PastConversation[], at: number, one: { word: string; english: string }): PastConversation[] =>
  list.map((p) => (p.at === at ? { ...p, wanted: [one, ...(p.wanted ?? []).filter((w) => key(w.word) !== key(one.word))] } : p));
