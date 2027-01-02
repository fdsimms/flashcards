import { describe, expect, it } from 'vitest';
import type { SituationTurn } from '../../../src/reader/api';
import { eveningOf, freshIn, meetingAnswer, meetingSent, nameAbove, readMet, slipNow, wentAtBar, whoAnswers, type Met } from '../../../src/reader/picture/meeting';
import { amountsNear, checkWaiting, menuOut, onOffer, owes, priceTag, tableOn, tableSaid, totalOf, wentAtTable, withCaught, type Glass, type Ordered } from '../../../src/reader/picture/orders';
import { FACTS, type Meeting } from '../../../src/reader/picture/strangers';
import type { Chat } from '../../../src/reader/situations';

const MENU = [{ id: 'fish', price: 180 }, { id: 'shrimp', price: 160 }, { id: 'salad', price: 80 }, { id: 'rice', price: 20 }, { id: 'mango', price: 60 }, { id: 'cake', price: 70 }, { id: 'beer', price: 90 }, { id: 'tea', price: 50 }] satisfies Meeting['menu'];
const PLOY: Meeting = { game: 'meet', language: 'th', name: 'Ploy', spelled: 'พลอย', gender: 'female', face: 'denim', manner: 'shy', home: 'Chiang Mai', work: 'nurse', loves: 'mangoes', hates: 'shrimp', shared: 'hates', drink: 'wine', snacks: [], menu: MENU };
type Line = Chat['lines'][number];
const met = (did: Partial<Met>): Line => ({ speaker: 'them', turn: { line: 'ค่ะ', english: 'Yes.', words: [], unknown: [], done: false, audio: null, met: { who: 'stranger', told: [], heard: [], mood: 'talking', order: [], ...did } } satisfies SituationTurn });
const one = (thing: Ordered['thing'], over: Partial<Ordered> = {}): Ordered => ({ thing, count: 1, for: [], ...over });
const waiter = (order: Ordered[], did: Partial<Met> = {}) => met({ who: 'waiter', order, ...did });
const mine = (about?: 'fish' | Glass): Line => ({ speaker: 'you', text: 'ครับ', ...(about ? { about } : {}) });
const chat = (...lines: Line[]) => ({ lines, done: false }) as unknown as Chat;
const tabOf = (m: Meeting, ...lines: Line[]) => eveningOf(chat(...lines), m).tab;
/** Everything found out. */
const ALL = [met({}), mine(), met({ told: [...FACTS] })];

