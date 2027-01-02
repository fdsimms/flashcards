// At a stall (docs/read-and-listen/architecture.md, Situations, "At a stall"): the learner buys something from a seller who sees
// everything they see, so a thing can be pointed at and called "this". What's been asked for, what's on the counter, when it
// isn't what they asked for and what it comes to are worked out here from what each of the seller's lines did (`Did`), never by
// Claude. Pure, so it's tested; nothing here grades a card.
import type { Chat } from '../situations';
import { listed } from './foods';
import type { SellerMood } from './people';
import { amount, factsOf, isServed, isStall, isWare, lowest, MONEY, MOST, pricesFor, STALLS, WARES, type Money, type Option, type PriceList, type ServedId, type StallId, type StallPoint, type WareId } from './stalls';
import type { Language, SituationFeedback } from '../api';

/** What a chat keeps of the stall; what's been bought is worked out from the seller's lines. */
export interface Selling {
  game: 'shop';
  stall: StallId;
  money: Money;
  /** What each thing for sale costs before any haggling. */
  prices: PriceList;
}

/** Something a line settled about what's being bought. */
export interface OrderChange {
  thing: WareId;
  count?: number;
  /** With its option (`Ware.option`) or without. */
  option?: boolean;
  gone?: true;
}

/** What one of the seller's lines did, as the server sends it (selling.py). */
export interface Did {
  order: OrderChange[];
  /** What they came down on the price of. */
  lowered: WareId[];
  /** They put right what they'd handed over wrong. */
  fixed?: true;
  paid?: true;
}

interface Ordered {
  ware: WareId;
  /** Undefined until it's said, for what's sold by the kilo, the bunch or the piece. */
  count?: number;
  option?: boolean;
}

/** Something handed over, as it is, which the first time isn't as it was asked for. */
export interface Served {
  id: ServedId;
  ware: WareId;
  option: boolean;
}

/** What the seller got wrong: the learner `wanted` the option or didn't. */
interface Slip {
  option: Option;
  wanted: boolean;
  fixed: boolean;
}

export interface Sale {
  order: Ordered[];
  counter: Served[];
  prices: PriceList;
  slip: Slip | null;
  paid: boolean;
}

export const makeStall = (stall: StallId, language: Language, random: () => number = Math.random): Selling => ({ game: 'shop', stall, money: MONEY[language], prices: pricesFor(stall, MONEY[language], random) });

// ==== what's been bought ====

type Lines = Pick<Chat, 'lines'>;

/** How things stand after what the seller has said. */
export const saleNow = (chat: Lines, shop: Selling): Sale =>
  chat.lines.reduce<Sale>((sale, l) => (l.speaker === 'them' && l.turn.did ? after(sale, l.turn.did, shop) : sale), { order: [], counter: [], prices: shop.prices, slip: null, paid: false });

function after(was: Sale, did: Did, shop: Selling): Sale {
  let { order, counter, slip } = was;
  const prices = { ...was.prices };
  for (const id of did.lowered) if (shop.prices[id] !== undefined) prices[id] = lowest(id, shop.prices[id]) ?? prices[id];
  for (const { thing, count, option, gone } of did.order) {
    const { serves, slips, per, option: kind } = WARES[thing];
    if (gone) {
      order = order.filter((o) => o.ware !== thing);
      counter = counter.filter((s) => s.ware !== thing);
      if (slips && slip && !slip.fixed) slip = null;
      continue;
    }
    // There's one bowl: another kind of noodles takes the first one's place, with chili or without as that was.
    const same = order.find((o) => o.ware === thing), instead = same ?? order.find((o) => serves && WARES[o.ware].serves === serves);
    const next: Ordered = { ware: thing, count: count ?? same?.count ?? (per ? undefined : 1), option: option ?? instead?.option };
    order = instead ? order.map((o) => (o === instead ? next : o)) : [...order, next];
    if (!serves || !kind || next.option === undefined) continue;
    const there = counter.find((s) => s.id === serves);
    if (there && there.ware === thing && same?.option === next.option) continue;
    const wrong = !there && !!slips && !slip;
    if (wrong) slip = { option: kind, wanted: next.option, fixed: false };
    // Handed over again, it's as they asked. Someone who asks for the other way after all wasn't given the wrong thing.
    else if (there && slip && WARES[there.ware].slips) slip = slip.wanted === next.option ? { ...slip, fixed: true } : null;
    const put: Served = { id: serves, ware: thing, option: wrong ? !next.option : next.option };
    counter = there ? counter.map((s) => (s === there ? put : s)) : [...counter, put];
  }
  if (did.fixed && slip) {
    slip = { ...slip, fixed: true };
    counter = counter.map((s) => ({ ...s, option: order.find((o) => o.ware === s.ware)?.option ?? s.option }));
  }
  return { order, counter, prices, slip, paid: was.paid || !!did.paid };
}

