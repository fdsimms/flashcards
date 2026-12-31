import { aspectOfTags, otherAspect } from './aspectTags';
import { cuesAspect, isOmnilanguage, speechLangFor } from './cards';
import { headword, withoutArticle } from './forms';
import { htmlToText } from './html';
import { sharesStem } from './answerMask';
import { noteLanguage } from './lookalikes';
import { withoutNumber } from './senseMarks';
import { atOnce } from './slices';
import type { Note } from './types';

/**
 * Synonyms: Omnilanguage notes in one language with the same Meaning (esperar and aguardar, both
 * "to wait"; WaniKani's 大きい and 大きな, both "big"). A reverse card shows only the meaning, so
 * without help the learner can't tell which of them is wanted, and gives the other one. The
 * reverse card's front says which (`wantedLine`): the note's own part of speech and register
 * when they set it apart, else the other words it isn't ("Not: aguardar").
 */

/** What a line that names words starts with; the card sets it apart from the words (`CardSide`). */
export const NOT_PREFIX = 'Not: ';

/** How many of the other words "Not:" names before counting the rest. */
const MAX_NAMED = 3;

/**
 * A Meaning as the set of meanings it lists: markup stripped, lower case, split on ";", "," and
 * line breaks, each one trimmed with its spaces collapsed and without its number ("1. beef"). A bracket that narrows a gloss ("to
 * spend (time)") is left out, so it still matches the plain "to spend"; a part that is only a
 * bracket is kept as written.
 */
export function meaningSet(meaning: string): Set<string> {
  const text = htmlToText(meaning).toLocaleLowerCase();
  const split = (s: string) => s.split(/[;,\n]/).map((p) => withoutNumber(p.replace(/\s+/g, ' '))).filter(Boolean);
  const bare = split(text.replace(BRACKETS, ''));
  return new Set(bare.length ? bare : split(text));
}

const BRACKETS = /\s*\([^()]*\)/g;

/** The brackets of a Meaning, as written, to tell "to spend (money)" from a plain "to spend". */
const bracketsOf = (note: Note): string => (htmlToText(note.fields.Meaning ?? '').toLocaleLowerCase().match(BRACKETS) ?? []).map((b) => b.trim()).join(' ');

const isSubset = (a: Set<string>, b: Set<string>) => [...a].every((x) => b.has(x));

/** Two Meanings are the same when their sets of meanings are equal or one holds the other ("to wait" and "to wait; to hope"). */
export function sameMeaning(a: Set<string>, b: Set<string>): boolean {
  return a.size > 0 && b.size > 0 && (isSubset(a, b) || isSubset(b, a));
}

/** The word as "Not:" names it: the Entry as text, without its article. */
export function bareEntry(note: Note): string {
  return withoutArticle(headword(note), speechLangFor(note));
}

/**
 * Each Omnilanguage note's synonyms, by note id: the other notes in its language whose Meaning is
 * the same (`sameMeaning`). A note with the same word (a duplicate or a homograph) isn't one: it
 * asks for the same answer. Notes with none aren't in the map.
 */
export const synonymIndex = (notes: Iterable<Note>): Map<string, Note[]> => atOnce(synonymIndexSteps(notes));

/** `synonymIndex` a note at a time (`inSlices`). */
function* synonymIndexSteps(notes: Iterable<Note>): Generator<void, Map<string, Note[]>> {
  type Entry = { note: Note; meanings: Set<string>; word: string };
  // By language, then by each meaning listed: two notes with the same Meaning share at least one.
  const byLang = new Map<string, Map<string, Entry[]>>();
  const entries: { lang: string; e: Entry }[] = [];
  for (const note of notes) {
    if (!isOmnilanguage(note)) continue;
    yield;
    const meanings = meaningSet(note.fields.Meaning ?? '');
    if (!meanings.size) continue;
    const lang = noteLanguage(note);
    const e = { note, meanings, word: bareEntry(note).toLocaleLowerCase() };
    entries.push({ lang, e });
    const byMeaning = byLang.get(lang) ?? byLang.set(lang, new Map()).get(lang)!;
    for (const m of meanings) (byMeaning.get(m) ?? byMeaning.set(m, []).get(m)!).push(e);
  }
  const out = new Map<string, Note[]>();
  for (const { lang, e } of entries) {
    yield;
    const seen = new Set<string>([e.note.id]);
    const found: Note[] = [];
    for (const m of e.meanings) {
      for (const o of byLang.get(lang)!.get(m)!) {
        if (seen.has(o.note.id)) continue;
        seen.add(o.note.id);
        if (o.word !== e.word && sameMeaning(e.meanings, o.meanings)) found.push(o.note);
      }
    }
    if (found.length) out.set(e.note.id, found);
  }
  return out;
}

