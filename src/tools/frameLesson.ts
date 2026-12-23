import type { Language } from '../reader/api';
import { fillersFor, frameSaying, GAP, type FrameFiller, type FrameQuestion } from './frames';

/**
 * A frame's lesson: what its card opens with while the card is new, and from the card's menu. It shows the pattern with the slot
 * left blank, the pattern's own `lesson` text when it has one, and a few sentences made from the same frame with the deck's words.
 * Like the grammar point's lesson (grammarCards.ts), it never rates or schedules: it is read, and the learner's tap is the rating.
 */

/** How many examples a lesson shows: more when its round asks more kinds of word than this (`chooseExamples`). */
export const LESSON_EXAMPLES = 3;

/**
 * What a word does in a pattern, as far as a lesson has to show it: the form asked for and the ending it swaps (mama,
 * mamą is "a>ą" and brat, bratem ">em"), or its gender where the words around it agree with it. Every word is one kind
 * in a pattern that leaves it as it is. Read off the two spellings, so it needs no list of endings for any language.
 */
export function wordKind(language: Language, q: FrameQuestion): string {
  const saying = frameSaying(language, q.frame);
  const gender = saying?.pattern.genders ? q.filler.gender ?? '' : '';
  const form = saying?.form ? q.filler.forms?.[saying.form]?.text : undefined;
  if (form === undefined) return gender;
  // Whole words the two end with alike aren't the ending: uczyć się, uczę się.
  const was = q.filler.text.split(' ');
  const is = form.split(' ');
  while (was.length > 1 && is.length > 1 && was[was.length - 1] === is[is.length - 1]) { was.pop(); is.pop(); }
  const [a, b] = [[...was.join(' ')], [...is.join(' ')]];
  let same = 0;
  while (same < a.length && same < b.length && a[same] === b[same]) same++;
  return `${gender}|${saying!.form}|${a.slice(same).join('')}>${b.slice(same).join('')}`;
}

/**
 * The examples a lesson opens with, from `frames` and the learner's words: a sentence for every kind of word (`wordKind`)
 * the round it opens (`asked`) is about to ask, so a lesson never shows only mamą and then asks for dzieckiem. A kind is
 * shown with a word the round doesn't ask while there is one, since the question would be answered on the page before it,
 * and with the word itself when it's the only one of its kind (pies, psem): better read once than guessed. Up to
 * `LESSON_EXAMPLES`, or one for each kind asked when there are more; the rest go to frames and kinds not shown yet.
 */
export function chooseExamples(language: Language, frames: readonly string[], fillers: readonly FrameFiller[], asked: readonly FrameQuestion[], random: () => number = Math.random): FrameQuestion[] {
  const askedWords = new Set(asked.map((q) => q.filler.id));
  const askedKinds = new Set(asked.map((q) => wordKind(language, q)));
  let left = frames.flatMap((frame) => {
    const saying = frameSaying(language, frame);
    return saying ? fillersFor(fillers, saying).map((filler) => { const q: FrameQuestion = { frame, filler }; return { q, kind: wordKind(language, q) }; }) : [];
  });
  const out: FrameQuestion[] = [];
  const shown = { kinds: new Set<string>(), frames: new Set<string>(), words: new Set<string>() };
  while (left.length) {
    const owed = left.some((x) => askedKinds.has(x.kind) && !shown.kinds.has(x.kind));
    if (out.length >= LESSON_EXAMPLES && !owed) break;
    // Each reason outweighs all the ones after it.
    const worth = ({ q, kind }: (typeof left)[number]) => {
      const fresh = !shown.kinds.has(kind);
      return (askedKinds.has(kind) && fresh ? 16 : 0) + (shown.words.has(q.filler.id) ? 0 : 8) + (askedWords.has(q.filler.id) ? 0 : 4) + (shown.frames.has(q.frame) ? 0 : 2) + (fresh ? 1 : 0);
    };
    const best = Math.max(...left.map(worth));
    const pool = left.filter((x) => worth(x) === best);
    const next = pool[Math.floor(random() * pool.length)];
    out.push(next.q);
    shown.kinds.add(next.kind);
    shown.frames.add(next.q.frame);
    shown.words.add(next.q.filler.id);
    left = left.filter((x) => x !== next);
  }
  return out;
}

/** A frame's lesson's examples (`chooseExamples`), for the round `asked` it opens. */
export const frameLessonExamples = (language: Language, frameId: string, fillers: readonly FrameFiller[], asked: readonly FrameQuestion[], random: () => number = Math.random): FrameQuestion[] =>
  chooseExamples(language, [frameId], fillers, asked, random);

/** What the lesson's heading shows of a frame: the pattern split around its slot, the English with a blank for the word, and the written lesson. */
export interface FrameLessonHead { before: string; after: string; roman?: { before: string; after: string }; english: string; lesson?: string }

export function frameLessonHead(language: Language, frameId: string): FrameLessonHead | undefined {
  const saying = frameSaying(language, frameId);
  if (!saying) return undefined;
  const cut = (text: string): [string, string] => { const i = text.indexOf(GAP); return i < 0 ? [text, ''] : [text.slice(0, i), text.slice(i + GAP.length)]; };
  const [before, after] = cut(saying.pattern.text);
  const roman = saying.pattern.roman === undefined ? undefined : (([rb, ra]) => ({ before: rb, after: ra }))(cut(saying.pattern.roman));
  return { before, after, roman, english: saying.english.replace('{}', '___'), lesson: saying.pattern.lesson };
}
