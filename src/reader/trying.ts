// What there is to try to say in a conversation (docs/read-and-listen/architecture.md, "Try to say"): lines corrected
// before (corrections.ts) and a word the learner was missing (missingWord.ts), each shown in English over the microphone
// and checked off once it's been said. The server says with each of their lines which ones the learner's line had right
// (`used`, trying.py). Pure, so it's tested; nothing here grades a card.
import { wordIndex } from '../core/highlight';
import type { Correction } from './api';
import { NOT_COME_UP } from './corrections';
import type { Chat } from './situations';

/** A word the learner didn't know how to say. */
export interface Missing {
  word: string;
  english: string;
  /** It won't come back after this conversation, said or not. */
  last?: boolean;
}

/** A correction's id, or the word. */
export type TryId = number | 'word';

export interface Try {
  id: TryId;
  /** What it says, which is all that's shown until it's looked up. */
  english: string;
  /** How it's said. */
  text: string;
  said: boolean;
  /** Shown during this conversation, so saying it isn't saying it from memory. */
  looked: boolean;
}

/** The chat with what there is to try to say in it. */
export const withTries = (chat: Chat, { sent, missing }: { sent: readonly Correction[]; missing?: Missing }): Chat => ({
  ...chat,
  ...(sent.length ? { earlier: [...sent] } : {}),
  ...(missing ? { missing } : {}),
});

/** Everything there is to try to say, in order. One whose English isn't known (an older server) isn't there, though the other person still gives a chance to say it. */
export function triesOf(chat: Pick<Chat, 'lines' | 'earlier' | 'missing' | 'looked'>): Try[] {
  const { missing } = chat;
  const said = new Set<TryId>();
  for (const l of chat.lines) {
    if (l.speaker === 'them') {
      for (const id of l.turn.used ?? []) said.add(id);
      if (l.turn.used_word) said.add('word');
    // Seen here too, since the last thing said before Finish gets no answer.
    } else if (missing && wordIndex(l.text.toLowerCase(), missing.word.toLowerCase()) >= 0) said.add('word');
  }
  const one = (id: TryId, english: string, text: string): Try => ({ id, english, text, said: said.has(id), looked: !!chat.looked?.includes(id) });
  return [
    ...(chat.earlier ?? []).flatMap((c) => (c.english ? [one(c.id, c.english, c.corrected)] : [])),
    ...(missing ? [one('word', missing.english, missing.word)] : []),
  ];
}

/** What's over the microphone: one that has just been said, or the first that hasn't, and which that is of how many. Nothing once all of them have been. */
export function tryShown(tries: readonly Try[], just: TryId | null): { one: Try; number: number } | null {
  const one = tries.find((t) => t.id === just) ?? tries.find((t) => !t.said);
  return one ? { one, number: tries.indexOf(one) + 1 } : null;
}

/** The chat with one of them looked up. */
export const withLooked = (chat: Chat, id: TryId): Chat => (chat.looked?.includes(id) ? chat : { ...chat, looked: [...(chat.looked ?? []), id] });
/** The chat with them put away until the next one. */
export const withTriesHidden = (chat: Chat): Chat => ({ ...chat, triesHidden: true });
/** A chat that was sent off for an answer, with what was looked up or put away meanwhile (`now`). */
export const withTriedSince = (sent: Chat, now: Pick<Chat, 'looked' | 'triesHidden'>): Chat => ({ ...sent, ...(now.looked ? { looked: now.looked } : {}), ...(now.triesHidden ? { triesHidden: true } : {}) });

/** What the feedback is told of them, for the corrections: which were looked up, and which have been checked off. */
export function triedOf(chat: Chat): { looked_up?: number[]; checked_off?: number[] } {
  const ids = (list: readonly TryId[]) => list.filter((id): id is number => typeof id === 'number');
  const looked = ids(chat.looked ?? []), said = ids(triesOf(chat).filter((t) => t.said).map((t) => t.id));
  return { ...(looked.length ? { looked_up: looked } : {}), ...(said.length ? { checked_off: said } : {}) };
}

/** How the word went, for How it went: the word itself only once it's been said, since naming it would show it before the next try. `partway`: the conversation goes on. */
export function wordWent(chat: Pick<Chat, 'lines' | 'earlier' | 'missing' | 'looked'>, partway: boolean): { english: string; word?: string; right: boolean; line: string } | null {
  const word = triesOf(chat).find((t) => t.id === 'word');
  if (!word) return null;
  const { english, text, said, looked } = word;
  const again = chat.missing?.last ? '' : ' It comes back next time.';
  if (!said) return { english, right: false, line: partway ? NOT_COME_UP : `It didn't come up.${again}` };
  return { english, word: text, right: true, line: looked ? `You said it, after looking it up.${again}` : 'You said it without looking it up.' };
}