/** The note's part of speech, register and dialect, as written. */
function tagsOf(note: Note): string[] {
  return ['PartOfSpeech', 'Register', 'Dialect'].map((f) => htmlToText(note.fields[f] ?? '').replace(/\s+/g, ' ').trim()).filter(Boolean);
}

/**
 * The line on a reverse card's front that says which word is wanted, given the note's synonyms:
 * its own part of speech and register ("verb · formal") when no synonym has all of them too, so
 * they rule every other one out; otherwise the synonyms' words ("Not: aguardar"), which names
 * words that aren't the answer and so gives nothing away (a synonym that contains the answer, or
 * is contained in it, is left out, as it would). Undefined with no synonyms to name, and when the
 * note has a Sense, or a bracket in its Meaning that no synonym has: the card already says which
 * word is wanted, so a second line only repeats it, and naming the other word hands the learner a
 * candidate to rule out.
 * A synonym in the other aspect of a verb whose front names its aspect is ruled out already, so it
 * isn't counted: naming it (столкнуться for сталкиваться) would all but spell the answer.
 */
export function wantedLine(note: Note, all: readonly Note[] | undefined): string | undefined {
  const aspect = cuesAspect(note);
  const synonyms = aspect ? all?.filter((s) => aspectOfTags(s.tags) !== otherAspect(aspect)) : all;
  if (!synonyms?.length) return undefined;
  if (htmlToText(note.fields.Sense ?? '').trim()) return undefined;
  const bracket = bracketsOf(note);
  if (bracket && synonyms.every((s) => bracketsOf(s) !== bracket)) return undefined;
  const own = tagsOf(note);
  const lower = (tags: string[]) => new Set(tags.map((t) => t.toLocaleLowerCase()));
  const ownSet = lower(own);
  if (own.length && synonyms.every((s) => !isSubset(ownSet, lower(tagsOf(s))))) return own.join(', ');
  const self = bareEntry(note).toLocaleLowerCase();
  const words: string[] = [];
  for (const s of synonyms) {
    const w = bareEntry(s);
    if (!w) continue;
    const lw = w.toLocaleLowerCase();
    // A word spelled inside the answer, or spelling it (ใจ and หัวใจ, ร้อง and ร้องไห้), or starting
    // with most of its letters (заболеть and заболевать), shows the answer or part of it, so it isn't named.
    if (lw === self || lw.includes(self) || self.includes(lw) || sharesStem(lw, self)) continue;
    if (!words.some((x) => x.toLocaleLowerCase() === lw)) words.push(w);
  }
  if (!words.length) return undefined;
  words.sort((a, b) => a.localeCompare(b));
  const named = words.slice(0, MAX_NAMED).join(', ');
  const rest = words.length - MAX_NAMED;
  return rest > 0 ? `${NOT_PREFIX}${named}, and ${rest} more` : `${NOT_PREFIX}${named}`;
}

/** Each note's `wantedLine`, by note id, for the notes that have one. A screen asks `wantedLinesOf` (keptIndex.ts), which keeps them. */
export const wantedLines = (notes: Iterable<Note>): Map<string, string> => atOnce(wantedLinesSteps(notes));

/** `wantedLines` a note at a time (`inSlices`). */
export function* wantedLinesSteps(notes: Iterable<Note>): Generator<void, Map<string, string>> {
  const list = [...notes];
  const byId = new Map(list.map((n) => [n.id, n]));
  const out = new Map<string, string>();
  for (const [id, synonyms] of yield* synonymIndexSteps(list)) {
    yield;
    const line = wantedLine(byId.get(id)!, synonyms);
    if (line) out.set(id, line);
  }
  return out;
}
