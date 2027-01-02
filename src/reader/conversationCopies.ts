// Copies of past conversations on the server (docs/read-and-listen/architecture.md, Situations, "Copies on the server"),
// for Claude to check its own corrections and replies there. The phone sends each one it keeps (pastConversations.ts)
// while the setting is on, and has the copy deleted when it deletes the conversation. What was sent is kept on the
// phone (conversationCopiesStorage.ts), so a conversation is sent once, and again only when its feedback has changed.
// Pure, so it's tested; nothing here grades a card.
import { canStillSend } from '../core/held';
import type { Api, ConversationCopy } from './api';
import type { Particle } from './lessons';
import type { PastConversation } from './pastConversations';
import { finishedOf, linesSent, titleOf, type ChatLine } from './situations';

export interface Copies {
  /** What was sent of each, by its conversation's id (`markOf`). */
  sent: Record<string, string>;
  /** The ones to delete there. */
  gone: string[];
  /** All of them are to be deleted there. */
  clear?: true;
}

export const NO_COPIES: Copies = { sent: {}, gone: [] };

/** How long the server keeps a copy (`KEPT`, server/reader conversation_copies.py), which the app's settings say. An older conversation isn't sent. */
export const COPY_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
const tooLongAgo = (at: number, now: number): boolean => at < now - COPY_DAYS * DAY_MS;

/** What a copy has in it. Changing what `copyOf` sends changes this, and every conversation still on the phone is sent again. */
const SHAPE = 1;

/** What a conversation's copy would say now that it might not have when it was sent: the only thing that changes in one is its feedback, by Not a mistake. */
export const markOf = ({ feedback }: Pick<PastConversation, 'feedback'>): string =>
  JSON.stringify([SHAPE, feedback.lines.filter((l) => l.dismissed).map((l) => l.index), (feedback.earlier ?? []).map((e) => [e.id, e.outcome, e.right ?? null])]);

/** Of one of their lines, what's checked besides its words: the English of it and of the words the learner didn't know, and what it did in the picture (in a lesson or a drill, what the learner's line before it was taken for). */
function theirs(line: ChatLine | undefined): Record<string, unknown> {
  if (line?.speaker !== 'them') return {};
  const { english, words, unknown, draw, did, met, judged, played, drilled } = line.turn;
  const glosses = words.filter((w) => w.gloss && unknown.includes(w.text)).map((w) => [w.text, w.gloss] as const);
  const done = draw ?? did ?? met ?? judged ?? played ?? drilled;
  return { english, ...(glosses.length ? { glosses: Object.fromEntries(glosses) } : {}), ...(done ? { did: done } : {}) };
}

/**
 * A conversation as the server keeps it: each line by its number, which the feedback goes by, and what Claude was told
 * with them (`told`), since a reply is only right or wrong beside that. `particle`: the learner's polite ending in Thai.
 */
export function copyOf(p: PastConversation, particle?: Particle): ConversationCopy {
  const { lines: _lines, memory: _, ...told } = finishedOf(p.chat, false, particle);
  const { earlier, retry, picture } = p.chat;
  return {
    language: p.chat.language,
    at: new Date(p.at).toISOString(),
    title: titleOf(p.chat),
    hands_free: p.handsFree,
    told: {
      ...told,
      ...(earlier?.length ? { earlier: earlier.map(({ id, written, corrected }) => ({ id, written, corrected })) } : {}),
      ...(retry ? { said_again_from: retry.from } : {}),
      // Where a role-play goes on at the tutor's table, to go over what was said in it.
      ...(picture?.game === 'play' && picture.back ? { said_back_at: picture.back.at } : {}),
    },
    lines: linesSent(p.chat).map((l, index) => ({ index, ...l, ...theirs(p.chat.lines[index]) })),
    feedback: { ...p.feedback },
  };
}

