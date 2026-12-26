// The weekly review (docs/read-and-listen/architecture.md, "Weekly review"): a study week in one
// language, Monday's study day to the next Monday's, read back from what's already kept. The cards'
// side is worked out here from the review history (words learned and kept, new words started, the
// days studied, the time on cards, the reasons given on Again); the server adds time read, heard and
// spoken, and grammar drill and journal misses (`GET /api/week`). The misses are put under one name
// each (`missThemes`), and one with a drill can be the next week's focus, which Today's plan offers
// first (`focusDrill`, src/tools/plan.ts). Nothing here changes a card's schedule: it only reads. Pure,
// so it's tested.
import { CONFUSED_REASON } from './confusedPairs';
import { addCalendarDays, dayKeyOf, studyDayKey, studyDayStart } from './day';
import { grammarPoint } from './grammar';
import { hasDrill } from './grammarDrills';
import { HEARING, HEARING_FOR_MISS } from '../tools/hearing';
import type { Language } from '../reader/api';
import { GURU_INTERVAL_DAYS } from './progress';
import type { Answer } from './stats';

export const WEEK_DAYS = 7;

/** The start of the study week `date` falls in: Monday's study day (from its "next day starts at" hour). */
export function studyWeekStart(date: Date, dayStartsAtHour: number): Date {
  const day = studyDayStart(date, dayStartsAtHour);
  return studyDayStart(addCalendarDays(day, -((day.getDay() + 6) % 7)), dayStartsAtHour);
}

/** The start of the study week `weeks` after (or before, when negative) the one starting at `start`. */
export function shiftWeek(start: Date, weeks: number, dayStartsAtHour: number): Date {
  return studyDayStart(addCalendarDays(start, weeks * WEEK_DAYS), dayStartsAtHour);
}

/** A week's key: its Monday's date (2026-11-23). */
export const weekKey = (start: Date): string => dayKeyOf(start);

/** "November 23 to 29", or "November 30 to December 6" across a month. */
export function weekRange(start: Date): string {
  const last = addCalendarDays(start, WEEK_DAYS - 1);
  const month = (d: Date) => d.toLocaleDateString('en-US', { month: 'long' });
  return start.getMonth() === last.getMonth()
    ? `${month(start)} ${start.getDate()} to ${last.getDate()}`
    : `${month(start)} ${start.getDate()} to ${month(last)} ${last.getDate()}`;
}

export type CardWeek = {
  /** Words whose card reached a week's interval for the first time (the line a progress gate counts as no longer in progress). */
  learned: number;
  /** New cards answered for the first time. */
  started: number;
  /** Answers to review cards, and how many of them passed (Hard or better). */
  reviews: number;
  passed: number;
  /** Every answer, and each study day's (Monday first) count. */
  answers: number;
  days: number[];
  takenMs: number;
  /** The reasons given on Again, by MissReason key (a missed sense counts as `meaning`). */
  misses: Map<string, number>;
};

/**
 * The week's cards in one language: `answers` from the review history (`answersFrom`, reaching back
 * before the week so a card that reached a week earlier isn't counted as learned now), `cardIds` the
 * language's cards.
 */
