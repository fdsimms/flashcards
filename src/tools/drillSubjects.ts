import type { components } from '../reader/apiTypes.gen';
import { keepRounds, readUses, usesWent, type Drill, type DrillUse, type Length } from '../reader/picture/drill';
import { COUNT_WORDS } from '../reader/picture/counted';
import { lastLesson, LESSON_TITLE, PAD_TITLE, WHY_ROWS, type LessonMarks } from '../reader/picture/lesson';
import { readDrawings } from '../reader/picture/stage';
import type { Chat } from '../reader/situations';
import { correctedPoints } from './correctedPoints';
import { bookPage, grammarBook } from './grammarBook/book';
import { hereIs, smallWord } from './grammarBook/smallWords';
import type { SmallWord } from './grammarBook/types';

/**
 * What there is to drill with the tutor (src/reader/picture/drill.ts), which so far speaks Thai: the small words with several
 * uses, as the grammar book has them, the words that go after a number, and anything the learner types, whose uses Claude finds
 * (tutor_drill.py). First come the ones that were hard lately, by the corrections in their conversations and by earlier drills.
 */
export interface Subject { word: string; means: string; uses: DrillUse[] }

/** What has to be said for a use that's more than its word alone. */
const PATTERNS: Readonly<Record<string, string>> = {
  'ได้ cant': 'ไม่ได้', 'ได้ didnt': 'ไม่ได้', 'ได้ notyet': 'ยังไม่ได้', 'ได้ either': 'ก็ได้',
  'แล้ว nomore': 'ไม่...แล้ว', 'แล้ว for': 'มา...แล้ว', 'แล้ว last': 'ที่แล้ว',
  'ให้ make': 'ทำให้', 'ให้ wish': 'ขอให้',
  'ไหม tag': 'ใช่ไหม', 'ไหม possible': 'ได้ไหม', 'ไหม shall': 'กันไหม',
  'อยู่ still': 'ยัง...อยู่', 'ยัง notyet': 'ยังไม่', 'ยัง yet': 'หรือยัง', 'ก็ either': 'ก็ได้',
};
/** The ones to start with, where the first three in the book aren't the ones furthest apart. */
const FIRST: Readonly<Record<string, readonly string[]>> = { แล้ว: ['done', 'nomore', 'then'] };
const STARTS_WITH = 3;
/** A word with this many uses is drilled as it is, with nothing to pick. */
const MANY = 2;

const ofSmall = ({ word, means, uses }: SmallWord): Subject => ({ word, means, uses: uses.map((u) => ({ key: u.key, word: PATTERNS[`${word} ${u.key}`] ?? word, means: u.means, text: u.text, english: u.english, where: u.where })) });
/** The words that go after a number, each a use of its own: the lesson at the market teaches three of them. */
const COUNTING: Subject = {
  word: PAD_TITLE, means: 'Words that go after a number',
  uses: WHY_ROWS.map((r, i) => ({ key: `count-${i + 1}`, word: r.word, means: r.counts, text: r.example, english: r.english, where: 'After the number' })),
};

/** Whether the learner picks which uses: a word with only one has nothing to pick. */
export const picksUses = (s: Subject): boolean => s.uses.length >= MANY;

// ==== how earlier ones went ====