describe('ordering at the bar', () => {
  it('puts a dish on the table, then takes the menu away when there’s no room for another', () => {
    const first = [met({}), mine(), waiter([one('fish')])];
    const tab = tabOf(PLOY, ...first);
    expect(tableOn(tab)).toEqual({ left: 'fish', right: 'menu', learner: 'limeSoda', stranger: 'wine' });
    expect(tableSaid(tab)).toBe('On the table: the menu and a grilled fish.');
    expect([menuOut(tab), owes(tab), totalOf(tab, PLOY)]).toEqual([true, true, 180]);
    expect(freshIn(chat(...first), PLOY).spots).toEqual(['left']);
    const two = [...first, mine(), waiter([one('rice')])], full = tabOf(PLOY, ...two);
    expect(tableOn(full)).toMatchObject({ left: 'fish', right: 'rice' });
    expect([menuOut(full), totalOf(full, PLOY), freshIn(chat(...two), PLOY).spots]).toEqual([false, 200, ['right']]);
    // There's no room for more, whatever a line says.
    expect(tabOf(PLOY, ...two, mine(), waiter([one('cake')]))).toMatchObject({ items: full.items, dishes: full.dishes });
  });

  it('is two plates for two of one, and a glass each for two drinks', () => {
    const tab = tabOf(PLOY, met({}), mine(), waiter([one('salad', { count: 2 }), one('beer', { count: 2 })]));
    expect(tableOn(tab)).toEqual({ left: 'salad', right: 'salad', learner: 'beer', stranger: 'beer' });
    expect(totalOf(tab, PLOY)).toBe(340);
    expect(tabOf(PLOY, met({}), mine(), waiter([one('beer')])).glasses).toEqual({ learner: 'beer', stranger: 'wine' });
    expect(tabOf(PLOY, met({}), mine(), waiter([one('beer', { for: ['stranger'] })])).glasses).toEqual({ learner: 'limeSoda', stranger: 'beer' });
    // Nobody else is there for a third.
    expect(tabOf(PLOY, met({}), mine(), waiter([one('beer', { count: 3 })])).glasses).toEqual({ learner: 'beer', stranger: 'beer' });
  });

  it('can be taken back, and isn’t paid for then', () => {
    const tab = tabOf(PLOY, met({}), mine(), waiter([one('fish'), one('tea')]), mine(), waiter([one('fish', { gone: true }), one('tea', { gone: true }), one('cake')]));
    expect(tab).toMatchObject({ items: [{ id: 'cake', count: 1 }], dishes: [{ id: 'cake', asked: 'cake' }], glasses: { learner: 'limeSoda', stranger: 'wine' } });
  });

  it('can be another of what’s in a glass already, though that isn’t on the menu', () => {
    expect(onOffer(PLOY).slice(8)).toEqual([{ id: 'limeSoda', price: 45 }, { id: 'wine', price: 120 }]);
    expect(onOffer({ ...PLOY, drink: 'beer' }).map((i) => i.id).slice(8)).toEqual(['limeSoda']);
    // What they had last time is poured from the start.
    expect(onOffer({ ...PLOY, glasses: { learner: 'tea', stranger: 'milk' } }).map((i) => i.id).slice(8)).toEqual(['milk']);
    const tab = tabOf(PLOY, met({}), mine('glass:learner'), waiter([one('limeSoda')]), mine('glass:stranger'), waiter([one('wine')]));
    expect(tab.glasses).toEqual({ learner: 'wine', stranger: 'wine' });
    expect(totalOf(tab, PLOY)).toBe(165);
  });

  it('has no menu with a server that doesn’t know it, or from before there was one', () => {
    const old: Line = { speaker: 'them', turn: { ...(met({}) as Extract<Line, { speaker: 'them' }>).turn, met: readMet({ who: 'stranger' }) } };
    expect(menuOut(tabOf(PLOY))).toBe(true);
    expect(menuOut(tabOf(PLOY, old))).toBe(false);
    expect(menuOut(tabOf(PLOY, met({})))).toBe(true);
    expect(tabOf({ ...PLOY, menu: undefined }, met({})).open).toBe(false);
    expect(meetingSent(chat(old, mine()), PLOY).meeting).not.toHaveProperty('menu');
  });
});