export function cardWeek(input: { answers: readonly Answer[]; cardIds: ReadonlySet<string>; start: Date; dayStartsAtHour: number }): CardWeek {
  const { start, dayStartsAtHour } = input;
  const end = shiftWeek(start, 1, dayStartsAtHour);
  const dayKeys = Array.from({ length: WEEK_DAYS }, (_, i) => studyDayKey(addCalendarDays(start, i), dayStartsAtHour));
  const out: CardWeek = { learned: 0, started: 0, reviews: 0, passed: 0, answers: 0, days: dayKeys.map(() => 0), takenMs: 0, misses: new Map() };
  const byCard = new Map<string, Answer[]>();
  for (const a of input.answers) {
    if (!input.cardIds.has(a.cardId) || a.preview || a.at >= end) continue;
    (byCard.get(a.cardId) ?? byCard.set(a.cardId, []).get(a.cardId)!).push(a);
  }
  for (const list of byCard.values()) {
    list.sort((a, b) => a.at.getTime() - b.at.getTime());
    let reached = false;
    for (const a of list) {
      const before = (a.lastIntervalDays ?? 0) >= GURU_INTERVAL_DAYS;
      const after = (a.intervalDays ?? 0) >= GURU_INTERVAL_DAYS;
      if (a.at >= start) {
        if (!reached && !before && after) out.learned++;
        out.answers++;
        out.takenMs += a.takenMs;
        if (a.wasNew) out.started++;
        if (a.kind === 'review') { out.reviews++; if (a.rating > 1) out.passed++; }
        const day = dayKeys.indexOf(studyDayKey(a.at, dayStartsAtHour));
        if (day >= 0) out.days[day]++;
        if (a.miss) {
          const key = a.miss.startsWith('sense:') ? 'meaning' : a.miss;
          out.misses.set(key, (out.misses.get(key) ?? 0) + 1);
        }
      }
      if (before || after) reached = true;
    }
  }
  return out;
}

/** The languages answered in during [start, end), most answers first (`languageOf` a card's, undefined for none). */
export function weekLanguages(answers: readonly Answer[], languageOf: (cardId: string) => string | undefined, start: Date, end: Date): { language: string; answers: number }[] {
  const counts = new Map<string, number>();
  for (const a of answers) {
    if (a.at < start || a.at >= end || a.preview) continue;
    const language = languageOf(a.cardId);
    if (language) counts.set(language, (counts.get(language) ?? 0) + 1);
  }
  return [...counts].map(([language, n]) => ({ language, answers: n })).sort((a, b) => b.answers - a.answers || a.language.localeCompare(b.language));
}

/** A Forms practice miss's reason: a gender asked, else an ending. */
export const formsReason = (key: string): 'gender' | 'endings' => (key === 'field:Gender' ? 'gender' : 'endings');

/** Forms practice misses in [start, end) for the notes `mine` says are the language's (`formsReason`). */
export function formsMisses(records: readonly { noteId: string; key: string; correct: boolean; practicedAt: string }[], mine: (noteId: string) => boolean, start: Date, end: Date): { endings: number; gender: number } {
  const out = { endings: 0, gender: 0 };
  for (const r of records) {
    const at = new Date(r.practicedAt);
    if (r.correct || at < start || at >= end || !mine(r.noteId)) continue;
    out[formsReason(r.key) === 'gender' ? 'gender' : 'endings']++;
  }
  return out;
}

/**
 * The phone's misses as the server counts them (`GET /api/week`'s `misses`, every device's): the reasons
 * given on Again by key (a missed sense counts as `meaning`, as `cardWeek` counts it), and Forms practice's.
 */
export function serverMisses(misses: readonly { source: string; reason: string; count: number }[]): { cards: Map<string, number>; forms: { endings: number; gender: number } } {
  const cards = new Map<string, number>();
  const forms = { endings: 0, gender: 0 };
  for (const m of misses) {
    if (m.source === 'forms') forms[m.reason === 'gender' ? 'gender' : 'endings'] += m.count;
    else if (m.source === 'card') {
      const key = m.reason.startsWith('sense:') ? 'meaning' : m.reason;
      cards.set(key, (cards.get(key) ?? 0) + m.count);
    }
  }
  return { cards, forms };
}

/** The share of reviews passed, or null with none. */
export const keptShare = (week: Pick<CardWeek, 'reviews' | 'passed'>): number | null => (week.reviews ? week.passed / week.reviews : null);

export type MissSource = 'cards' | 'grammar' | 'forms' | 'journal' | 'situations' | 'sentences' | 'talk' | 'replies';
export type MissTheme = { key: string; label: string; count: number; sources: MissSource[] };

