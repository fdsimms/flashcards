import { adjectiveTense } from '../lessonKeys';
import { cut, type ModelVerb, type TenseGroups, type VerbGroup } from '../verbRules';

/**
 * Japanese's two kinds of adjective (adjectiveRows.ts), い adjectives then な adjectives on each of the three cards (the owner's
 * choice, 26 December 2026, over all of the い forms first). Whether one that ends in い is a な adjective is read off its own forms,
 * since きれい doesn't say. いい and かっこいい, whose endings go on よ, are no kind's and are shown on their own.
 */

const say = (entry: string, kana: string, meaning: string): ModelVerb => ({ entry, meaning, ...(kana ? { kana } : {}) });
const I = [say('高い', 'たかい', 'high, expensive'), say('安い', 'やすい', 'cheap'), say('大きい', 'おおきい', 'big')];
const NA = [say('静か', 'しずか', 'quiet'), say('簡単', 'かんたん', 'easy'), say('きれい', '', 'pretty, clean')];

/** Each kind's endings, one per row. "-" is the adjective as the dictionary has it. */
const kinds = (i: { endings: string; rule: string }, na: { endings: string; rule: string }): readonly VerbGroup[] => [
  {
    id: 'い', name: 'い adjectives', one: 'an い adjective', rule: i.rule, models: I,
    make: (word) => { const stem = cut(word, 'い'); return stem ? [i.endings.split(' ').map((e) => (e === '-' ? word : stem + e))] : []; },
  },
  {
    id: 'な', name: 'な adjectives', one: 'a な adjective', rule: na.rule, models: NA,
    // An Entry can be written with its な: 静かな, 静か（な）.
    make: (word) => { const stem = word.replace(/[（(]?な[)）]?$/, ''); return stem ? [na.endings.split(' ').map((e) => stem + e)] : []; },
  },
];

export const JAPANESE_ADJECTIVES: TenseGroups = {
  [adjectiveTense('negative')]: kinds(
    { endings: 'くない かった くなかった', rule: 'Take off い and add くない, かった or くなかった. いい, "good", changes to よ first: よくない, よかった.' },
    { endings: 'じゃない だった じゃなかった', rule: 'Add じゃない, だった or じゃなかった to the word. A few of these end in い all the same, e.g. きれい: きれいじゃない.' },
  ),
  [adjectiveTense('polite')]: kinds(
    { endings: 'かったです くないです くなかったです', rule: "Take off い, add かった, くない or くなかった, and then です. The adjective is what changes, so です stays as it is: 高かったです, never 高いでした." },
    { endings: 'でした じゃないです じゃなかったです', rule: 'Here です changes: でした is the past, じゃないです the negative and じゃなかったです the past negative. ではありません is a more formal じゃないです.' },
  ),
  [adjectiveTense('linking')]: kinds(
    { endings: 'くて く - ければ', rule: 'Take off い and add くて to go on to something else, く to say how, or ければ for "if". Before a noun it stays as it is: 高い店.' },
    { endings: 'で に な なら', rule: 'Add で to go on to something else, に to say how, な before a noun, or なら for "if".' },
  ),
};
