import type { Aspect } from '../src/core/aspectTags';
import { grammarPoint } from '../src/core/grammar';
import type { Language } from '../src/reader/api';
import { LANGUAGES } from '../src/reader/languages';
import { COURSES } from '../src/tools/courses';
import { fillersFor, frameSaying, frameView, type FrameFiller } from '../src/tools/frames';
import { framesOfPoint } from '../src/tools/grammarCards';
import { wordsByUnit } from './course';
import { wordFactsFor, wordList } from './wordList';

/**
 * `npm run sim -- sentences <language> [--unit 6]`: every sentence a course's grammar points and sentence cards ask, each
 * unit's with the words it and the units before it teach. The cards' own functions make them (`framesOfPoint`, `fillersFor`,
 * `frameView`), so what is printed is what is asked. The order is the course's, never random, so two runs can be compared.
 */

/** One sentence: what the card shows, what it asks for, and the other ways to say it that it takes. */
export interface AskedSentence { english: string; aspect?: Aspect; text: string; also: string[] }

/** A pattern, by its frame's id, and its sentences with every word that fits. `later`: it joins once the point's card has settled. */
export interface AskedFrame { id: string; english: string; later: boolean; sentences: AskedSentence[] }

function askedFrame(language: Language, id: string, words: readonly FrameFiller[]): AskedFrame | undefined {
  const saying = frameSaying(language, id);
  if (!saying) return undefined;
  const sentences = fillersFor(words, saying).map((filler): AskedSentence => {
    const { english, aspect, text, also } = frameView(language, { frame: id, filler })!;
    return { english, ...(aspect ? { aspect } : {}), text, also: also.map((a) => a.text) };
  });
  return { id, english: saying.english, later: !!saying.pattern.later, sentences };
}

/** What a unit asks, a grammar point or a sentence card at a time, with `words` known. */
export function unitSentences(language: Language, unit: number, words: readonly FrameFiller[]): { id: string; title: string; frames: AskedFrame[] }[] {
  const { points, frames = [] } = COURSES[language]![unit];
  const asked = (ids: readonly string[]) => ids.flatMap((id) => askedFrame(language, id, words) ?? []);
  return [
    ...points.map((id) => ({ id, title: grammarPoint(id)?.name ?? 'not in the catalog', frames: asked(framesOfPoint(language, id, true)) })),
    ...frames.map((id) => ({ id, title: 'a sentence card', frames: asked([id]) })),
  ];
}

/** A course's words up to `unit` that `facts` says nothing of. The simulator makes their facts up, so a sentence with one says nothing of the app. */
export const wordsWithNoFacts = (language: Language, unit: number, facts: Pick<ReadonlyMap<string, unknown>, 'has'>): string[] =>
  COURSES[language]!.slice(0, unit + 1).flatMap((u) => u.words.map(([w]) => w)).filter((w) => !facts.has(w));

/** What the command prints for the arguments after `sentences`, and whether it was asked for something there is. */
export function sentencesFor(args: readonly string[]): { ok: boolean; lines: string[] } {
  const refused = (...lines: string[]) => ({ ok: false, lines });
  const [asked, option, value, ...rest] = args;
  const language = (Object.keys(COURSES) as Language[]).find((l) => l === asked);
  if (!language) return refused(asked ? `There is no course for "${asked}". The courses:` : 'Which course? One of:', ...Object.keys(COURSES).map((l) => `  ${l}  ${LANGUAGES[l as Language].name}`));
  const extra = option !== undefined && option !== '--unit' ? option : rest[0];
  if (extra !== undefined) return refused(`There is no "${extra}" here. It is: npm run sim -- sentences ${language} [--unit <number>]`);

  const course = COURSES[language]!;
  const only = option === undefined ? undefined : course.findIndex((_, i) => String(i + 1) === value);
  if (only === -1) return refused(value === undefined ? 'Which unit? One of:' : `The ${LANGUAGES[language].name} course has no unit "${value}". Its units:`, ...course.map((u, i) => `  ${String(i + 1).padStart(2)}  ${u.title}`));

  const words = wordsByUnit(language, wordList(language, []));
  const units = course.map((u, i) => ({ u, i })).filter(({ i }) => only === undefined || i === only);
  const guessed = wordsWithNoFacts(language, units[units.length - 1].i, wordFactsFor(language)!);
  return {
    ok: true,
    lines: [
      ...(guessed.length ? [`These words have no facts in sim/ yet, so ignore any sentence with one: ${guessed.join(', ')}`, ''] : []),
      ...units.flatMap(({ u, i }) => [
        `# Unit ${i + 1}: ${u.title}`,
        '',
        ...unitSentences(language, i, words[i]).flatMap(({ id, title, frames }) => [
          `## ${id}: ${title}`,
          ...(frames.length ? [] : ['No sentence asks it.']),
          ...frames.flatMap((f) => [
            `### ${f.id}: ${f.english}${f.later ? ' (once the card has settled)' : ''}`,
            ...(f.sentences.length ? f.sentences.map((s) => [`${s.english}${s.aspect ? ` (${s.aspect})` : ''}`, s.text, ...s.also].join(' | ')) : ['No word known by this unit fits it.']),
          ]),
          '',
        ]),
      ]),
    ],
  };
}