/** What each reason given on Again is counted under. Keys not here (none today) keep their own. */
export const CARD_THEMES: Record<string, { key: string; label: string }> = {
  tone: { key: 'tone', label: 'Tones' },
  'vowel-length': { key: 'vowel-length', label: 'Vowel length' },
  'similar-letter': { key: 'similar-letter', label: 'Similar letters' },
  spelling: { key: 'spelling', label: 'Spelling' },
  classifier: { key: 'classifier', label: 'Classifiers' },
  meaning: { key: 'meaning', label: 'Meanings' },
  gender: { key: 'gender', label: 'Gender' },
  stress: { key: 'stress', label: 'Stress' },
  ending: { key: 'endings', label: 'Endings' },
  reading: { key: 'reading', label: 'Readings' },
  pitch: { key: 'pitch', label: 'Pitch accent' },
  [CONFUSED_REASON]: { key: 'confused', label: 'Mixed-up words' },
};

/** The journal's general kinds that are one of the themes above (server journal.py GENERAL); a case ending by its case is `case:<case>`. */
export const JOURNAL_THEMES: Record<string, string> = { case: 'endings', gender: 'gender', spelling: 'spelling' };

/** A kind of mistake the journal, Situations, Sentences, One-minute talk or a Replying card corrected (server journal.py's kinds), counted. */
export type Corrected = { kind: string; name: string; point: string | null; count: number };

/** What a corrected mistake is counted under: a grammar point's under that point, a case ending under Endings, or its own kind. */
export function correctedTheme(c: Pick<Corrected, 'kind' | 'name' | 'point'>): { key: string; label: string } {
  if (c.point) return { key: `grammar:${c.point}`, label: c.name };
  const general = JOURNAL_THEMES[c.kind.startsWith('case:') ? 'case' : c.kind];
  return general ? { key: general, label: Object.values(CARD_THEMES).find((t) => t.key === general)!.label } : { key: `journal:${c.kind}`, label: c.name };
}

/**
 * Every miss of the week under one name each, most first: the reasons given on Again, grammar drill
 * misses (by point), forms practice misses (endings, or gender), and what the journal, Situations,
 * Sentences, One-minute talk and Replying cards corrected (`correctedTheme`).
 */
