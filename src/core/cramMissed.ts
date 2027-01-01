import type { Language, WritingVerdict } from '../reader/api';
import { lineRight } from '../reader/notMistake';
import { cramEnd, dayName, isRunning, textKey, type Cram, type CramPhrase } from './cram';
import { MAX_PHRASES, phraseIsUsed, phraseKey } from './cramPhrases';

/**
 * Lines got wrong in Situations, taken to the next lesson: each is a phrase of the cram (`CramPhrase`)
 * with what the learner said (`youSaid`) beside it said right, so it comes up in the cram's practice and
 * is checked off in its lesson like any phrase. Nothing here writes a note or grades a card.
 */
export type MissedLine = CramPhrase & { youSaid: string };

/**
 * The corrected lines of a conversation's feedback that can go on a cram: a phrase needs its meaning, so one
 * that came with none is left out, and a line corrected to the same words twice is one, the later one.
 */
export function missedLines(lines: readonly { index: number; verdict: WritingVerdict; dismissed?: boolean; corrected: string; meant?: string; corrected_english?: string }[], said: ReadonlyMap<number, string>): MissedLine[] {
  const found = new Map<string, MissedLine>();
  for (const l of lines) {
    const youSaid = said.get(l.index)?.trim();
    // What the corrected line means, which can be more than what was said wrong did (an older server sends only that).
    const english = l.corrected_english?.trim() || l.meant?.trim();
    if (lineRight(l) || !youSaid || !l.corrected.trim() || !english) continue;
    found.set(textKey(l.corrected), { text: l.corrected.trim(), english, youSaid });
  }
  return [...found.values()];
}

/**
 * The cram with these lines on it. One already there as a phrase takes what was said wrong and is to be said
 * again (its check mark comes off); the rest go on the end, and none past `MAX_PHRASES`: `full` counts those.
 */
export function addMissedLines(cram: Cram, lines: readonly MissedLine[]): { cram: Cram; full: number } {
  const phrases = [...(cram.phrases ?? [])];
  const again = new Set<string>();
  let full = 0;
  for (const line of lines) {
    const at = phrases.findIndex((p) => phraseKey(p) === phraseKey(line));
    if (at >= 0) {
      phrases[at] = { ...phrases[at], youSaid: line.youSaid };
      again.add(phraseKey(line));
    } else if (phrases.length >= MAX_PHRASES) full++;
    else phrases.push(line);
  }
  return { cram: { ...cram, phrases, ...(cram.usedPhrases ? { usedPhrases: cram.usedPhrases.filter((k) => !again.has(k)) } : {}) }, full };
}

/** Whether these lines are all on the cram as they were said here, so the button isn't offered twice. */
export const hasMissedLines = (cram: Pick<Cram, 'phrases'>, lines: readonly MissedLine[]): boolean =>
  lines.every((l) => (cram.phrases ?? []).some((p) => phraseKey(p) === phraseKey(l) && p.youSaid === l.youSaid));

/** The cram's phrases apart: the lines to get right, and the others. */
export function phrasesByKind(cram: Pick<Cram, 'phrases'>): { missed: CramPhrase[]; others: CramPhrase[] } {
  const all = cram.phrases ?? [];
  return { missed: all.filter((p) => p.youSaid), others: all.filter((p) => !p.youSaid) };
}

/** The lesson page's heading over them: "Lines to get right (0 of 2 said)". */
export const missedHeading = (cram: Cram, missed: readonly CramPhrase[]): string =>
  `Lines to get right (${missed.filter((p) => phraseIsUsed(cram, p)).length} of ${missed.length} said)`;

/** Under each: "You said: ...". */
export const youSaidText = (phrase: Pick<CramPhrase, 'youSaid'>): string | undefined => (phrase.youSaid ? `You said: ${phrase.youSaid}` : undefined);

/** The cram the lines go on: the soonest one still running in the language, or none, when a new one is planned for them. */
export function nextLesson(crams: readonly Cram[], languageOf: (cram: Cram) => Language | undefined, language: Language, now: Date, dayStartsAtHour: number): Cram | undefined {
  return crams
    .filter((c) => isRunning(c, now, dayStartsAtHour) && languageOf(c) === language)
    .sort((a, b) => cramEnd(a, dayStartsAtHour).getTime() - cramEnd(b, dayStartsAtHour).getTime())[0];
}

/** The button under How it went's corrections: what it does, and which lesson it is for (`cram` undefined: none is planned). */
export function lessonButton(count: number, cram: Cram | undefined, now: Date, dayStartsAtHour: number): { label: string; hint: string } {
  if (!cram) return { label: `Plan a lesson with ${count === 1 ? 'this line' : `these ${count} lines`}`, hint: 'You choose the day next' };
  return { label: `Add ${count === 1 ? '1 corrected line' : `${count} corrected lines`} to your lesson`, hint: `${cram.name} ${onDay(cram, now, dayStartsAtHour)}` };
}

/** Once they're on it: "2 lines added to Thai lesson on Thursday." and how many didn't fit. */
export function addedText(count: number, full: number, cram: Cram, now: Date, dayStartsAtHour: number): string {
  const added = count - full;
  const where = `${cram.name} ${onDay(cram, now, dayStartsAtHour)}`;
  const first = added ? `${added === 1 ? '1 line' : `${added} lines`} added to ${where}.` : `Nothing was added to ${where}.`;
  return full ? `${first} ${full === 1 ? "1 didn't" : `${full} didn't`} fit: a cram holds ${MAX_PHRASES} phrases.` : first;
}

/** "today", "tomorrow", "on Thursday", "on Nov 28". */
function onDay(cram: Cram, now: Date, dayStartsAtHour: number): string {
  const day = dayName(cram, now, dayStartsAtHour);
  return day === 'Today' || day === 'Tomorrow' ? day.toLowerCase() : `on ${day}`;
}

/** The lines as a route parameter, for the new cram's screen, and back; anything unreadable is left out. */
export const missedParam = (lines: readonly MissedLine[]): string => JSON.stringify(lines);
export function missedOfParam(raw: string | undefined): MissedLine[] {
  try {
    const list: unknown = raw ? JSON.parse(raw) : [];
    return (Array.isArray(list) ? list : []).flatMap((v: Partial<MissedLine> | null) =>
      (v && [v.text, v.english, v.youSaid].every((t) => typeof t === 'string' && t.trim()) ? [{ text: v.text!, english: v.english!, youSaid: v.youSaid! }] : []));
  } catch {
    return [];
  }
}