/** Whether there's nothing more to ask about it. */
const settled = ({ ware, count, option }: Ordered): boolean => count !== undefined && (!WARES[ware].option || option !== undefined);

/** What's being bought, with what each comes to. */
export function boughtIn(sale: Sale): { ware: WareId; option?: boolean; count: number; cost: number }[] {
  return sale.order.filter(settled).map(({ ware, option, count = 1 }) => ({ ware, option, count, cost: count * (sale.prices[ware] ?? 0) }));
}

export const totalOf = (sale: Sale): number => boughtIn(sale).reduce((sum, b) => sum + b.cost, 0);

// ==== as the screen says it ====

/** So many of a thing: "2 kilos of mangoes", "3 limes", "shrimp noodles". */
export function asBought(ware: WareId, count: number): string {
  const { english, sold, word, per } = WARES[ware];
  if (!per) return sold ?? english;
  if (per === 'piece') return `${count} ${count === 1 ? word ?? english : english}`;
  if (count === .5) return `half a ${per} of ${english}`;
  return `${count} ${count === 1 ? per : per === 'bunch' ? 'bunches' : 'kilos'} of ${english}`;
}

const howHad = (ware: WareId, option: boolean | undefined) => (option === undefined ? '' : ` ${option ? 'with' : 'without'} ${WARES[ware].option}`);
const an = (ware: WareId, count: number) => (WARES[ware].per ? '' : 'the ') + asBought(ware, count);

/**
 * The line under the picture, in English: what the learner asked for when that isn't what they got, since a picture can't
 * show that something is missing (the owner, 31 December 2026), or else what they're buying or what they can do.
 */
export function stageNote(sale: Sale): string {
  const { slip, counter, order, paid } = sale;
  if (slip && !slip.fixed) return `You asked for ${slip.wanted ? '' : 'no '}${slip.option}.`;
  if (paid) return "You've paid.";
  if (counter.length) return "When you're done, ask to pay.";
  const bought = boughtIn({ ...sale, order: order.filter((o) => !WARES[o.ware].serves) });
  return bought.length ? `You're buying ${listed(bought.map((b) => an(b.ware, b.count)))}.` : 'Tap a thing to point at it.';
}

/** What VoiceOver says of the picture: what's on the stall, and what's been handed over, as it is. */
export function stallSaid(stall: StallId, { counter }: Sale): string {
  const on = `On the stall: ${listed(STALLS[stall].wares.map((id) => WARES[id].english))}.`;
  return counter.length ? `${on} In front of you: ${listed(counter.map((s) => `${nameAt({ ware: s.ware, served: s })}${howHad(s.ware, s.option)}`))}.` : on;
}

/** How the seller looks after their newest line. */
export function moodIn(chat: Lines): SellerMood {
  const last = chat.lines.filter((l) => l.speaker === 'them').at(-1);
  const did = last?.speaker === 'them' ? last.turn.did : undefined;
  return did?.paid ? 'happy' : did?.fixed ? 'sorry' : 'talking';
}

/** What the newest line handed over, which the screen drops in. */
export function handedOver(chat: Lines, shop: Selling): ServedId[] {
  if (chat.lines[chat.lines.length - 1]?.speaker !== 'them') return [];
  const was = saleNow({ lines: chat.lines.slice(0, -1) }, shop).counter;
  return saleNow(chat, shop).counter.filter((s) => !was.some((w) => w.id === s.id && w.ware === s.ware && w.option === s.option)).map((s) => s.id);
}

