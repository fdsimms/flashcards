import { LANGUAGE_ORDER, LANGUAGES } from '../reader/languages';
import type { Language } from '../reader/api';
import { languageOfDeck } from '../tools/skills';
import { shiftWeek } from './week';
import { addDays, daysBetween } from './vacation';
import type { Answer } from './stats';

/**
 * Learning or maintaining, a language at a time (Settings, Languages; the owner's choice from a mock, 22 December
 * 2026). An audit found new cards coming in ten languages at once, most of them with no time beside the cards, so
 * their reviews took the time from the languages being learned. **Maintaining a language stops its new cards, new
 * skill cards and daily reading tasks (Read & Listen's server leaves it out, read_plan.py) and nothing else** (WaniKani
 * keeps its own lesson limit): its reviews go on, FSRS never hears of it, and the deck's own limit is never written,
 * so switching back to Learning gives back what was there. It enters the queue through `queueInput`'s required
 * `maintained`, so the deck list and Review agree. A limit set for today alone (Custom Study) and a running cram's
 * words still come, as the learner's own ask.
 *
 * So the language is still met outside its cards, Today's plan brings an easy text in it to listen to every
 * `EASY_TEXT_EVERY` days (`easyTextsDue`), while the plan itself is only ever in a language being learned.
 *
 * Which languages, and since which study day, are kept in the collection (src/anki/maintaining.ts), so a sync carries
 * it and the MCP's hourly skill card job (server/mcp skills.py) leaves them out too. A language not in it is Learning,
 * which is what every language starts as. Pure, so it's tested; src/ui/maintainingPref.ts shares it with the screens.
 */
export type Maintaining = ReadonlyMap<Language, string>;

export const NONE_MAINTAINED: Maintaining = new Map();

/** What stands in for a maintained deck's new card limit wherever that limit is set. */
export const NEW_WHILE_MAINTAINING = 'None while maintaining. Goes back to what it was when you switch to Learning.';

const DAY_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** The languages maintained in a kept value (`{"pl": "2026-12-22"}`), in the app's order; anything else in it is dropped. */
export function parseMaintaining(value: unknown): Map<Language, string> {
  const out = new Map<Language, string>();
  if (!value || typeof value !== 'object' || Array.isArray(value)) return out;
  const saved = value as Record<string, unknown>;
  for (const l of LANGUAGE_ORDER) {
    const since = saved[l];
    if (typeof since === 'string' && DAY_KEY.test(since)) out.set(l, since);
  }
  return out;
}

/** Whether a deck is in a language being maintained, its subdecks and its Skills deck included: what `queueInput` asks of each deck. */
export function maintainedDecks(maintaining: Maintaining): (deck: string) => boolean {
  if (!maintaining.size) return () => false;
  // Asked for every deck each time the queue is built, and reading a name goes through every language's.
  const known = new Map<string, boolean>();
  return (deck) => {
    let is = known.get(deck);
    if (is === undefined) {
      const language = languageOfDeck(deck)?.language;
      known.set(deck, is = !!language && maintaining.has(language));
    }
    return is;
  };
}

/** The languages there are cards in, in the app's order: what the Languages page lists. */
export function languagesWithCards(rows: readonly { deck: string; total: number }[]): Language[] {
  const found = new Set(rows.filter((r) => r.total > 0).map((r) => languageOfDeck(r.deck)?.language));
  return LANGUAGE_ORDER.filter((l) => found.has(l));
}

// ==== The Decks tab ====

type Row = { deck: string; depth: number };

/**
 * The Decks tab's rows in two: the decks being learned, as they are, and the ones being maintained, each language's
 * deck moved to the left edge with its subdecks under it, since the deck it's inside stays with the others.
 */
export function splitMaintained<R extends Row>(rows: readonly R[], maintained: (deck: string) => boolean): { learning: R[]; maintaining: R[] } {
  const learning: R[] = [];
  const maintaining: R[] = [];
  let top: R | undefined;
  for (const row of rows) {
    if (!maintained(row.deck)) { learning.push(row); top = undefined; continue; }
    if (!top || !row.deck.startsWith(`${top.deck}::`)) top = row;
    maintaining.push({ ...row, depth: row.depth - top.depth });
  }
  return { learning, maintaining };
}

// ==== The week, for the Languages page ====

export interface LanguageWeek {
  language: Language;
  minutes: number;
  /** New cards answered for the first time, skill cards included: maintaining stops both. */
  fresh: number;
}

/**
 * What each language took in the study week from `start`: minutes on its cards and new cards started, the most minutes
 * first. By the deck a card is in, which is what maintaining goes by, not its note's Language field.
 */
