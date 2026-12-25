// The grammar row on the topics screen, each point's line on the Grammar screen, in words, and the
// points practiced in Read & Listen that Forms practice asks first (docs/grammar.md).
import { studyDayStart } from '../core/day';
import { noteWithExample } from '../core/grammar';
import { wordIndex } from '../core/highlight';
import type { Api, GrammarCardStage, GrammarChoice, GrammarPoint, GrammarSeen, GrammarState, PastText, TextGrammar } from './api';

/** The three choices, as the Grammar screen and Explain offer them. */
export const GRAMMAR_CHOICES: { value: GrammarChoice; label: string }[] = [
  { value: 'practice', label: 'Practice' },
  { value: 'normal', label: 'Know it' },
  { value: 'avoid', label: "Don't know it" },
];

/** A JLPT level as shown: 5 is N5, the easiest, down to 1 for N1. */
export const jlptName = (level: number) => `N${level}`;

/** The JLPT levels a language's points have, easiest first (5, 4, 3). Empty for a language with none. */
export function jlptLevels(points: GrammarPoint[]): number[] {
  return [...new Set(points.map((p) => p.jlpt).filter((n): n is number => n !== undefined))].sort((a, b) => b - a);
}

/**
 * The level "I know through N_" describes right now, or null when the choices match none: every
 * point at that level or easier is Know it or Practice, every harder one Don't know it
 * (the server's `level_choices`). A point with no level doesn't count either way.
 */
export function knownThroughLevel(points: GrammarPoint[]): number | null {
  const leveled = points.filter((p) => p.jlpt !== undefined);
  return jlptLevels(points).find((n) => leveled.every((p) => (p.jlpt! >= n ? p.state === 'normal' || p.state === 'practice' : p.state === 'avoid'))) ?? null;
}

/** How many points a language may practice at once when the server doesn't say (its MAX_PRACTICE). */
export const DEFAULT_MAX_PRACTICE = 2;

/**
 * The choices for one point, with Practice turned off when `practicing` points already fill the
 * limit and this one isn't among them: the server refuses it, so it isn't offered.
 */
export function grammarChoiceOptions(name: string, state: GrammarState, practicing: number, max: number) {
  const full = state !== 'practice' && practicing >= max;
  return GRAMMAR_CHOICES.map((s) => ({ ...s, accessibilityLabel: `${name}: ${s.label}`, disabled: s.value === 'practice' && full }));
}

/** A point's choice in a word or two, beside its name: "Preterite · Practicing". */
export function grammarStateWord(state: GrammarState): string {
  return { practice: 'Practicing', normal: 'Know it', avoid: "Don't know it", unset: 'Not set' }[state];
}

/**
 * What a point's tag says beside its name, or null for none. One whose grammar card is being learned is Practicing or
 * Learning, never Know it: everyday grammar is let into texts from the start (the catalog's `known`), which read as
 * "Know it" on a card three reviews old. One whose card isn't started says nothing unless texts treat it some way.
 */
export function grammarTagWord(state: GrammarState, card: GrammarCardStage | null | undefined): string | null {
  if (card === 'learning' && state !== 'practice') return 'Learning';
  return card && state === 'unset' ? null : grammarStateWord(state);
}

/** Whether what texts do with a point (`state`) is its card's doing, and not the catalog's or a choice from before the card was started. */
export function setByCard(state: GrammarState, card: GrammarCardStage | null | undefined): boolean {
  return (card === 'settled' && state === 'normal') || (card === 'learning' && state === 'practice');
}

/** Why a word in a text is marked as grammar, in its popup. Null for a known point worked in: it needs nothing from the reader. */
export function grammarNoteLine(g: TextGrammar): string | null {
  const note = noteWithExample(g);
  const about = `${g.name}. ${note}.`;
  if (g.role === 'practice') return `Grammar you're practicing: ${about}`;
  if (g.role === 'avoid') return `${g.name}, which you don't know yet, slipped in here. ${note}.`;
  if (g.role !== 'unset') return null;
  return `${g.card === 'new' ? "Grammar you haven't learned yet" : g.card ? "Grammar you're learning" : "Grammar you haven't marked yet"}: ${about}`;
}

