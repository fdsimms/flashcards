// Which one did you say?, a Thai game in Situations: the learner has a picture of a word that another word differs from only
// by its tone, says it, and the friend draws the one that was heard. Every pair is a rising tone against a falling one, the
// two that can be told apart by which way the voice went (`whichWay`, src/core/levelLine.ts): the phone works that out, so
// nothing said is sent anywhere, and there's no conversation. Pure, so it's tested; nothing here grades a card.
import type { Way } from '../../core/levelLine';
import { markList, recordMark, weightOf, type Marks, type Tally } from '../../tools/marks';

export const PAIRS_TITLE = 'Which one did you say?';
/** What happens in it, under its name in Situations' list and in Today's plan. `name`: the friend who draws. */
export const pairsAbout = (name: string): string => `${name} draws the word you say. With the wrong tone, it's a different word.`;

export type PairWord = 'tiger' | 'shirt' | 'white' | 'rice' | 'look' | 'five';

interface Word {
  thai: string;
  english: string;
  /** What the drawing of it is. */
  drawn: string;
  way: 'rose' | 'fell';
  /** The one it's told apart from. */
  other: PairWord;
}

export const PAIR_WORDS: Record<PairWord, Word> = {
  tiger: { thai: 'เสือ', english: 'tiger', drawn: 'a tiger', way: 'rose', other: 'shirt' },
  shirt: { thai: 'เสื้อ', english: 'shirt', drawn: 'a shirt', way: 'fell', other: 'tiger' },
  white: { thai: 'ขาว', english: 'white', drawn: 'white paint', way: 'rose', other: 'rice' },
  rice: { thai: 'ข้าว', english: 'rice', drawn: 'rice', way: 'fell', other: 'white' },
  look: { thai: 'หา', english: 'look for', drawn: 'a magnifying glass', way: 'rose', other: 'five' },
  five: { thai: 'ห้า', english: 'five', drawn: 'a five', way: 'fell', other: 'look' },
};
const WORDS = Object.keys(PAIR_WORDS) as PairWord[];

const DOES = { rose: 'rises', fell: 'falls' } as const;
/** "tiger, rises", under a word in a list. */
export const wordAbout = (word: PairWord): string => `${PAIR_WORDS[word].english}, ${DOES[PAIR_WORDS[word].way]}`;

/** What the friend drew: the word on the learner's picture, the other one, or neither. */
export type Drew = 'right' | 'other' | 'neither';

export const drewFrom = (word: PairWord, way: Way): Drew => (way === 'unclear' ? 'neither' : way === PAIR_WORDS[word].way ? 'right' : 'other');

/** The word drawn, where one was. */
export const drawnWord = (word: PairWord, drew: Drew): PairWord | undefined => (drew === 'right' ? word : drew === 'other' ? PAIR_WORDS[word].other : undefined);

/** What's said once it's drawn. `they`: the friend, in a sentence about them. */
export function drewSays(word: PairWord, drew: Drew, name: string, they: string): { title: string; why: string } {
  const { thai, way, drawn, other } = PAIR_WORDS[word];
  if (drew === 'right') return { title: `${name} drew ${drawn}`, why: `${thai} ${DOES[way]}, and your voice ${way}.` };
  if (drew === 'neither') return { title: `${name} couldn't tell which`, why: `Your voice didn't clearly rise or fall. ${thai} ${DOES[way]}.` };
  const heard = PAIR_WORDS[other];
  return { title: `${name} drew ${heard.drawn}`, why: `${thai} ${DOES[way]}. Your voice ${heard.way}, so ${they} heard ${heard.thai}.` };
}

/** How a word went the first time, in the list at the end. */
export const firstTime = (word: PairWord, drew: Drew, name: string): string =>
  (drew === 'right' ? 'Drawn right the first time' : drew === 'other' ? `${name} drew ${PAIR_WORDS[PAIR_WORDS[word].other].drawn} first` : `${name} couldn't tell at first`);

/** A round is one word from each pair, and one more. */
export const PAIR_ROUND = 4;

const LIST = markList('tone-pairs', 'th');

/** The first try at a word, kept for the next rounds. */
export const markPair = (marks: Marks, word: PairWord, drew: Drew, now: number): Marks => recordMark(marks, LIST, [word], drew === 'right', now);

/**
 * A round's words: what was missed lately first, the newest misses before older ones, then one of each pair that isn't in
 * it yet, then any. A pair's two words aren't asked one after the other where that can be helped, so the second isn't only
 * the opposite of the first.
 */
export function pairRound(marks: Marks, now: number, random: () => number = Math.random): PairWord[] {
  const tallies: Record<string, Tally> = marks[LIST] ?? {};
  const mixed = WORDS.map((w) => ({ w, r: random() })).sort((a, b) => a.r - b.r).map(({ w }) => w);
  const missed = mixed.filter((w) => weightOf(tallies, [w], now) > 1).sort((a, b) => tallies[b]!.at - tallies[a]!.at).slice(0, PAIR_ROUND);
  const rest: PairWord[] = [];
  const has = (w: PairWord) => missed.includes(w) || rest.includes(w);
  for (const w of mixed) if (missed.length + rest.length < PAIR_ROUND && !has(w) && !has(PAIR_WORDS[w].other)) rest.push(w);
  for (const w of mixed) if (missed.length + rest.length < PAIR_ROUND && !has(w)) rest.push(w);
  const first = apart(missed);
  return [...first, ...apart(rest, first.at(-1))];
}

/** The words in an order where none follows its own pair, `after` being the one before them, or as they are where there's no such order. */
function apart(words: readonly PairWord[], after?: PairWord): PairWord[] {
  const order = (left: readonly PairWord[], last?: PairWord): PairWord[] | null => {
    if (!left.length) return [];
    for (const w of left) {
      if (last && PAIR_WORDS[w].other === last) continue;
      const then = order(left.filter((x) => x !== w), w);
      if (then) return [w, ...then];
    }
    return null;
  };
  return order(words, after) ?? [...words];
}