export function languageWeeks(input: { answers: readonly Answer[]; deckOf: (cardId: string) => string | undefined; languages: readonly Language[]; start: Date; dayStartsAtHour: number }): LanguageWeek[] {
  const end = shiftWeek(input.start, 1, input.dayStartsAtHour);
  const languageOf = new Map<string, Language | undefined>();
  const totals = new Map<Language, { ms: number; fresh: number }>(input.languages.map((l) => [l, { ms: 0, fresh: 0 }]));
  for (const a of input.answers) {
    if (a.preview || a.at < input.start || a.at >= end) continue;
    const deck = input.deckOf(a.cardId);
    if (!deck) continue;
    if (!languageOf.has(deck)) languageOf.set(deck, languageOfDeck(deck)?.language);
    const language = languageOf.get(deck);
    const total = language && totals.get(language);
    if (!total) continue;
    total.ms += a.takenMs;
    if (a.wasNew) total.fresh++;
  }
  return [...totals]
    .map(([language, t]) => ({ language, minutes: Math.round(t.ms / 60_000), fresh: t.fresh }))
    .sort((a, b) => b.minutes - a.minutes || b.fresh - a.fresh || LANGUAGES[a.language].name.localeCompare(LANGUAGES[b.language].name));
}

/** How many of the week's new cards the languages still being learned had, of all of them. */
export function freshKept(weeks: readonly LanguageWeek[], maintaining: Maintaining): { kept: number; all: number } {
  const sum = (list: readonly LanguageWeek[]) => list.reduce((n, w) => n + w.fresh, 0);
  return { kept: sum(weeks.filter((w) => !maintaining.has(w.language))), all: sum(weeks) };
}

// ==== The easy text every two weeks ====

export const EASY_TEXT_EVERY = 14;
/** Fewer words studied than this and the server can't write one (`EAR_MIN_WORDS`, server/reader by_ear.py), so none is promised. */
export const EASY_TEXT_WORDS = 100;
/** Turns are counted from here; any fixed day does. */
const EPOCH = '2000-01-01';

/**
 * The latest study day on or before `day` that is this language's turn. Each language has a day of its own in the two
 * weeks (3 shares no factor with 14), so with every language maintained no day has two, and every device agrees.
 */
export function easyTextTurn(language: Language, day: string): string {
  const since = daysBetween(EPOCH, day) - LANGUAGE_ORDER.indexOf(language) * 3;
  return addDays(day, -(((since % EASY_TEXT_EVERY) + EASY_TEXT_EVERY) % EASY_TEXT_EVERY));
}

export interface EasyTextInput {
  maintaining: Maintaining;
  /** The study day an easy text was last heard in a language, on this phone. */
  heard: (language: Language) => string | undefined;
  /** Whether the language has the words for one (`EASY_TEXT_WORDS`). */
  enough: (language: Language) => boolean;
}

/**
 * The languages whose easy text is waiting on `day`, the longest waiting first: their turn has come since they were
 * set to Maintaining, and none has been heard since. One heard on `day` itself still counts, so the day's plan holds still.
 */
export function easyTextsDue(input: EasyTextInput, day: string): { language: Language; turn: string }[] {
  return [...input.maintaining]
    .filter(([language]) => input.enough(language))
    .map(([language, since]) => ({ language, since, turn: easyTextTurn(language, day) }))
    .filter(({ language, since, turn }) => {
      const heard = input.heard(language);
      return turn >= since && (heard === undefined || heard < turn || heard === day);
    })
    .sort((a, b) => (a.turn < b.turn ? -1 : a.turn > b.turn ? 1 : 0))
    .map(({ language, turn }) => ({ language, turn }));
}

/**
 * The one Today's plan brings on `day`, if any. With several waiting (the app not opened for days) they take turns a
 * day at a time, so one the server can't write yet doesn't hold up the rest.
 */
export function easyTextOn(input: EasyTextInput, day: string): { language: Language; turn: string } | null {
  const due = easyTextsDue(input, day);
  return due.length ? due[daysBetween(EPOCH, day) % due.length] : null;
}

/** The next one to come, from `today` on: "Next easy text: Polish, Friday." Null with none to come. */
export function nextEasyText(input: EasyTextInput, today: string): { language: Language; day: string } | null {
  for (let i = 0; i <= EASY_TEXT_EVERY; i++) {
    const day = addDays(today, i);
    const next = easyTextOn(input, day);
    if (next && input.heard(next.language) !== day) return { language: next.language, day };
  }
  return null;
}

/** "today", "tomorrow", "Friday", or "January 4" from a week out. */
export function dayWord(day: string, today: string): string {
  const away = daysBetween(today, day);
  if (away <= 0) return 'today';
  if (away === 1) return 'tomorrow';
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', away < 7 ? { weekday: 'long' } : { month: 'long', day: 'numeric' });
}
