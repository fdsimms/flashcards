import { describe, expect, it } from 'vitest';
import type { SituationTurn } from '../../../src/reader/api';
import { asBought, boughtIn, handedOver, isWrong, makeStall, meaningAt, moodIn, nameAt, namedLines, readDid, readSelling, saleNow, seenAt, sellingAnswer, sellingSent, stageNote, stallSaid, totalOf, wentAtStall, type Did, type OrderChange, type Selling } from '../../../src/reader/picture/selling';
import type { StallId, StallPoint } from '../../../src/reader/picture/stalls';
import type { ChatLine } from '../../../src/reader/situations';

const still = () => .5; // the usual prices
const at = (stall: StallId): Selling => makeStall(stall, 'th', still);
const NOODLES = at('noodles'), CLOTHES = at('clothes'), FRUIT = at('fruit');
const did = (order: OrderChange[] = [], more: Partial<Did> = {}): Did => ({ order, lowered: [], ...more });
const them = (d?: Did): ChatLine => ({ speaker: 'them', turn: { line: 'x', english: '', words: [], unknown: [], done: false, audio: null, ...(d ? { did: d } : {}) } satisfies SituationTurn });
const you: ChatLine = { speaker: 'you', text: 'x' };
const chat = (...ds: Did[]) => ({ lines: ds.flatMap((d) => [them(d), you]).slice(0, -1) });
const noodles = (...ds: Did[]) => saleNow(chat(...ds), NOODLES);

describe('a bowl of noodles', () => {
  const asked = did([{ thing: 'shrimp' }]), plain = did([{ thing: 'shrimp', option: false }]);

  it('waits for what was asked about it, then comes the wrong way round', () => {
    expect(noodles(asked)).toMatchObject({ order: [{ ware: 'shrimp', count: 1 }], counter: [], slip: null });
    expect(stageNote(noodles(asked))).toBe('Tap a thing to point at it.');
    const sale = noodles(asked, plain);
    expect(sale.counter).toEqual([{ id: 'bowl', ware: 'shrimp', option: true }]);
    expect(stageNote(sale)).toBe('You asked for no chili.');
    expect(isWrong(sale, seenAt(sale, 'noodles', 'bowl'))).toBe(true);
    expect(handedOver(chat(asked, plain), NOODLES)).toEqual(['bowl']);
    expect(stageNote(noodles(did([{ thing: 'pork', option: true }])))).toBe('You asked for chili.');
  });

  it('is put right when the learner says so, and stays right', () => {
    const fixed = noodles(asked, plain, did([], { fixed: true }));
    expect(fixed.counter[0]!.option).toBe(false);
    expect(isWrong(fixed, seenAt(fixed, 'noodles', 'bowl'))).toBe(false);
    expect(stageNote(fixed)).toBe("When you're done, ask to pay.");
    expect(wentAtStall(fixed, NOODLES)).toEqual({ title: 'You got what you ordered', said: ['The seller put chili in, and you had it changed.'] });
    // Asked for once more the same way, it's what's already there.
    expect(noodles(asked, plain, did([{ thing: 'shrimp', option: false }])).counter[0]!.option).toBe(true);
    // Another kind takes its place, as they asked for that one too.
    expect(noodles(asked, plain, did([{ thing: 'pork' }]))).toMatchObject({ order: [{ ware: 'pork', option: false }], counter: [{ ware: 'pork', option: false }], slip: { fixed: true } });
  });

  it("isn't wrong once the learner wants it that way after all, or not at all", () => {
    const after = noodles(asked, plain, did([{ thing: 'shrimp', option: true }]));
    expect(after).toMatchObject({ counter: [{ option: true }], slip: null });
    expect(wentAtStall(after, NOODLES)).toEqual({ title: 'You bought the shrimp noodles', said: ['It came to 60 baht.'] });
    expect(noodles(asked, plain, did([{ thing: 'shrimp', gone: true }]))).toMatchObject({ order: [], counter: [], slip: null });
  });

  it('left as it was is said at the end, with what could have been said', () => {
    const lines = chat(asked, plain, did([], { paid: true })), sale = saleNow(lines, NOODLES);
    expect(wentAtStall(sale, NOODLES)).toEqual({ title: "You didn't get what you ordered", said: ['You asked for no chili, and the seller put chili in.'], couldSay: "This has chili in it. I don't want chili." });
    expect(sellingAnswer(lines, NOODLES)).toEqual({ shows: ['They bought shrimp noodles without chili for 60 baht.'], off: ["This has chili in it. I don't want chili."] });
    expect(moodIn(lines)).toBe('happy');
  });

  it('comes before the water, which is right the first time', () => {
    const sale = noodles(asked, plain, did([], { fixed: true }), did([{ thing: 'water' }]), did([{ thing: 'water', option: false }]));
    expect(sale.counter.map((s) => [s.id, s.option])).toEqual([['bowl', false], ['glass', false]]);
    expect(totalOf(sale)).toBe(70);
    expect(stallSaid('noodles', sale)).toBe('On the stall: pork, shrimp, chili, lime, broth and water. In front of you: shrimp noodles without chili and water without ice.');
  });
});

