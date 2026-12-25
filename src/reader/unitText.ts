// A text written for a course unit (docs/read-and-listen/architecture.md, "Stories", a course unit's episode; server/reader
// course_unit.py): a story's episode with the unit's words, or in a language with no story, a text on the unit's scene. It
// takes the place of the unit check's Listening and Reading (src/tools/unitCheck.ts). Its first `OPENING_LINES` lines are
// heard with their words hidden and asked about by ear, then it reads like any other, and once it's read a few questions
// about the rest follow. Both scores go to the unit's check, and nothing here grades a card.
// Pure, so it's tested; useUnitText.ts holds the state.
import type { ReaderText } from './api';
import type { EarQuestion } from './byEar';
import { CHOICES, distinctEnglish, partQuestions, shuffled, textQuestions, withAnswer, type CheckQuestion, type Random } from './check';

/** How many of its first lines are heard before the words show. The server writes questions for as many (`OPENING_LINES` in course_unit.py). */
export const OPENING_LINES = 3;
/** Questions on the opening, and again on the rest: as many as a part of a unit check asks (`PART_QUESTIONS`). */
export const UNIT_QUESTIONS = 3;

/** Whether a text counts for a course unit: one written for it, opened as new. Read again from Past texts, it reads like any other. */
export const isUnitText = (text: Pick<ReaderText, 'unit'>, review: boolean): boolean => !!text.unit && !review;

/**
 * The lines heard before the words show: the opening of a text written for a unit, or every line of any other text, and of
 * a unit's too with Listen before reading on (`all`).
 */
export const linesToHear = <T extends Pick<ReaderText, 'unit' | 'lines'>>(text: T, review: boolean, all: boolean): T['lines'] =>
  isUnitText(text, review) && !all ? text.lines.slice(0, OPENING_LINES) : text.lines;

/** The text with only the questions about the lines `keep` says yes to. */
const asking = (text: ReaderText, keep: (line: number) => boolean): ReaderText => ({ ...text, questions: (text.questions ?? []).filter((q) => keep(q.line)) });

/** "What did you hear in line 2?", from the lines' English, for an opening with too few questions of its own. */
function heardQuestions(text: ReaderText, count: number, avoid: ReadonlySet<number>, random: Random): EarQuestion[] {
  const distinct = distinctEnglish(text.lines);
  if (distinct.length < CHOICES) return [];
  const lines = distinct.filter((i) => i < OPENING_LINES && text.lines[i].audio).sort((a, b) => Number(avoid.has(a)) - Number(avoid.has(b)) || a - b);
  return lines.slice(0, count).map((line) => {
    const choice = (i: number) => ({ text: '', english: text.lines[i].english.trim() });
    const { choices, answer } = withAnswer(choice(line), shuffled(distinct.filter((i) => i !== line), random).slice(0, CHOICES - 1).map(choice), random);
    return { kind: 'text' as const, key: `heard:${line}`, line, question: '', english: `What did you hear in line ${line + 1}?`, choices, answer };
  });
}

/** What's asked by ear once the opening has played: the text's own questions about it, then what was said in a line where there are fewer than three. */
export function openingQuestions(text: ReaderText, random: Random = Math.random): EarQuestion[] {
  const about = textQuestions(asking(text, (line) => line < OPENING_LINES), random, UNIT_QUESTIONS);
  return [...about, ...heardQuestions(text, UNIT_QUESTIONS - about.length, new Set(about.map((q) => q.line)), random)];
}

/** What's asked once it's read: about the lines after the opening, with lines to recognize by ear where there are fewer than three. */
export const readingQuestions = (text: ReaderText, random: Random = Math.random): CheckQuestion[] =>
  partQuestions(asking(text, (line) => line >= OPENING_LINES), UNIT_QUESTIONS, random, text.lines.slice(0, OPENING_LINES).map((_, i) => i));

/** The line that answers an opening question can be shown once it's answered, unless a later question is on the same line. */
export const showsAnswerLine = (questions: readonly EarQuestion[], at: number): boolean => !questions.slice(at + 1).some((q) => q.line === questions[at]?.line);
