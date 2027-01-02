// Corrections brought back (docs/read-and-listen/architecture.md, "Mistakes that come back"): each line that
// needed a fix in Situations, Sentences, One-minute talk or a Replying card is kept by the server (corrections.py) as its check comes back. The
// next conversation brings back a few, each there in English over the microphone (trying.ts): ones not said right yet, shown
// before it starts, and ones that have been, from memory. Claude gives a chance to say each right, and How it went says
// whether that happened: on three days, and it's fixed. Theme ideas aim at them too. Pure, so it's tested; nothing here grades a card, and a correction never
// becomes one.
import type { Correction, EarlierOutcome, Language, SituationFeedback } from './api';

/** How many come back in a conversation at once, with a word that was missing and without one: few enough to hold in mind while talking. Of those shown before it, two at most. */
export const BRING_BACK = { withWord: 2, alone: 3 } as const;
const SHOWN_FIRST = 2;
/** A correction kept on the phone for theme ideas is dropped after this many days. */
export const KEPT_DAYS = 60;
/** The most lines of corrections a theme request carries, and the longest one (the server's `MAX_WEAK_CHARS`). */
export const KEPT_LINES_MAX = 4;
export const KEPT_LINE_CHARS = 120;

const DAY_MS = 24 * 60 * 60 * 1000;

/** On how many days one has been said right since it was made; an older server doesn't say. */
const daysRight = (c: Correction): number => c.right ?? 0;

/**
 * What the next conversation brings back, from the server's list (the ones to say first come first). One not said right
 * yet is `shown` before it starts. One that has been is for saying from memory, so only its English is seen until the end.
 * They take turns, so that neither kind has to wait for the other to run out. `word`: a word that was missing comes back too.
 */
export function broughtBack(list: readonly Correction[], word: boolean): { shown: Correction[]; hidden: Correction[] } {
  const fresh = list.filter((c) => !daysRight(c)).slice(0, SHOWN_FIRST), rested = list.filter(daysRight);
  const most = word ? BRING_BACK.withWord : BRING_BACK.alone;
  const picked = new Set(Array.from({ length: most }, (_, i) => [fresh[i], rested[i]]).flat().filter((c) => !!c).slice(0, most));
  return { shown: fresh.filter((c) => picked.has(c)), hidden: rested.filter((c) => picked.has(c)) };
}

/** What's sent with the conversation: all of them but any the learner has just said was no mistake. */
export const toBring = ({ shown, hidden }: ReturnType<typeof broughtBack>, dismissed: ReadonlySet<number>): Correction[] => [...shown, ...hidden].filter((c) => !dismissed.has(c.id));

/** Over the ones shown before a conversation: none is left once each was said to be no mistake. */
export const getRightTitle = (n: number): string => (!n ? 'Nothing to get right this time' : n === 1 ? 'Get this right this time' : 'Get these right this time');

/** Where each will be during the conversation, and how it gets said: they try to lead to it, which isn't sure to work. `tonight`: before an evening at the bar, when nobody has been met yet. */
export const chanceLine = (n: number, tonight = false): string =>
  `You'll see ${n === 1 ? 'this' : 'these'} in English while you talk, and ${tonight ? 'the person you meet' : 'the other person'} will try to give you a reason to say ${n === 1 ? 'it' : 'each one'}.`;

/** Under one whose kind of mistake (the genitive, a word's gender) was made more than once lately, in this line or others; nothing for a first time. */
export const timesLine = (c: Pick<Correction, 'times'>): string | undefined => ((c.times ?? 1) < 2 ? undefined : `You've made this kind of mistake ${c.times === 2 ? 'twice' : `${c.times} times`}.`);

/** Under the lines checked: how many of them are on the Mistakes page now. */
export const keptLine = (n: number): string => (n === 1 ? '1 correction kept in Mistakes.' : `${n} corrections kept in Mistakes.`);

/** When one comes back, said after "It comes back". */
function inDays(days: number): string {
  if (days < 1) return 'next time';
  if (days === 1) return 'tomorrow';
  return days < 7 ? 'in a few days' : `in about ${days} days`;
}

/** One that hasn't come up, in feedback partway: there's still the rest of the conversation. */
export const NOT_COME_UP = "It hasn't come up yet.";