describe('buying things', () => {
  it('asks how many of what is sold that way, and adds up', () => {
    const half = saleNow(chat(did([{ thing: 'mangoes' }])), FRUIT);
    expect(boughtIn(half)).toEqual([]);
    const sale = saleNow(chat(did([{ thing: 'mangoes' }]), did([{ thing: 'mangoes', count: 1.5 }]), did([{ thing: 'limes', count: 3 }])), FRUIT);
    expect(totalOf(sale)).toBe(105);
    expect(stageNote(sale)).toBe("You're buying 1.5 kilos of mangoes and 3 limes.");
    expect(sellingAnswer(chat(did([{ thing: 'limes', count: 1 }])), FRUIT).shows).toEqual(['They bought 1 lime for 5 baht.']);
  });

  it('says how much in words', () => {
    expect([asBought('mangoes', .5), asBought('mangoes', 1), asBought('bananas', 2), asBought('hat', 1), asBought('shrimp', 1)])
      .toEqual(['half a kilo of mangoes', '1 kilo of mangoes', '2 bunches of bananas', 'hat', 'shrimp noodles']);
    expect(stageNote(saleNow(chat(did([{ thing: 'hat' }])), CLOTHES))).toBe("You're buying the hat.");
  });

  it('costs less once the seller comes down, which they do once', () => {
    const lines = chat(did([], { lowered: ['redShirt', 'bag'] }), did([{ thing: 'redShirt' }, { thing: 'bag' }]));
    const sale = saleNow(lines, CLOTHES);
    expect(boughtIn(sale).map((b) => b.cost)).toEqual([130, 5]);
    expect(wentAtStall(sale, CLOTHES)).toEqual({ title: 'You bought the red shirt and the paper bag', said: ['It came to 135 baht.', 'You got the price down by 20 baht.'] });
    expect(wentAtStall(saleNow(chat(did()), CLOTHES), CLOTHES).title).toBe("You didn't buy anything");
    const sent = sellingSent(lines, CLOTHES).stall.wares;
    expect(sent.find((w) => w.id === 'redShirt')).toMatchObject({ price: 130, low: 0 });
    expect(sent.find((w) => w.id === 'blueShirt')).toMatchObject({ price: 150, low: 130 });
  });
});

describe('what goes to the server', () => {
  it('is the whole stall, what is being bought and what is on the counter', () => {
    const { things, stall } = sellingSent(chat(did([{ thing: 'pork' }]), did([{ thing: 'pork', option: true }])), NOODLES);
    expect(things).toBe(6);
    expect(stall.wares.map((w) => w.id)).toEqual(['pork', 'shrimp', 'chili', 'lime', 'broth', 'water']);
    expect(stall.wares[0]).toEqual({ id: 'pork', name: 'pork', many: false, sold: 'pork noodles', word: 'pork', price: 50, low: 0, per: '', option: 'chili', handed: true, facts: [] });
    expect(stall.order).toEqual([{ thing: 'pork', count: 1, option: 'yes' }]);
    expect(stall.counter).toEqual([{ id: 'bowl', thing: 'pork', option: 'no' }]);
    expect(sellingSent(chat(did([{ thing: 'mangoes' }])), FRUIT).stall.order).toEqual([{ thing: 'mangoes', count: 0, option: '' }]);
  });
});

