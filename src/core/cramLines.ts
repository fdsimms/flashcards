import type { Language } from '../reader/api';
import { cramNotes, cramTag, textKey, type Cram, type PracticeLine } from './cram';
import { formsOf, headword, isFormOfWord } from './forms';
import { wordIndex } from './highlight';
import { readerLanguageOf } from './leechHint';
import { isLiveLeech } from './leechRecovery';
import { noteHasTag } from './priority';
import { isInProgress } from './progress';
import { isSkillNote } from './skillTag';
import type { Card, Note } from './types';

/**
 * Which of the learner's notes a cram's lines use (Practice, Cram, a cram practiced by its lines,
 * cram.ts `practiceItems`), worked out on the phone with no request: a note's word, or any form its
 * Forms field lists, found in the line, the longest first and never two over the same letters, so
 * ไปเที่ยว is one word when the deck has it and two when it has only ไป and เที่ยว. In a spaced script
 * a match is a whole word (`wordIndex`). Pure, so it's tested; nothing here schedules or writes a card.
 */

/** One way a note's word can be written in a line, lowercased. */
interface Spelling { text: string; note: Note }

/** The spellings to look for in a language's lines, longest first: what `wordsOfLine` reads. */
export type LineWordIndex = Spelling[];

/** A word and its listed forms, each split where a field lists several ("kot; kotek"), lowercased. */
function spellingsOf(note: Note): string[] {
  const out = new Set<string>();
  const add = (raw: string) => {
    for (const part of raw.split(/[;,/]/)) {
      const t = part.normalize('NFC').replace(/\s+/g, ' ').trim().toLowerCase();
      if (t) out.add(t);
    }
  };
  add(headword(note));
  for (const form of formsOf(note).forms.filter(isFormOfWord)) for (const answer of form.answers) add(answer);
  return [...out];
}

/** The index of `language`'s notes to find in its lines: skill cards left out, since they ask about words rather than being one. */
export function lineWordIndex(notes: Iterable<Note>, language: Language): LineWordIndex {
  const out: Spelling[] = [];
  for (const note of notes) {
    if (isSkillNote(note) || readerLanguageOf(note) !== language) continue;
    for (const text of spellingsOf(note)) out.push({ text, note });
  }
  return out.sort((a, b) => b.text.length - a.text.length);
}

/** The notes a line uses, in the order they come in it: each place the longest spelling found takes, and a spelling inside one already taken isn't counted. */
export function wordsOfLine(text: string, index: LineWordIndex): Note[] {
  const line = text.normalize('NFC').toLowerCase();
  const spans: { at: number; end: number; note: Note }[] = [];
  for (const { text: needle, note } of index) {
    if (!line.includes(needle)) continue;
    for (let at = wordIndex(line, needle); at >= 0; at = wordIndex(line, needle, at + 1)) {
      const end = at + needle.length;
      if (!spans.some((s) => at < s.end && end > s.at)) spans.push({ at, end, note });
    }
  }
  const out: Note[] = [];
  for (const { note } of spans.sort((a, b) => a.at - b.at)) if (!out.includes(note)) out.push(note);
  return out;
}

/**
 * The notes for words typed as they were heard (a lesson's jotted words): a note whose word, or a form
 * it lists, is the whole of what was typed. A word with no such note has none, and is listed for a card.
 */
export function notesForWords(words: string[], index: LineWordIndex): { word: string; note?: Note }[] {
  return words.map((word) => ({ word, note: index.find((s) => s.text === textKey(word))?.note }));
}

/** How well a word in a line is known: not started, still settling or a live leech (`isInProgress`, `isLiveLeech`), or known. */
export type WordStanding = 'new' | 'shaky' | 'known';

export interface LineWord {
  note: Note;
  standing: WordStanding;
  /** A live leech: missed often enough to have been tagged, and not yet recovered. */
  leech: boolean;
}

/** A word's standing from its first card (the forward one, or the first of a two-sided card) and every card of its note. */
export function standingOf(note: Note, cards: Card[]): LineWord {
  const first = cards.find((c) => (c.kind === 'forward' || c.kind === 't0') && !c.suspended && !c.retired);
  const leech = isLiveLeech(note, cards);
  const standing: WordStanding = !first || first.sched.state === 0 ? 'new' : leech || isInProgress(first) ? 'shaky' : 'known';
  return { note, standing, leech };
}

/** The cards of each note, for `standingOf`. */
export function cardsByNote(cards: Iterable<Card>): Map<string, Card[]> {
  const out = new Map<string, Card[]>();
  for (const c of cards) out.set(c.noteId, [...(out.get(c.noteId) ?? []), c]);
  return out;
}

/**
 * The words of a cram practiced by its lines, as its Words in your lines page shows them: the
 * words its lines use, shaky (or not started) and known; the words the talking points were written
 * with that the deck still has no note for (`CramTalk.unknown`), leaving out any asked of Claude
 * already; and the cram's own words no line uses (added by hand or brought in before).
 */
export interface LineWordsReport {
  shaky: LineWord[];
  known: LineWord[];
  notInDeck: { word: string; english: string }[];
  notInLine: Note[];
}

export function lineWordsReport(input: { cram: Cram; lines: PracticeLine[]; notes: Note[]; cards: Iterable<Card>; language: Language; index?: LineWordIndex }): LineWordsReport {
  const { cram, lines, notes, language } = input;
  const index = input.index ?? lineWordIndex(notes, language);
  const byNote = cardsByNote(input.cards);
  const used: Note[] = [];
  for (const line of lines) for (const note of wordsOfLine(line.text, index)) if (!used.includes(note)) used.push(note);
  const words = used.map((n) => standingOf(n, byNote.get(n.id) ?? []));
  const have = new Set(index.map((s) => s.text));
  const asked = new Set((cram.requested ?? []).map((r) => textKey(r.text)));
  const notInDeck: { word: string; english: string }[] = [];
  for (const u of (cram.themes ?? []).flatMap((t) => t.unknown ?? [])) {
    const key = textKey(u.word);
    if (have.has(key) || asked.has(key) || notInDeck.some((w) => textKey(w.word) === key)) continue;
    notInDeck.push(u);
  }
  const inLines = new Set(used.map((n) => n.id));
  return {
    shaky: words.filter((w) => w.standing !== 'known'),
    known: words.filter((w) => w.standing === 'known'),
    notInDeck,
    notInLine: cramNotes(cram, notes).filter((n) => !inLines.has(n.id) && !isSkillNote(n)),
  };
}

/**
 * The words of the lines that should carry the cram's tag and don't: the shaky and not-started
 * ones, which then get a review before the day and come first among new cards, as any word of a
 * cram does. A known word isn't tagged, or the cram would pull its review forward for nothing.
 */
export function lineWordsToTag(cram: Cram, report: Pick<LineWordsReport, 'shaky'>): string[] {
  return report.shaky.filter((w) => !noteHasTag(w.note, cramTag(cram))).map((w) => w.note.id);
}
