// The things in a picture that the learner asked the name of (docs/read-and-listen/architecture.md, Situations, "Asking
// for a word"), for How it went. Pure, so it's tested.
import { leadingArticle } from '../../core/gender';
import type { SituationFeedback } from '../api';
import type { Chat } from '../situations';
import { FOODS } from './foods';
import { inPicture, isPoint, pointSent, type Seen } from './games';
import { meaningAt } from './selling';
import { WARES } from './stalls';
import { wordFor, type WordId } from './things';

export interface AskedWord {
  /** The thing, as it looked in the learner's picture then. */
  seen: Seen;
  /** What it's called. */
  word: string;
  /** Its English as a card has it: one of them, though the picture may show several. */
  meaning: string;
  /** Where the learner went on to use it: in their next line, or in a later one; null when it wasn't found in any. */
  used: 'next' | 'later' | null;
  /** Whether it can be in another picture, where it comes up more. A menu is made from the deck's words, so what's on the bar's doesn't. */
  comesBack: boolean;
}

/** Whether a line has a word in it, with or without the article a card has. Its ending can change with what it does in a sentence (корзина, в корзине), so a longer word is found without its last letter. */
function hasWord(line: string, word: string): boolean {
  const bare = (leadingArticle(word)?.rest ?? word).trim().toLowerCase();
  // Thai and Japanese words don't change, and a letter less could be another word.
  const stem = bare.length > 4 && !/[\u0E00-\u0E7F\u3040-\u30FF\u4E00-\u9FFF]/.test(bare) ? bare.slice(0, -1) : bare;
  return line.toLowerCase().includes(stem);
}

/** What each thing the learner asked about is called (`feedback.called`), and whether they went on to use it. */
export function askedWords(chat: Pick<Chat, 'lines' | 'picture'>, feedback: Pick<SituationFeedback, 'called'>): AskedWord[] {
  return (Array.isArray(feedback.called) ? feedback.called : []).flatMap(({ thing, word }): AskedWord[] => {
    const at = chat.lines.findIndex((_, i) => pointSent(chat, i).about === thing);
    if (!isPoint(chat.picture, thing) || typeof word !== 'string' || !word || at < 0) return [];
    const after = chat.lines.slice(at + 1).flatMap((l) => (l.speaker === 'you' ? [l.text] : []));
    const where = after.findIndex((text) => hasWord(text, word));
    const seen = inPicture({ ...chat, lines: chat.lines.slice(0, at) }, thing);
    return [{ seen, word, ...('food' in seen ? { meaning: FOODS[seen.food].names[0]!, comesBack: false } : 'ware' in seen ? { meaning: meaningAt(seen), comesBack: !seen.served && !!WARES[seen.ware].thing } : { meaning: meaningOf(seen.worn ?? seen.thing), comesBack: true }), used: where < 0 ? null : where === 0 ? 'next' : 'later' }];
  });
}

const meaningOf = (id: WordId): string => {
  const { english, also } = wordFor(id), one = english.replace(/s$/, '');
  return also?.includes(one) ? one : english;
};