describe('the waiter', () => {
  const WRONG: Meeting = { ...PLOY, wrong: 'salad' };
  const brought = [met({}), mine('fish'), waiter([one('fish')])];
  it('is who the line is by, and doesn’t count as getting to know someone', () => {
    expect(nameAbove(chat(...brought), 2, PLOY)).toBe('Waiter');
    expect(whoAnswers(chat(met({}), mine('fish')), PLOY)).toBe('The stranger or the waiter');
  });

  it('may bring the wrong dish, once, and changes it when told', () => {
    const wrong = tabOf(WRONG, ...brought);
    expect(tableOn(wrong)).toMatchObject({ left: 'salad' });
    expect(slipNow(chat(...brought), WRONG)).toBe('You ordered a grilled fish.');
    expect(slipNow(chat(...brought, mine()), WRONG)).toBe('You ordered a grilled fish.');
    expect(slipNow(chat(...brought, mine(), met({})), WRONG)).toBeUndefined();
    expect(meetingSent(chat(...brought, mine()), WRONG).meeting).toMatchObject({ menu: { slip: { asked: 'fish', brought: 'salad' }, dishes: ['salad'], ordered: [{ thing: 'fish', count: 1 }] } });
    // It's what they ordered that's paid for.
    expect(totalOf(wrong, WRONG)).toBe(180);
    const right = [...brought, mine(), waiter([], { fixed: true })];
    expect(tableOn(tabOf(WRONG, ...right))).toMatchObject({ left: 'fish' });
    expect(freshIn(chat(...right), WRONG).spots).toEqual(['left']);
    expect(meetingSent(chat(...right, mine()), WRONG).meeting).not.toMatchObject({ menu: { slip: expect.anything() } });
    expect(tableOn(tabOf(WRONG, ...right, mine(), waiter([one('cake')])))).toMatchObject({ right: 'cake' });
  });

  it('gets right what’s on the table already, two of something, and the dish it would be', () => {
    for (const order of [[one('salad')], [one('fish', { count: 2 })]]) expect(tabOf(WRONG, met({}), mine(), waiter(order)).slip).toBeNull();
    expect(tabOf(WRONG, met({}), mine(), waiter([one('salad')]), mine(), waiter([one('fish')])).slip).toBeNull();
  });
});

describe('the check', () => {
  const asked = [met({}), mine(), waiter([one('fish'), one('beer', { count: 2 })]), mine(), waiter([], { bill: true })];
  it('has three amounts that could be taken for each other, the same ones each time', () => {
    expect(amountsNear(360)).toEqual([350, 360, 630]);
    for (const n of [3, 9, 11, 14, 20, 45, 90, 100, 110, 360, 405, 999, 1000, 1450, 2380, 11000]) {
      const near = amountsNear(n);
      expect(near, String(n)).toHaveLength(3);
      expect(near).toEqual([...new Set(near)].sort((a, b) => a - b));
      expect(near).toContain(n);
      expect(near.every((x) => x > 0 && String(x).length <= String(n).length + 1), `${n}: ${near}`).toBe(true);
      expect(amountsNear(n)).toEqual(near);
    }
    expect([priceTag(1450, PLOY), priceTag(12, { language: 'pl' }), priceTag(1200, { language: 'ja' })]).toEqual(['฿1,450', '12 zł', '¥1,200']);
  });

  it('waits for the learner to pick what they heard', () => {
    const waiting = chat(...asked);
    expect(checkWaiting(waiting, 360)).toEqual({ index: 4, tried: [] });
    const wrong = withCaught(waiting, 4, 350);
    expect(checkWaiting(wrong, 360)).toEqual({ index: 4, tried: [350] });
    expect(checkWaiting(withCaught(wrong, 4, 360), 360)).toBeUndefined();
    expect(checkWaiting(chat(...asked, mine()), 360)).toBeUndefined();
    expect(checkWaiting(chat(...asked.slice(0, 3)), 360)).toBeUndefined();
    const tab = eveningOf(waiting, PLOY).tab;
    expect([menuOut(tab), owes(tab), tab.billed]).toEqual([false, false, true]);
  });
});