/** Something at a stall as the learner sees it. */
export interface AtStall {
  ware: WareId;
  /** Set for what's been handed over. */
  served?: Served;
}

export function seenAt(sale: Sale, stall: StallId, id: StallPoint): AtStall {
  const served = sale.counter.find((s) => s.id === id);
  if (served) return { ware: served.ware, served };
  return { ware: isWare(id) ? id : STALLS[stall].wares.find((w) => WARES[w].serves === id) ?? STALLS[stall].wares[0]! };
}

/** What it is, without its article. */
export const nameAt = ({ ware, served }: AtStall): string => (served ? WARES[ware].sold ?? WARES[ware].english : WARES[ware].english);
/** What the word for it means, when they ask what it's called. */
export const meaningAt = (seen: AtStall): string => (seen.served ? nameAt(seen) : WARES[seen.ware].word ?? WARES[seen.ware].english);

/** Whether what's pointed at isn't as the learner asked for it. */
export const isWrong = (sale: Sale, { served }: AtStall): boolean => !!served && !!sale.slip && !sale.slip.fixed && WARES[served.ware].option === sale.slip.option;

// ==== what the server is sent ====

const yesNo = (v: boolean | undefined) => (v === undefined ? '' as const : v ? 'yes' as const : 'no' as const);

/** What a turn is sent: all of it, since the seller is there too. */
export function sellingSent(chat: Lines, shop: Selling) {
  const sale = saleNow(chat, shop), { place, first, courses, rules, wares } = STALLS[shop.stall];
  return {
    things: wares.length,
    stall: {
      place, first, courses: [...courses], rules: [...rules], money: shop.money, most: MOST,
      wares: wares.map((id) => {
        const { english, many, sold, word, per, option, serves } = WARES[id], price = sale.prices[id] ?? 0;
        const low = price === shop.prices[id] ? lowest(id, price) : undefined;
        return { id, name: english, many: !!many, sold: sold ?? english, word: word ?? english, price, low: low ?? 0, per: per ?? '' as const, option: option ?? '', handed: !!serves, facts: factsOf(id, shop.money) };
      }),
      order: sale.order.map((o) => ({ thing: o.ware, count: o.count ?? 0, option: yesNo(o.option) })),
      counter: sale.counter.map((s) => ({ id: s.id, thing: s.ware, option: yesNo(s.option) })),
    },
  };
}

/** How to say that something isn't right, for when the learner never did: in English, for the server to put in the language. */
const wrongly = ({ option, wanted }: Slip): string => (wanted ? `This doesn't have ${option} in it. I'd like ${option}.` : `This has ${option} in it. I don't want ${option}.`);

/** What the feedback is sent besides: what was bought, and what could have been said. */
export function sellingAnswer(chat: Lines, shop: Selling) {
  const sale = saleNow(chat, shop);
  return {
    shows: boughtIn(sale).map((b) => `They bought ${asBought(b.ware, b.count)}${howHad(b.ware, b.option)} for ${amount(b.cost, shop.money)}.`),
    off: sale.slip && !sale.slip.fixed ? [wrongly(sale.slip)] : [],
  };
}

// ==== how it went ====

/** What the seller got wrong and whether the learner had it put right; null when nothing was. */
function howServed({ slip }: Sale): { right: boolean; title: string; said: string; couldSay?: string } | null {
  if (!slip) return null;
  const { option, wanted, fixed } = slip, did = wanted ? `left the ${option} out` : `put ${option} in`;
  if (fixed) return { right: true, title: 'You got what you ordered', said: wanted ? `The seller ${did}, and you had it put in.` : `The seller ${did}, and you had it changed.` };
  return { right: false, title: "You didn't get what you ordered", said: `You asked for ${wanted ? '' : 'no '}${option}, and the seller ${did}.`, couldSay: wrongly(slip) };
}

/**
 * How it went, over the picture as it was left: what was wrong with what the seller handed over and whether it was put
 * right, or what was bought and what it came to.
 */
