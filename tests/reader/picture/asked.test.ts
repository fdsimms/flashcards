import { describe, expect, it } from 'vitest';
import type { SituationTurn } from '../../../src/reader/api';
import { askedWords } from '../../../src/reader/picture/asked';
import type { ThingId } from '../../../src/reader/picture/things';
import type { ChatLine } from '../../../src/reader/situations';

const them: ChatLine = { speaker: 'them', turn: { line: 'x', english: '', words: [], unknown: [], done: false, audio: null } satisfies SituationTurn };
const you = (text: string, about?: ThingId): ChatLine => ({ speaker: 'you', text, ...(about ? { about } : {}) });
const picture = { things: [{ thing: 'table' as const }, { thing: 'shoes' as const, place: 'under' as const, of: 'table' as const, color: 'red' as const }] };
const used = (word: string, ...after: string[]) => askedWords({ picture, lines: [them, you('?', 'basket'), ...after.flatMap((t) => [them, you(t)])] }, { called: [{ thing: 'basket', word }] })[0]?.used;

describe('the words asked for in a picture', () => {
  it('have the thing as it looks in the picture', () => {
    expect(askedWords({ picture, lines: [you('?', 'shoes')] }, { called: [{ thing: 'shoes', word: 'รองเท้า' }] })).toEqual([{ thing: picture.things[1], word: 'รองเท้า', meaning: 'shoe', used: null }]);
  });

  it('say where they were used', () => {
    expect(used('ตะกร้า', 'ตะกร้าอยู่ใต้โต๊ะครับ')).toBe('next');
    expect(used('ตะกร้า', 'อยู่ใต้โต๊ะครับ', 'มีแมวในตะกร้าครับ')).toBe('later');
    expect(used('ตะกร้า', 'อยู่ใต้โต๊ะครับ')).toBeNull();
    expect(used('ตะกร้า')).toBeNull();
  });

  it('are found with another ending, and without the article they have on a card', () => {
    expect(used('корзина', 'Кошка сидит в корзине.')).toBe('next');
    expect(used('der Korb', 'Im Korb ist eine Katze.')).toBe('next');
    expect(used("l'umbrella", 'umbrella')).toBe('next');
    expect(used('Hut', 'Das ist gut.')).toBeNull();
  });

  it('leave out what the server, a newer one or an older one, gave no use for', () => {
    const chat = { picture, lines: [you('?', 'shoes')] };
    expect(askedWords(chat, {})).toEqual([]);
    expect(askedWords(chat, { called: [{ thing: 'lamp', word: 'x' }, { thing: 'cat', word: 'แมว' }, { thing: 'shoes', word: '' }] })).toEqual([]);
  });
});