const plural = (n: number) => (n === 1 ? 'point' : 'points');
const times = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function grammarSummary(points: GrammarPoint[]): string {
  if (points.length === 0) return 'None for this language yet';
  const practicing = points.filter((p) => p.state === 'practice').length;
  const unknown = points.filter((p) => p.state === 'avoid').length;
  const parts = [
    practicing > 0 ? `Practicing ${practicing} ${plural(practicing)}` : null,
    unknown > 0 ? `${unknown} not known yet` : null,
  ].filter(Boolean);
  return parts.length > 0 ? parts.join(', ') : 'Nothing chosen';
}

/** "today", "yesterday", "9 days ago", by study days. */
export function daysAgo(at: Date, now: Date, dayStartsAtHour: number): string {
  const days = Math.round((studyDayStart(now, dayStartsAtHour).getTime() - studyDayStart(at, dayStartsAtHour).getTime()) / 86400000);
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
}

/**
 * How often a point came up in the texts read to the end, for under its name: "In 9 texts you
 * read (23 times), last today". `brief` leaves out the count of uses (the "Seen least" card).
 * Null when the server sent no counts (one older than them).
 */
export function seenLine(
  seen: GrammarSeen | undefined,
  state: GrammarState,
  now: Date,
  dayStartsAtHour: number,
  brief = false,
): string | null {
  if (!seen) return null;
  const when = seen.last ? daysAgo(new Date(seen.last), now, dayStartsAtHour) : null;
  if (state === 'avoid') {
    return seen.texts === 0 || !when
      ? 'Kept out of texts'
      : `Kept out of texts. Slipped into ${times(seen.texts, 'text', 'texts')} you read, last ${when}`;
  }
  return seen.texts === 0 || !when
    ? "Not in any text you've read yet"
    : `In ${times(seen.texts, 'text', 'texts')} you read${brief ? '' : ` (${times(seen.uses, 'time', 'times')})`}, last ${when}`;
}

/** How long Forms practice waits for the choices before going on without them. */
export const CHOICES_WAIT_MS = 3000;

/**
 * The ids of the points set to Practice, in every language, for Forms practice. Empty with Read &
 * Listen off, when its server can't be reached, or after `waitMs`: practice then goes on as it
 * would without them, rather than waiting on the network.
 */
export async function practicingPoints(api: Pick<Api, 'grammarChoices'> | null, waitMs = CHOICES_WAIT_MS): Promise<Set<string>> {
  if (!api) return new Set();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), waitMs); });
  try {
    const got = await Promise.race([api.grammarChoices().catch(() => null), late]);
    return new Set(Object.entries(got?.choices ?? {}).filter(([, state]) => state === 'practice').map(([id]) => id));
  } finally {
    clearTimeout(timer);
  }
}

/**
 * An example line split so the words the server's finder matched can be underlined: each match
 * found in turn, ignoring case (the server lowercases a spaced language's words), from where the
 * last one ended, as a whole word in a spaced script (`wordIndex`). A match it can't find is left
 * out rather than guessed at.
 */
export function markedParts(line: string, words: string[]): { text: string; marked: boolean }[] {
  const out: { text: string; marked: boolean }[] = [];
  const lower = line.toLocaleLowerCase();
  let at = 0;
  for (const w of words) {
    const i = wordIndex(lower, w.toLocaleLowerCase(), at);
    if (i < 0 || w.toLocaleLowerCase().length !== w.length) continue;
    if (i > at) out.push({ text: line.slice(at, i), marked: false });
    out.push({ text: line.slice(i, i + w.length), marked: true });
    at = i + w.length;
  }
  if (at < line.length) out.push({ text: line.slice(at), marked: false });
  return out;
}

/**
 * What the reader needs to open a text an example came from. The reader fetches the text by id, so the
 * rest (rating, when it was read, coverage) is never shown from here and is left empty.
 */
export function exampleSource(example: { text_id: number; title: string }): PastText {
  return { id: example.text_id, topic: '', title: example.title, rating: null, read_at: '', coverage: 0, form: 'story' };
}

/** How many examples a point's page shows at once. */
export const EXAMPLES_SHOWN = 3;

/** Whether there are more texts using the point than the examples shown, so Shuffle would show others. */
export function canShuffleExamples(seen: GrammarSeen | undefined, shown: number): boolean {
  return !!seen && seen.texts > shown;
}