/** How one went, in How it went, and when it comes back. `partway`: the conversation goes on. */
export function outcomeLine({ correction, went }: BroughtBack, partway: boolean): string {
  const { outcome, right, of = 3, days } = went;
  if (partway && outcome === 'unused') return NOT_COME_UP;
  // An older server says neither, and one said right is over there.
  if (right === undefined) return { right: 'You got it right this time.', missed: 'You missed it again. It comes back next time.', unused: "It didn't come up. It comes back next time." }[outcome];
  const since = typeof days === 'number' ? days : undefined;
  switch (outcome) {
    case 'right':
      if (went.looked_up) return 'You said it, after looking it up. It comes back next time.';
      if (right >= of) return `Right ${of} times. You've fixed this one.`;
      if (since === undefined) return 'Right this time.';
      return right === of - 1 ? `Right again. It comes back once more, ${inDays(since)}.` : `Right this time. It comes back ${inDays(since)}, to say from memory.`;
    case 'missed': return daysRight(correction) ? 'You missed it again, so it starts over. It comes back next time.' : 'You missed it again. It comes back next time.';
    case 'unused':
      if (since === undefined) return "It didn't come up. It comes back later.";
      return right ? "It didn't come up. It comes back next time." : "It didn't come up. It comes first next time.";
  }
}

/** A correction brought back in a conversation, and how it went. */
export interface BroughtBack { correction: Correction; went: EarlierOutcome }

const unsaidFromMemory = ({ correction, went }: BroughtBack): boolean => went.outcome === 'unused' && !!daysRight(correction);

/** What's written for one in How it went: the line said right, or only what it says when it's still to be said from memory, or still could be in the rest of this conversation (`partway`). */
export const outcomeText = (one: BroughtBack, partway: boolean): { text: string; english: boolean } =>
  (unsaidFromMemory(one) || (partway && one.went.outcome === 'unused')) && one.correction.english ? { text: one.correction.english, english: true } : { text: one.correction.corrected, english: false };

/**
 * The corrections brought back in a conversation with how each went, the ones shown before it first; none for an older
 * server's answer. Left out: one to say from memory that never came up when its English isn't known, since naming it here would
 * show it before the next try (`outcomeText`), and one missed again only in a line the learner says was no mistake.
 */
export function outcomesOf(earlier: readonly Correction[], feedback: Pick<SituationFeedback, 'earlier' | 'lines'>): BroughtBack[] {
  return earlier.flatMap((correction) => {
    const went = feedback.earlier?.find((o) => o.id === correction.id);
    if (!went || (unsaidFromMemory({ correction, went }) && !correction.english)) return [];
    if (went.outcome === 'missed' && typeof went.by === 'number' && feedback.lines.some((l) => l.dismissed && l.correction === went.by)) return [];
    return [{ correction, went }];
  });
}

/** What to tell the theme request about: a line for each of the newest corrections, at most `KEPT_LINES_MAX`. */
export function correctionLines(list: readonly { said: string; corrected: string; at: number }[]): string[] {
  return [...list]
    .sort((a, b) => b.at - a.at)
    .slice(0, KEPT_LINES_MAX)
    .map((c) => `Mistake in a conversation: said "${c.said}", corrected to "${c.corrected}"`.slice(0, KEPT_LINE_CHARS));
}

// ==== Kept on the phone ====

/**
 * A correction kept with Keep these, before the server kept them itself (22 December 2026). Nothing adds to
 * these any more; they're read until they're `KEPT_DAYS` old, since they were kept for the theme ideas.
 */
export interface KeptCorrection {
  language: Language;
  /** The owner's line as they said it. */
  said: string;
  /** The same line with only its mistakes fixed. */
  corrected: string;
  /** When it was kept, epoch ms. */
  at: number;
}

export function parseKept(raw: unknown): KeptCorrection[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((c): c is KeptCorrection => typeof c?.language === 'string' && typeof c?.said === 'string' && typeof c?.corrected === 'string' && typeof c?.at === 'number');
}

/** `language`'s corrections for the theme ideas: the server's, and any still kept on the phone. */
export function themeCorrections(server: readonly Correction[], phone: readonly KeptCorrection[], language: Language, now: number): { said: string; corrected: string; at: number }[] {
  return [
    ...server.map((c) => ({ said: c.written, corrected: c.corrected, at: Date.parse(c.at) })),
    ...phone.filter((c) => c.language === language && now - c.at < KEPT_DAYS * DAY_MS),
  ];
}
