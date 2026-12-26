// Corrections brought back (docs/read-and-listen/architecture.md, "Mistakes that come back"): each line that
// needed a fix in Situations, Sentences, One-minute talk or a Replying card is kept by the server (corrections.py) as its check comes back. The
// next scene shows a couple before it starts, Claude gives a chance to say each right, and How it went says
// whether that happened. Theme ideas aim at them too. Pure, so it's tested; nothing here grades a card, and a
// correction never becomes one.
import type { Correction, EarlierOutcome, Language } from './api';

/** How many come back before a scene: few enough to hold in mind while talking. */
export const BRING_BACK = 2;
/** A correction kept on the phone is dropped after this many days, as the server stops bringing its own back. */
export const KEPT_DAYS = 60;
/** The most lines of corrections a theme request carries, and the longest one (the server's `MAX_WEAK_CHARS`). */
export const KEPT_LINES_MAX = 4;
export const KEPT_LINE_CHARS = 120;

const DAY_MS = 24 * 60 * 60 * 1000;

/** The line under the ones shown before a scene. */
export const chanceLine = (n: number): string => (n === 1 ? 'Claude will give you a chance to use it.' : 'Claude will give you a chance to use both.');

/** Under the lines checked: how many of them are on the Mistakes page now. */
export const keptLine = (n: number): string => (n === 1 ? '1 correction kept in Mistakes.' : `${n} corrections kept in Mistakes.`);

/** How one went, in How it went. */
export function outcomeLine(outcome: EarlierOutcome['outcome']): string {
  switch (outcome) {
    case 'right': return 'You got it right this time.';
    case 'missed': return 'You missed it again. It comes back next time.';
    case 'unused': return "It didn't come up. It comes back next time.";
  }
}

/** The corrections shown before a conversation with how each went, in the order they were shown; none for an older server's answer. */
export function outcomesOf(shown: readonly Correction[], outcomes: readonly EarlierOutcome[] | undefined): { correction: Correction; outcome: EarlierOutcome['outcome'] }[] {
  return shown.flatMap((correction) => {
    const found = outcomes?.find((o) => o.id === correction.id);
    return found ? [{ correction, outcome: found.outcome }] : [];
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
