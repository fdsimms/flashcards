// Pausing a conversation for feedback and going on from the same place (docs/read-and-listen/architecture.md, Situations,
// "Pausing for feedback"). What was judged stays judged: the next feedback is only on the lines said since, and the two
// are put together to be kept as one conversation. Pure, so it's tested; nothing here grades a card.
import type { Correction, SituationFeedback } from './api';
import { mostLines, tryAgain, type Chat } from './situations';
import { triesOf, type Missing, type TryId } from './trying';

/** What a conversation that has been carried on had before: its feedback, when that came (which it's kept under in Past conversations), and what there was to try to say. */
export interface SoFar {
  at: number;
  feedback: SituationFeedback;
  /** The chat's own `checkFrom` then: where this feedback begins. */
  checkFrom?: number;
  earlier?: Correction[];
  missing?: Missing;
  looked?: TryId[];
}

/** Whether there's more to say after feedback: the other person hasn't ended it, and there's room for a line and its reply (and for theirs first, when the learner spoke last). */
export const canCarryOn = (chat: Pick<Chat, 'lines' | 'done' | 'picture'>): boolean =>
  !chat.done && chat.lines.length + (chat.lines[chat.lines.length - 1]?.speaker === 'you' ? 3 : 2) <= mostLines(chat);

/**
 * The conversation to go on with after the feedback that came at `at`, which is about all of it so far. There's still what
 * hasn't come up of what there was to try to say: the rest has had its turn.
 */
export function carryOn(chat: Chat, feedback: SituationFeedback, at: number): Chat {
  const whole = wholeChat(chat);
  const { retry: _, soFar: __, earlier, missing, looked, checkFrom, ...rest } = whole;
  const settled = new Set((feedback.earlier ?? []).flatMap((o) => (o.outcome === 'unused' ? [] : [o.id])));
  const left = (earlier ?? []).filter((c) => !settled.has(c.id));
  const word = triesOf(whole).some((t) => t.id === 'word' && t.said) ? undefined : missing;
  const seen = (looked ?? []).filter((id) => (id === 'word' ? !!word : left.some((c) => c.id === id)));
  return {
    ...rest,
    ...(left.length ? { earlier: left } : {}),
    ...(word ? { missing: word } : {}),
    ...(seen.length ? { looked: seen } : {}),
    checkFrom: chat.lines.length,
    soFar: { at, feedback, ...(checkFrom === undefined ? {} : { checkFrom }), ...(earlier ? { earlier } : {}), ...(missing ? { missing } : {}), ...(looked ? { looked } : {}) },
  };
}

/** The conversation as one, with nothing in it of having been carried on: what's kept, and what its feedback put together is about. */
export function wholeChat(chat: Chat): Chat {
  if (!chat.soFar) return chat;
  const { soFar, earlier: _, missing: __, looked, checkFrom, ...rest } = chat;
  const all = [...new Set([...(soFar.looked ?? []), ...(looked ?? [])])];
  return {
    ...rest,
    ...(soFar.checkFrom === undefined ? {} : { checkFrom: Math.min(soFar.checkFrom, checkFrom ?? soFar.checkFrom) }),
    ...(soFar.earlier ? { earlier: soFar.earlier } : {}),
    ...(soFar.missing ? { missing: soFar.missing } : {}),
    ...(all.length ? { looked: all } : {}),
  };
}

/**
 * The conversation gone back to just before one of its lines, from How it went's feedback (situations.ts, `tryAgain`). One said back at the
 * tutor's table after a role-play had no feedback, so what there was on the lines in the place is kept.
 */
export function againFrom(chat: Chat, index: number, feedback: SituationFeedback, at: number): Chat | null {
  const play = chat.picture?.game === 'play' ? chat.picture : null;
  return play?.back && index >= play.back.at ? tryAgain(carryOn(chat, feedback, at), index, null) : tryAgain(chat, index, feedback);
}

/** No lines said since, for feedback on the whole of a conversation where nothing was. */
export const NOTHING_SINCE: SituationFeedback = { lines: [], words: [] };

/** How many of these lines are in Mistakes, as the server counts them (`kept`). */
const keptOf = (lines: SituationFeedback['lines']): number => lines.filter((l) => l.correction !== undefined && !l.dismissed).length;

const sameWord = (a: { word: string }, b: { word: string }) => a.word.toLowerCase() === b.word.toLowerCase();

/** The feedback that has just come put together with what came before it. What's about the whole conversation (a picture, the evening) is the newest. */
export function wholeFeedback(chat: Pick<Chat, 'soFar' | 'checkFrom'>, got: SituationFeedback): SituationFeedback {
  if (!chat.soFar) return got;
  const was = chat.soFar.feedback, from = chat.checkFrom ?? 0;
  // A line gone back past since isn't in the conversation anymore.
  const lines = [...was.lines.filter((l) => l.index < from), ...got.lines];
  const named = [...(was.named ?? []).filter((n) => n.index < from), ...(got.named ?? []).filter((n) => n.index >= from)];
  // Numbered by what the stranger has understood, which going back to a line can take something out of.
  const back = was.lines.some((l) => l.index >= from);
  const mixed = [...(back ? [] : was.mixed ?? []).filter((m) => !got.mixed?.some((g) => g.number === m.number)), ...(got.mixed ?? [])];
  const called = [...(was.called ?? []).filter((c) => !got.called?.some((g) => g.thing === c.thing)), ...(got.called ?? [])];
  return {
    ...was,
    ...got,
    lines,
    words: [...was.words, ...got.words.filter((w) => !was.words.some((x) => sameWord(w, x)))],
    ...(was.earlier || got.earlier ? { earlier: [...(was.earlier ?? []).filter((o) => !got.earlier?.some((g) => g.id === o.id)), ...(got.earlier ?? [])] } : {}),
    ...(was.kept === undefined ? {} : { kept: keptOf(lines) }),
    ...(named.length ? { named } : {}),
    ...(called.length ? { called } : {}),
    ...(mixed.length ? { mixed } : {}),
  };
}

/** Of the whole feedback, what's about the lines said since the last time, which is what's shown first. */
export function sinceThen(chat: Pick<Chat, 'soFar' | 'checkFrom'>, feedback: SituationFeedback): SituationFeedback {
  if (!chat.soFar) return feedback;
  const lines = feedback.lines.filter((l) => l.index >= (chat.checkFrom ?? 0)), { words } = chat.soFar.feedback;
  return { ...feedback, lines, words: feedback.words.filter((w) => !words.some((x) => sameWord(w, x))), ...(feedback.kept === undefined ? {} : { kept: keptOf(lines) }) };
}
