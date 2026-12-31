// The things in a picture that the learner asked the name of (docs/read-and-listen/architecture.md, Situations, "Asking
// for a word"), for How it went. Pure, so it's tested.
import { leadingArticle } from '../../core/gender';
import type { SituationFeedback } from '../api';
import type { Chat } from '../situations';
import type { Placed } from './picture';
import { isThing, THINGS, type ThingId } from './things';

export interface AskedWord {
  /** The thing, as it looks in the learner's picture. */
  thing: Placed;
  /** What it's called. */
  word: string;
  /** Its English as a card has it: one of them, though the picture may show several. */
  meaning: string;
  /** Where the learner went on to use it: in their next line, or in a later one; null when it wasn't found in any. */
  used: 'next' | 'later' | null;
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
    const at = chat.lines.findIndex((l) => l.speaker === 'you' && l.about === thing);
    if (!isThing(thing) || typeof word !== 'string' || !word || at < 0) return [];
    const after = chat.lines.slice(at + 1).flatMap((l) => (l.speaker === 'you' ? [l.text] : []));
    const where = after.findIndex((text) => hasWord(text, word));
    return [{ thing: inPicture(chat, thing), word, meaning: meaningOf(thing), used: where < 0 ? null : where === 0 ? 'next' : 'later' }];
  });
}

const meaningOf = (thing: ThingId): string => {
  const { english, also } = THINGS[thing], one = english.replace(/s$/, '');
  return also?.includes(one) ? one : english;
};

/** A thing as it looks in the learner's picture. */
export const inPicture = (chat: Pick<Chat, 'picture'>, thing: ThingId): Placed => chat.picture?.things.find((p) => p.thing === thing) ?? { thing };