export function wentAtStall(sale: Sale, shop: Selling): { title: string; said: string[]; couldSay?: string } {
  const bought = boughtIn(sale), served = howServed(sale);
  if (!bought.length) return { title: "You didn't buy anything", said: [] };
  const off = bought.reduce((sum, { ware, count }) => sum + count * ((shop.prices[ware] ?? 0) - (sale.prices[ware] ?? 0)), 0);
  const said = [`It came to ${amount(totalOf(sale), shop.money)}.`, ...(off ? [`You got the price down by ${amount(off, shop.money)}.`] : [])];
  if (served) return { title: served.title, said: [served.said], couldSay: served.couldSay };
  return { title: `You bought ${listed(bought.map((b) => an(b.ware, b.count)))}`, said };
}

/** A line said pointing at something, as it was said and as it goes with the thing's name. */
export interface NamedLine {
  seen: AtStall;
  said: string;
  named: string;
  /** The English of what was said, '' from an older server. */
  english: string;
}

// A line's own English decides whether the same with a name in it says anything: Claude is told to leave these out,
// and doesn't always.
const SAYS_THIS = /\b(this|these|that|those|it|one|ones)\b/i;
const ASKS_NAME = /\b(called|name|how (do|would|can) (you|i) say|what('s| is| are) (this|that|these|those|it)[^a-z]*$)/i;

/** What the learner pointed at and called "this", in the order they did. One said the same way about the same thing again is there once. */
export function namedLines(chat: Lines, shop: Selling, feedback: Pick<SituationFeedback, 'named'> & { lines: readonly Pick<SituationFeedback['lines'][number], 'index' | 'meant'>[] }): NamedLine[] {
  const out: NamedLine[] = [];
  for (const { index, line: named } of feedback.named ?? []) {
    const l = chat.lines[index];
    if (l?.speaker !== 'you' || !isStallPoint(l.about) || !named) continue;
    const seen = seenAt(saleNow({ lines: chat.lines.slice(0, index) }, shop), shop.stall, l.about);
    const english = feedback.lines.find((f) => f.index === index)?.meant ?? '';
    // With no English (an older server) there's nothing to tell by, so it's shown.
    if (english && (ASKS_NAME.test(english) || !SAYS_THIS.test(english))) continue;
    if (out.some((o) => o.named === named && o.said === l.text)) continue;
    out.push({ seen, said: l.text, named, english });
  }
  return out;
}

// ==== reading one back ====

/** A turn's `did`, leaving out what this app doesn't have (a newer server's). */
export function readDid(v: unknown): Did {
  const r = v as Partial<Record<keyof Did, unknown>> | null | undefined;
  const order = (Array.isArray(r?.order) ? r.order : []).flatMap((x): OrderChange[] => {
    const o = x as Partial<Record<keyof OrderChange, unknown>> | null;
    if (!o || !isWare(o.thing)) return [];
    if (o.gone === true) return [{ thing: o.thing, gone: true }];
    return [{ thing: o.thing, ...(typeof o.count === 'number' && o.count > 0 ? { count: o.count } : {}), ...(typeof o.option === 'boolean' ? { option: o.option } : {}) }];
  });
  return { order, lowered: (Array.isArray(r?.lowered) ? r.lowered : []).filter(isWare), ...(r?.fixed === true ? { fixed: true as const } : {}), ...(r?.paid === true ? { paid: true as const } : {}) };
}

/** A saved one, or undefined when it isn't one. */
export function readSelling(v: unknown): Selling | undefined {
  const r = v as Partial<Record<keyof Selling, unknown>> | null | undefined;
  if (!r || !isStall(r.stall) || !Object.values(MONEY).some((m) => m === r.money) || typeof r.prices !== 'object' || !r.prices) return undefined;
  const prices = Object.entries(r.prices).filter(([id, p]) => isWare(id) && Number.isInteger(p) && p > 0);
  return { game: 'shop', stall: r.stall, money: r.money as Money, prices: Object.fromEntries(prices) };
}

/** What can be pointed at, as a line keeps it. */
export const isStallPoint = (v: unknown): v is StallPoint => isWare(v) || isServed(v);