/** The conversations to send: every one not sent as it is now, not on its way out, and not so old that the server wouldn't keep it. */
export const toSend = (list: readonly PastConversation[], copies: Copies, now: number): PastConversation[] =>
  list.filter((p) => !tooLongAgo(p.at, now) && copies.sent[p.id] !== markOf(p) && !copies.gone.includes(p.id));

/** With one sent, and the ones the server has dropped since forgotten (an id is when its feedback came). */
export const withSent = (copies: Copies, p: PastConversation, now: number): Copies => ({
  ...copies, sent: { ...Object.fromEntries(Object.entries(copies.sent).filter(([id]) => !tooLongAgo(Number(id), now))), [p.id]: markOf(p) },
});

/** With a conversation's copy to be deleted: it was deleted on the phone, or carried on, and is kept as another one now. */
export const withGone = (copies: Copies, id: string): Copies => ({ ...copies, gone: [...copies.gone.filter((g) => g !== id), id] });

/** With that done. */
export function withoutGone(copies: Copies, id: string): Copies {
  const { [id]: _, ...sent } = copies.sent;
  return { ...copies, sent, gone: copies.gone.filter((g) => g !== id) };
}

/** With all of them to be deleted. Turned on again before that's done, they're sent again after it. */
export const withClear = (copies: Copies): Copies => ({ ...copies, clear: true });

/** Whether the server has a copy of a conversation, for the question before it's deleted. */
export const hasCopy = (copies: Copies, p: Pick<PastConversation, 'id' | 'at'>, now: number): boolean => !copies.clear && p.id in copies.sent && !tooLongAgo(p.at, now);

/** The copies as they were saved. Anything unreadable was never sent, so it's sent again. */
export function parseCopies(value: unknown): Copies {
  const v = value as Partial<Copies> | null | undefined;
  const sent = Object.entries(v?.sent && typeof v.sent === 'object' ? v.sent : {}).filter((e): e is [string, string] => typeof e[1] === 'string');
  return { sent: Object.fromEntries(sent), gone: Array.isArray(v?.gone) ? v.gone.filter((g) => typeof g === 'string') : [], ...(v?.clear === true ? { clear: true } : {}) };
}

/** Whether a server older than this has no such thing as a copy. */
const tooOld = (e: unknown): boolean => [404, 405].includes((e as { status?: number } | null)?.status ?? 0);

/**
 * Brings the server's copies up to date: what's to be deleted first, then what's to be sent while the setting is `on`.
 * It stops at the first thing that can be sent later, and the next run goes on from there. Nobody is told: a
 * conversation is on the phone either way.
 */
export async function sendCopies({ api, load, change, conversations, on, particle, now }: {
  api: Pick<Api, 'keepConversationCopy' | 'deleteConversationCopy' | 'deleteConversationCopies'>;
  load: () => Promise<Copies>;
  change: (to: (copies: Copies) => Copies) => Promise<void>;
  conversations: () => Promise<PastConversation[]>;
  on: () => boolean;
  particle?: Particle;
  now: number;
}): Promise<void> {
  const before = await load();
  try {
    // What the server refuses to delete it doesn't have.
    const refused = (e: unknown) => { if (canStillSend(e)) throw e; };
    if (before.clear) {
      await api.deleteConversationCopies().catch(refused);
      await change(() => NO_COPIES);
    }
    for (const id of before.clear ? [] : before.gone) {
      await api.deleteConversationCopy(id).catch(refused);
      await change((c) => withoutGone(c, id));
    }
    if (!on()) return;
    for (const p of toSend(await conversations(), await load(), now)) {
      if (!on()) return;
      // One too long for the server always will be, so it isn't tried again.
      await api.keepConversationCopy(p.id, copyOf(p, particle)).catch((e) => { if (tooOld(e)) throw e; refused(e); });
      await change((c) => withSent(c, p, now));
    }
  } catch {
    // Offline, or the server is restarting or not updated yet.
  }
}
