import { describe, expect, it } from 'vitest';
import type { SituationTurn } from '../../../src/reader/api';
import { askedWords } from '../../../src/reader/picture/asked';
import { makeStall } from '../../../src/reader/picture/selling';
import type { Point } from '../../../src/reader/picture/stalls';
import { makeStranger } from '../../../src/reader/picture/strangers';
import type { ChatLine } from '../../../src/reader/situations';

const them = { speaker: 'them', turn: { line: 'x', english: '', words: [], unknown: [], done: false, audio: null } satisfies SituationTurn } satisfies ChatLine;
const you = (text: string, about?: Point): ChatLine => ({ speaker: 'you', text, ...(about ? { about } : {}) });
const picture = { things: [{ thing: 'table' as const }, { thing: 'shoes' as const, place: 'under' as const, of: 'table' as const, color: 'red' as const }] };
const used = (word: string, ...after: string[]) => askedWords({ picture, lines: [them, you('?', 'basket'), ...after.flatMap((t) => [them, you(t)])] }, { called: [{ thing: 'basket', word }] })[0]?.used;

describe('the words asked for in a picture', () => {
  it('have the thing as it looks in the picture', () => {
    expect(askedWords({ picture, lines: [you('?', 'shoes')] }, { called: [{ thing: 'shoes', word: 'รองเท้า' }] })).toEqual([{ seen: picture.things[1], word: 'รองเท้า', meaning: 'shoe', used: null, comesBack: true }]);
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

  it('at a stall are what was pointed at then, and only some can come back', () => {
    const did = { order: [{ thing: 'pork' as const, option: false }], lowered: [] };
    const lines: ChatLine[] = [them, you('?', 'redShirt'), them, you('?', 'bowl'), { ...them, turn: { ...them.turn, did } } as ChatLine, you('?', 'bowl')];
    const called = [{ thing: 'redShirt', word: 'เสื้อ' }, { thing: 'cat', word: 'แมว' }, { thing: 'chili', word: 'พริก' }];
    expect(askedWords({ picture: makeStall('clothes', 'th'), lines }, { called })).toEqual([{ seen: { ware: 'redShirt' }, word: 'เสื้อ', meaning: 'shirt', used: null, comesBack: true }]);
    const bowl = askedWords({ picture: makeStall('noodles', 'th'), lines: lines.slice(4) }, { called: [{ thing: 'bowl', word: 'ก๋วยเตี๋ยวหมู' }] });
    expect(bowl).toMatchObject([{ seen: { ware: 'pork', served: { option: true } }, meaning: 'pork noodles', comesBack: false }]);
  });

  it('at the bar are what was pointed at on the menu, which is made anew each time', () => {
    const bar = { ...makeStranger('th'), menu: [{ id: 'grapes' as const, price: 60 }, { id: 'beer' as const, price: 90 }] };
    const lines: ChatLine[] = [them, you('?', 'grapes'), them, you('ขอองุ่นครับ')], called = [{ thing: 'grapes', word: 'องุ่น' }, { thing: 'fish', word: 'ปลา' }];
    expect(askedWords({ picture: bar, lines }, { called })).toEqual([{ seen: { food: 'grapes' }, word: 'องุ่น', meaning: 'grape', used: 'next', comesBack: false }]);
  });

  it('at the bar are what’s in a glass, too, asked about by pointing at it', () => {
    const bar = { ...makeStranger('th'), drink: 'beer' as const }, lines: ChatLine[] = [them, you('อันนี้เรียกว่าอะไรครับ', 'glass:stranger'), them, you('ขอเบียร์ครับ')];
    expect(askedWords({ picture: bar, lines }, { called: [{ thing: 'beer', word: 'เบียร์' }] })).toMatchObject([{ seen: { food: 'beer' }, word: 'เบียร์', meaning: 'beer', used: 'next' }]);
  });

  it('leave out what the server, a newer one or an older one, gave no use for', () => {
    const chat = { picture, lines: [you('?', 'shoes')] };
    expect(askedWords(chat, {})).toEqual([]);
    expect(askedWords(chat, { called: [{ thing: 'lamp', word: 'x' }, { thing: 'cat', word: 'แมว' }, { thing: 'shoes', word: '' }] })).toEqual([]);
  });
});
