import { isOmnilanguage, speechLangFor } from './cards';
import { CONFUSED_REASON } from './confusedPairs';
import type { Note } from './types';

/**
 * What was wrong when a card was answered Again, and the reminder it brings back: "Last time: tone
 * was wrong". The reason is chosen from Again's menu in Review, is kept on that answer's review row
 * (`ReviewLogEntry.miss`), and never changes the rating or the schedule. Franki's own: it isn't
 * written into the Anki collection.
 *
 * Pure: the screen gathers the inputs. Which reminder a card shows is read from its answers each
 * time, never stored, so undoing an answer takes its reason back with it.
 */

export interface MissReason {
  /** Kept on the review row. Never renamed: old rows carry it. */
  key: string;
  /** The menu item and, lowercased, the reminder. */
  label: string;
  /** The reminder's own wording, for a reason that isn't something that "was wrong" ("mixed up with another word"). */
  reminder?: string;
}

const MEANING: MissReason = { key: 'meaning', label: 'Meaning' };

/** Thai only, and only on a note that has a classifier to get wrong (`missReasonsFor` drops it otherwise). */
const CLASSIFIER_REASON = 'classifier';
const CLASSIFIER: MissReason = { key: CLASSIFIER_REASON, label: 'Classifier' };

const THAI: MissReason[] = [
  { key: 'tone', label: 'Tone' },
  { key: 'vowel-length', label: 'Vowel length' },
  { key: 'similar-letter', label: 'Similar letter' },
  { key: 'spelling', label: 'Spelling' },
  CLASSIFIER,
  MEANING,
];

const GENDERED: MissReason[] = [
  { key: 'gender', label: 'Gender' },
  { key: 'stress', label: 'Stress' },
  { key: 'ending', label: 'Ending' },
  MEANING,
];

// Languages where stress isn't the usual slip: gender, the written form (Spanish accents, French
// spelling, Polish ó/u, rz/ż, ą/ę), and the ending a verb or noun takes. Polish stress is
// fixed (the second-to-last syllable), so it's never why a Polish word was missed.
const WRITTEN: MissReason[] = [
  { key: 'gender', label: 'Gender' },
  { key: 'spelling', label: 'Spelling' },
  { key: 'ending', label: 'Ending' },
  MEANING,
];

// Norwegian's as the written languages', with its word tone: two words can differ by tone alone
// (bønder, farmers, and bønner, beans), and Hearing sounds practices it (src/tools/norwegian/hearing.ts).
const NORWEGIAN: MissReason[] = [
  { key: 'gender', label: 'Gender' },
  { key: 'spelling', label: 'Spelling' },
  { key: 'ending', label: 'Ending' },
  { key: 'tone', label: 'Tone' },
  MEANING,
];

const JAPANESE: MissReason[] = [
  { key: 'reading', label: 'Reading' },
  { key: 'pitch', label: 'Pitch accent' },
  MEANING,
];

/**
 * The reasons offered, by the language's code. A fixed list for now; a language with none gets a
 * plain Again button. Add a language here, not in a screen.
 */
const REASONS_BY_LANGUAGE: Record<string, MissReason[]> = {
  th: THAI,
  de: GENDERED,
  pl: WRITTEN,
  ru: GENDERED,
  el: GENDERED,
  es: WRITTEN,
  fr: WRITTEN,
  nb: NORWEGIAN,
  ja: JAPANESE,
};

/**
 * Last in every language's list: it offers to link the word to the one it was mixed up with
 * (src/core/confusedPairs.ts), so it applies to every language.
 */
const CONFUSED: MissReason = { key: CONFUSED_REASON, label: 'Mixed up with another word', reminder: 'mixed up with another word' };

/** The reasons Again's menu offers for this note: only Omnilanguage notes, the language's own list and then the mix-up. */
export function missReasonsFor(note: Note): MissReason[] {
  if (!isOmnilanguage(note)) return [];
  const code = speechLangFor(note)?.split('-')[0];
  const own = (code && REASONS_BY_LANGUAGE[code]) || [];
  // A classifier can only be wrong on a word that has one, or on a classifier itself.
  const hasClassifier = !!(note.fields.Classifier ?? '').trim() || (note.fields.PartOfSpeech ?? '').toLowerCase() === 'classifier';
  return [...own.filter((r) => r.key !== CLASSIFIER_REASON || hasClassifier), CONFUSED];
}

/** How many answers in a row without a reason it takes for its reminder to go. */
export const MISS_CLEAR_AFTER = 2;

/** A card's answers, oldest first: the reason chosen with each, if any. */
export type MissAnswers = (string | undefined)[];

/**
 * The reasons still to remind about, the most recently missed first: a reason stays until
 * `MISS_CLEAR_AFTER` answers have come after the last time it was chosen, and choosing it again
 * starts the count over.
 */
export function activeMisses(answers: MissAnswers): string[] {
  const last = new Map<string, number>();
  answers.forEach((miss, i) => { if (miss) last.set(miss, i); });
  return [...last]
    .filter(([, i]) => answers.length - 1 - i < MISS_CLEAR_AFTER)
    .sort((a, b) => b[1] - a[1])
    .map(([key]) => key);
}

/**
 * The reminder under a card's front, or null when there is nothing to say. A reason the note's
 * language no longer offers is left out rather than shown with no name.
 */
export function missReminder(answers: MissAnswers, offered: MissReason[]): string | null {
  const active = activeMisses(answers)
    .map((key) => offered.find((r) => r.key === key))
    .filter((r): r is MissReason => !!r);
  if (!active.length) return null;
  // One reason per answer and a window of `MISS_CLEAR_AFTER` answers: never more than two at once.
  const wrong = active.filter((r) => !r.reminder).map((r) => r.label.toLowerCase());
  const parts = [
    ...(wrong.length ? [`${wrong.join(' and ')} ${wrong.length === 1 ? 'was' : 'were'} wrong`] : []),
    ...active.filter((r) => r.reminder).map((r) => r.reminder!),
  ];
  return `Last time: ${parts.join(', ')}`;
}

/** Every card's answers, as the screen keeps them while it's open. */
export type MissLog = Map<string, MissAnswers>;

/** The log with one more answer on the card (`miss` undefined for one without a reason). */
export function withAnswer(log: MissLog, cardId: string, miss: string | undefined): MissLog {
  const out = new Map(log);
  out.set(cardId, [...(log.get(cardId) ?? []), miss]);
  return out;
}

/** The log with the card's latest answer taken back, as an undo does. */
export function withoutLastAnswer(log: MissLog, cardId: string): MissLog {
  const answers = log.get(cardId);
  if (!answers?.length) return log;
  const out = new Map(log);
  out.set(cardId, answers.slice(0, -1));
  return out;
}