export function missThemes(input: {
  cards: ReadonlyMap<string, number>;
  forms: { endings: number; gender: number };
  grammar: readonly { point: string; name: string; misses: number }[];
  journal: readonly Corrected[];
  situations: readonly Corrected[];
  sentences: readonly Corrected[];
  talk: readonly Corrected[];
  replies: readonly Corrected[];
}): MissTheme[] {
  const themes = new Map<string, MissTheme>();
  const add = (key: string, label: string, count: number, source: MissSource) => {
    if (count <= 0) return;
    const t = themes.get(key) ?? themes.set(key, { key, label, count: 0, sources: [] }).get(key)!;
    t.count += count;
    if (!t.sources.includes(source)) t.sources.push(source);
  };
  for (const [reason, count] of input.cards) {
    const theme = CARD_THEMES[reason] ?? { key: reason, label: reason };
    add(theme.key, theme.label, count, 'cards');
  }
  add('endings', CARD_THEMES.ending.label, input.forms.endings, 'forms');
  add('gender', CARD_THEMES.gender.label, input.forms.gender, 'forms');
  for (const g of input.grammar) add(`grammar:${g.point}`, g.name, g.misses, 'grammar');
  for (const source of ['journal', 'situations', 'sentences', 'talk', 'replies'] as const) {
    for (const c of input[source]) {
      const theme = correctedTheme(c);
      add(theme.key, theme.label, c.count, source);
    }
  }
  return [...themes.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

/** Where each source's misses are, for a theme's line ("grammar drills and cards"). */
export function sourcesText(sources: readonly MissSource[]): string {
  const names: Record<MissSource, string> = { cards: 'cards', grammar: 'grammar drills', forms: 'forms practice', journal: 'your journal', situations: 'Situations', sentences: 'Sentences', talk: 'One-minute talk', replies: 'Replying cards' };
  const list = sources.map((s) => names[s]);
  return list.length <= 1 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
}

/** The drill a focus opens: a screen and its params. */
export type FocusDrill = { pathname: '/tool' | '/forms-practice'; params: Record<string, string> };

/**
 * The drill for a theme, or null when it has none (a meaning, spelling, a journal kind that isn't a
 * grammar point): only a theme with one can be the week's focus. `deck` is the language's deck, for
 * forms practice.
 */
export function focusDrill(key: string, language: string, deck: string | undefined): FocusDrill | null {
  if (key.startsWith('grammar:')) {
    const id = key.slice('grammar:'.length);
    const point = grammarPoint(id);
    if (!point) return null;
    if (hasDrill(id)) return { pathname: '/tool', params: { id: 'grammar', points: JSON.stringify([id]) } };
    return point.forms.length && deck ? { pathname: '/forms-practice', params: { deck, groups: JSON.stringify(point.forms) } } : null;
  }
  if (key === 'endings') return deck ? { pathname: '/forms-practice', params: { deck } } : null;
  if (key === 'gender') return deck ? { pathname: '/forms-practice', params: { deck, groups: JSON.stringify(['gender']) } } : null;
  // A sound Hearing sounds practices in the language (Thai and Norwegian tones, Thai vowel length), as Review's session end offers it.
  const group = HEARING_FOR_MISS[language as Language]?.[key];
  if (group && HEARING[language as Language]) return { pathname: '/tool', params: { id: 'hearing', language, group } };
  return null;
}

type FocusChoice = { key: string; label: string; week: string };

/**
 * A focus chosen on the review: a theme, for the week it was chosen in (it lapses when that week ends).
 * `next` is one chosen ahead for a later week (the weekly test's results), kept beside the one in use.
 */
export type WeekFocus = FocusChoice & { next?: FocusChoice };

const choiceOf = (f: Partial<FocusChoice> | undefined | null): FocusChoice | null =>
  (typeof f?.key === 'string' && typeof f.label === 'string' && typeof f.week === 'string' ? { key: f.key, label: f.label, week: f.week } : null);

/** The kept focuses, by language, with any that don't read left out. */
export function parseWeekFocus(raw: string | null): Record<string, WeekFocus> {
  try {
    const parsed: unknown = JSON.parse(raw ?? '{}');
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Record<string, WeekFocus> = {};
    for (const [language, f] of Object.entries(parsed as Record<string, Partial<WeekFocus>>)) {
      const focus = choiceOf(f);
      const next = choiceOf(f?.next);
      if (focus) out[language] = next ? { ...focus, next } : focus;
    }
    return out;
  } catch {
    return {};
  }
}

const choices = (f: WeekFocus | undefined): FocusChoice[] => [choiceOf(f), choiceOf(f?.next)].filter((x) => x !== null);

/** A language's focus for the week starting at `week`, if one was chosen for it. */
export function activeFocus(focuses: Readonly<Record<string, WeekFocus>>, language: string, week: string): FocusChoice | null {
  return choices(focuses[language]).find((f) => f.week === week) ?? null;
}

/**
 * What's kept for a language after `chosen` is set in the week starting at `thisWeek` (null clears this
 * week's): one chosen for a later week leaves this week's in use, and one for this week leaves the later
 * one waiting. The MCP does the same (`with_focus` in server/mcp/franki_mcp/week.py).
 */
export function withFocus(kept: WeekFocus | undefined, chosen: FocusChoice | null, thisWeek: string): WeekFocus | null {
  const ahead = chosen !== null && chosen.week > thisWeek;
  const now = ahead ? choices(kept).find((f) => f.week === thisWeek) ?? null : chosen;
  const next = ahead ? chosen : choices(kept).find((f) => f.week > thisWeek) ?? null;
  return now && next ? { ...now, next } : now ?? next;
}