describe('what is pointed at', () => {
  it('is what it is, and once handed over what it was made into', () => {
    const sale = noodles(did([{ thing: 'shrimp', option: false }]));
    expect(nameAt(seenAt(sale, 'noodles', 'shrimp'))).toBe('shrimp');
    expect(nameAt(seenAt(sale, 'noodles', 'bowl'))).toBe('shrimp noodles');
    expect(meaningAt(seenAt(sale, 'clothes', 'redShirt'))).toBe('shirt');
    expect(meaningAt(seenAt(sale, 'noodles', 'bowl'))).toBe('shrimp noodles');
  });
});

describe('a line said pointing', () => {
  it('is beside the same with the name in it, about the thing as it was then', () => {
    const point = (text: string, about: StallPoint): ChatLine => ({ speaker: 'you', text, about });
    const lines = [them(), point('เอาอันนี้ครับ', 'shrimp'), them(did([{ thing: 'shrimp', option: false }])), point('อันนี้มีพริก', 'bowl'), them(did([], { fixed: true })), point('เอาอันนี้ครับ', 'water'), you];
    const named = [{ index: 1, line: 'เอากุ้งครับ' }, { index: 3, line: 'ก๋วยเตี๋ยวมีพริก' }, { index: 5, line: '' }, { index: 6, line: 'x' }, { index: 40, line: 'x' }];
    expect(namedLines({ lines }, NOODLES, { named, lines: [{ index: 1, meant: "I'll have this." }] })).toEqual([
      { seen: { ware: 'shrimp' }, said: 'เอาอันนี้ครับ', named: 'เอากุ้งครับ', english: "I'll have this." },
      { seen: { ware: 'shrimp', served: { id: 'bowl', ware: 'shrimp', option: true } }, said: 'อันนี้มีพริก', named: 'ก๋วยเตี๋ยวมีพริก', english: '' },
    ]);
    expect(namedLines({ lines }, NOODLES, { lines: [] })).toEqual([]);
  });

  it('is left out when it asked the name, or never said "this"', () => {
    const lines: ChatLine[] = [them(), { speaker: 'you', text: 'x', about: 'shrimp' }];
    const shown = (meant: string) => namedLines({ lines }, NOODLES, { named: [{ index: 1, line: 'y' }], lines: [{ index: 1, meant }] }).length;
    for (const asked of ['And what is this called?', "What's the name of this?", "What's this?", 'How do you say this?', 'How much is the hat?']) expect(shown(asked)).toBe(0);
    for (const said of ['I want this, please.', 'How much is it?', "What's that one cost?"]) expect(shown(said)).toBe(1);
  });
});

describe('reading one back', () => {
  it('keeps what it knows', () => {
    expect(readDid({ order: [{ thing: 'hat', count: 2, option: true }, { thing: 'sofa' }, { thing: 'bag', gone: true }, null, { thing: 'limes', count: -1, option: 'yes' }], lowered: ['hat', 7], fixed: true, paid: 'yes' }))
      .toEqual({ order: [{ thing: 'hat', count: 2, option: true }, { thing: 'bag', gone: true }, { thing: 'limes' }], lowered: ['hat'], fixed: true });
    expect(readDid(undefined)).toEqual({ order: [], lowered: [] });
    expect(readSelling(JSON.parse(JSON.stringify(FRUIT)))).toEqual(FRUIT);
    expect(readSelling({ ...FRUIT, stall: 'bank' })).toBeUndefined();
    expect(readSelling({ ...FRUIT, money: 'shells' })).toBeUndefined();
    expect(readSelling({ ...FRUIT, prices: { hat: 5, sofa: 5, bag: 'x' } })?.prices).toEqual({ hat: 5 });
  });
});