/** What's kept of each thing drilled, on this phone, the newest first: what it was, since Claude wrote some of them, and how each use went last. */
export interface DrillMark { subject: Subject; at: number; went: Record<string, 'own' | 'help'> }
const MOST_KEPT = 60;
const text = (v: unknown): v is string => typeof v === 'string' && !!v.trim();
export function readDrillMarks(v: unknown): DrillMark[] {
  return (Array.isArray(v) ? v : []).flatMap((m: Partial<DrillMark> | null) => {
    const uses = readUses(m?.subject?.uses);
    return m && text(m.subject?.word) && text(m.subject.means) && uses.length && typeof m.at === 'number'
      ? [{ subject: { word: m.subject.word, means: m.subject.means, uses }, at: m.at, went: Object.fromEntries(Object.entries(m.went ?? {}).filter(([, h]) => h === 'own' || h === 'help')) }] : [];
  });
}
/** With a finished drill in it. Uses that weren't drilled this time stay as they were. */
export function withDrill(marks: readonly DrillMark[], chat: Pick<Chat, 'lines'>, d: Drill, now: number): DrillMark[] {
  const before = marks.find((m) => m.subject.word === d.word), went = Object.fromEntries(usesWent(chat, d).flatMap(({ use, how }) => (how ? [[use.key, how]] : [])));
  if (!Object.keys(went).length) return [...marks];
  return [{ subject: wholeSubject(d), at: now, went: { ...before?.went, ...went } }, ...marks.filter((m) => m !== before)].slice(0, MOST_KEPT);
}
const helpedIn = (m: DrillMark | undefined): DrillUse[] => m?.subject.uses.filter((u) => m.went[u.key] === 'help') ?? [];
const listed = (words: readonly string[]): string => (words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}` : words[0] ?? '');

// ==== the list ====

/** One to pick: `typed` is what to ask Claude for where its uses aren't known here. */
export interface Offer { word: string; about: string; subject?: Subject; typed?: string }
const LATELY = 5;

/** What's offered: what was hard lately, what a lesson taught, and the rest there is. */
export function offers(marks: readonly DrillMark[], lessons: LessonMarks): { hard: Offer[]; lessons: Offer[]; rest: Offer[] } {
  const small = (grammarBook('th')?.smallWords ?? []).map(ofSmall), known = [...small, COUNTING];
  const helped = marks.flatMap((m): Offer[] => {
    const uses = helpedIn(m);
    return uses.length ? [{ word: m.subject.word, about: `You needed help with ${uses.length > 2 ? `${uses.length} of its uses` : listed(uses.map((u) => u.text))}.`, subject: known.find((s) => s.word === m.subject.word) ?? m.subject }] : [];
  });
  const corrected = correctedPoints('th').flatMap(({ point }): Offer[] => {
    const word = grammarBook('th')?.smallWords?.find((w) => w.pages.includes(point)), page = bookPage(point);
    return word ? [{ word: word.word, about: word.means, subject: ofSmall(word) }] : page ? [{ word: page.name, about: page.note, typed: `${page.name}: ${page.note}`.slice(0, 100) }] : [];
  });
  const hard = [...helped, ...corrected].filter((o, i, all) => all.findIndex((x) => x.word === o.word) === i).slice(0, LATELY);
  const inHard = (word: string) => hard.some((o) => o.word === word);
  const taught: Offer[] = COUNT_WORDS.some((w) => lessons[w]) && !inHard(COUNTING.word) ? [{ word: LESSON_TITLE, about: lastLesson(lessons)?.replace('Last time you', 'You') ?? COUNTING.means, subject: COUNTING }] : [];
  const before = marks.filter((m) => !known.some((s) => s.word === m.subject.word)).map((m) => m.subject);
  const rest = [...known, ...before].filter((s) => !inHard(s.word) && !(s === COUNTING && taught.length)).map((subject) => ({ word: subject.word, about: subject.means, subject }));
  return { hard, lessons: taught, rest };
}

/** What's typed, when it's a small word, which needs no Claude. */
export const typedSubject = (typed: string): Subject | undefined => { const w = smallWord('th', typed.trim()); return w && ofSmall(w); };

/** Which uses are ticked to start with: what needed help the last time, or the first few. */
export function firstPicked(s: Subject, marks: readonly DrillMark[], lessons: LessonMarks): string[] {
  const helped = helpedIn(marks.find((m) => m.subject.word === s.word)).map((u) => u.key).filter((k) => s.uses.some((u) => u.key === k));
  const first = s.word === COUNTING.word ? s.uses.filter((u) => COUNT_WORDS.some((w) => w === u.word && (!Object.values(lessons).some((m) => m?.how === 'help') || lessons[w]?.how === 'help'))).map((u) => u.key) : FIRST[s.word];
  return helped.length ? helped : [...(first ?? s.uses.slice(0, STARTS_WITH).map((u) => u.key))];
}

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
/** Over the uses: "It does seven jobs. Start with a few." */
export const usesLead = (s: Subject): string => {
  const n = NUMBERS[s.uses.length] ?? s.uses.length;
  return s.word === COUNTING.word ? `Here are ${n}, and what each one counts.` : s.uses.length > STARTS_WITH ? `It does ${n} jobs. Start with a few.` : `It does ${n} ${s.uses.length === 1 ? 'job' : 'jobs'}.`;
};

// ==== making one ====

/** How many rounds there are of each use by itself, and how many of them mixed. */
export function roundsFor(uses: number, length: Length): { each: number; mixed: number } {
  return length === 10 ? { each: Math.max(3, Math.round(24 / uses)), mixed: 10 } : { each: Math.max(2, Math.round(12 / uses)), mixed: 6 };
}
/** And how many more at a time, for one that goes on. */
export const MORE = 8;
/** The answers they've had, which aren't asked for again: the newest. */
export const answersHad = (d: Drill): string[] => d.rounds.slice(-60).map((r) => r.answer);

type Out = components['schemas']['DrillOut'];
/** The two that can both be so of one sentence: กลับบ้านแล้ว is "already" and "now". */
const ALIKE = ['done', 'changed'];
/** Whether a small word is doing what its round says it is, as far as the words around it tell (`hereIs`). */
function doesItsUse(r: Out['rounds'][number], word: string): boolean {
  const words = r.words as { text: string; gloss?: string | null }[];
  const found = words.flatMap((w, i) => (w.text.includes(word) ? [hereIs('th', words, i)?.use?.key] : [])).filter((k) => k !== undefined);
  return !found.length || found.some((k) => k === r.use || (ALIKE.includes(k) && ALIKE.includes(r.use)));
}
/** What the server wrote, as it's kept. One whose sentence has another use than the one it was written for goes, unless that leaves a use with none. */
export function readRounds(out: Out, s: Pick<Subject, 'word' | 'uses'>): Pick<Drill, 'rounds' | 'drawings'> {
  const fine = smallWord('th', s.word) ? out.rounds.filter((r) => doesItsUse(r, s.word)) : out.rounds;
  const gone = (r: Out['rounds'][number]) => !fine.some((x) => x.use === r.use && x.mixed === r.mixed);
  return { rounds: keepRounds(out.rounds.filter((r) => fine.includes(r) || gone(r)), s.uses), drawings: readDrawings(out.drawings) };
}
/** `picked`: the keys of the uses to drill. */
export const makeDrill = (s: Subject, picked: readonly string[], length: Length, out: Out): Drill => {
  const uses = usesPicked(s, picked);
  return { game: 'drill', word: s.word, means: s.means, uses, rest: s.uses.filter((u) => !uses.includes(u)), length, ...readRounds(out, { word: s.word, uses }) };
};
/** In the order they have in the list, whichever order they were tapped in. */
export const usesPicked = (s: Subject, picked: readonly string[]): DrillUse[] => s.uses.filter((u) => picked.includes(u.key));
/** What was drilled, with the uses that weren't picked as well. */
export function wholeSubject(d: Pick<Drill, 'word' | 'means' | 'uses' | 'rest'>): Subject {
  const known = typedSubject(d.word) ?? (d.word === COUNTING.word ? COUNTING : undefined);
  return known ?? { word: d.word, means: d.means, uses: [...d.uses, ...d.rest] };
}
/** Where Again and "Drill only" start from. */
export interface DrillAgain { subject: Subject; picked: string[]; length: Length }
export const drillAgain = (d: Drill, uses: readonly DrillUse[] = d.uses): DrillAgain => ({ subject: wholeSubject(d), picked: uses.map((u) => u.key), length: d.length });