describe('how ordering went', () => {
  const notes = (m: Meeting, ...lines: Line[]) => wentAtTable(chat(...lines), tabOf(m, ...lines), m, eveningOf(chat(...lines), m).known);
  it('is what was ordered and what it came to', () => {
    const order = [met({}), mine(), waiter([one('fish'), one('beer', { count: 2 })])], bill = waiter([], { bill: true });
    expect(notes(PLOY, met({}))).toEqual([]);
    expect(notes(PLOY, ...order)).toEqual([{ foods: ['fish', 'beer'], title: 'You ordered a grilled fish and 2 beers.' }]);
    const paid = (...caught: number[]) => notes(PLOY, ...caught.reduce((c, n) => withCaught(c, 4, n), chat(...order, mine(), bill)).lines)[0]!.said;
    expect([paid(), paid(360), paid(350, 360)]).toEqual(['It came to 360 baht.', 'It came to 360 baht, and you heard it right.', 'It came to 360 baht. You picked 350 first.']);
  });

  it('says how to have the wrong dish changed, when it never was', () => {
    const wrong: Meeting = { ...PLOY, wrong: 'salad' }, lines = [met({}), mine(), waiter([one('fish')])];
    expect(notes(wrong, ...lines)[1]).toEqual({ foods: ['salad'], title: 'The waiter brought a salad by mistake.', couldSay: "This isn't what I ordered. I ordered a grilled fish." });
    expect(notes(wrong, ...lines, mine(), waiter([], { fixed: true }))[1]).toEqual({ foods: ['salad'], title: 'The waiter brought a salad by mistake.', said: 'You had it changed.' });
    const all = [...ALL, mine(), waiter([one('fish')])];
    expect(meetingAnswer(chat(...all), wrong).off).toEqual(["This isn't what I ordered. I ordered a grilled fish."]);
    expect(wentAtBar(chat(...all), wrong, { said: ['อันนี้ไม่ได้สั่งครับ'] }).wrongDish).toBe('อันนี้ไม่ได้สั่งครับ');
    expect(wentAtBar(chat(...all), PLOY, { said: [] }).wrongDish).toBe('');
  });

  it('is what the learner knew when they ordered for her', () => {
    const order = [mine(), met({ refused: 'shrimp', told: ['hates'] }), mine(), waiter([one('mango', { for: ['stranger'] })])];
    expect(notes(PLOY, ...ALL, ...order).slice(1)).toEqual([
      { foods: ['mango'], title: 'You ordered a mango for Ploy.', said: 'You knew that Ploy loves mangoes.' },
      { foods: ['shrimp'], title: 'You tried to order some shrimp for Ploy.', said: "You'd found out that Ploy can't stand shrimp." },
    ]);
    // When it's how the learner finds out, nothing was forgotten, and nothing was known.
    expect(notes(PLOY, met({}), ...order)).toHaveLength(1);
    expect(eveningOf(chat(met({}), ...order), PLOY).known.has('hates')).toBe(true);
  });
});

describe('what the server is sent of the table', () => {
  it('is the menu with what each costs, and how things stand', () => {
    const { meeting } = meetingSent(chat(...ALL, mine(), waiter([one('mango', { for: ['stranger'] }), one('tea')]), mine()), PLOY);
    expect(meeting).toMatchObject({ table: 'a glass of red wine in front of Ploy, a tea in front of the learner', menu: { money: 'baht', room: 1, billed: false, ordered: [{ thing: 'mango', count: 1 }, { thing: 'tea', count: 1 }], dishes: ['mango'] } });
    expect((meeting as { menu?: { items: unknown[] } }).menu!.items.slice(1, 3)).toEqual([{ id: 'shrimp', name: 'shrimp', price: 160, drink: false, hated: true, loved: false }, { id: 'salad', name: 'salad', price: 80, drink: false, hated: false, loved: false }]);
  });

  it('is read back, leaving out what this app doesn’t have', () => {
    const did = { who: 'waiter', told: [], heard: [], mood: 'talking', order: [{ thing: 'fish', count: 2, for: ['learner', 'stranger'] }], refused: 'shrimp', fixed: true, bill: true };
    expect(readMet(JSON.parse(JSON.stringify(did)))).toEqual(did);
    expect(readMet({ ...did, order: [{ thing: 'stew', count: 1 }, { thing: 'rice', count: 0, for: ['cook'], gone: true }, null], refused: 'stew', fixed: 'yes' })).toMatchObject({ order: [{ thing: 'rice', count: 1, for: [], gone: true }] });
    expect(readMet({ who: 'waiter', refused: 'fish' })).toEqual({ who: 'waiter', told: [], heard: [], mood: 'talking' });
  });
});
