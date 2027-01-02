// Ordering at the bar (docs/read-and-listen/architecture.md, Situations, "Meeting someone"): what's been ordered off the menu
// (menu.ts) and for whom, what's on the table, when the waiter brought something else, and what it comes to. All of it is
// worked out here from what each of the others' lines did (`Served`), never by Claude. Pure, so it's tested; nothing here
// grades a card.
import type { Chat } from '../situations';
import type { Spot } from './bar';
import { countOf, FOODS, isDrink, isFood, usualPrice, type FoodId } from './foods';
import type { MenuItem } from './menu';
import { amount, MONEY, type Money } from './stalls';
import { firstGlasses, LIKES, type Glasses, type Meeting } from './strangers';

/** Who something is for. */
export type Guest = 'learner' | 'stranger' | 'friend';
const GUESTS: readonly Guest[] = ['learner', 'stranger', 'friend'];
/** Somebody's glass, as it's picked with a tap: what's in it can change, and two can have the same. */
export type Glass = `glass:${Guest}`;
export const glassOf = (guest: Guest): Glass => `glass:${guest}`;
/** Whose glass has been picked, if it's a glass. */
export const guestAt = (point: unknown): Guest | undefined => GUESTS.find((g) => glassOf(g) === point);
export const isGlass = (point: unknown): point is Glass => !!guestAt(point);

/** Something a line settled about what's being ordered. */
export interface Ordered {
  thing: FoodId;
  count: number;
  for: Guest[];
  /** They changed their mind, so it's taken back. */
  gone?: true;
}
/** What a line did with the menu, as the server sends it (ordering.py). Without an `order` at all it's from a server older than the menu. */
export interface Served {
  order?: Ordered[];
  /** Ordered for somebody who then said they can't stand it, so it wasn't. */
  refused?: FoodId;
  /** The waiter changed what they'd brought wrong. */
  fixed?: true;
  /** It's the line that says what it all comes to. */
  bill?: true;
}

/** A dish on the table, as it is, and as it was asked for. */
export interface Dish { id: FoodId; asked: FoodId }
/** How the table stands. */
export interface Tab {
  /** There's a menu to order from, which a server older than it doesn't know. */
  open: boolean;
  /** Everything to pay for. */
  items: { id: FoodId; count: number }[];
  /** On the table, the newest last. */
  dishes: Dish[];
  /** What's in front of each to drink. */
  glasses: Glasses;
  /** What the waiter brought instead of what was asked for. */
  slip: { asked: FoodId; brought: FoodId; fixed: boolean } | null;
  /** What was ordered for the stranger once the friend was there, which is from memory. */
  treats: FoodId[];
  /** What they couldn't stand of that, though the learner had been told. */
  forgot: FoodId[];
  billed: boolean;
}

/** How many dishes there's room for. */
export const ROOM = 2;

export const newTab = (m: Meeting): Tab => ({ open: !!m.menu, items: [], dishes: [], glasses: firstGlasses(m), slip: null, treats: [], forgot: [], billed: false });

/** What the waiter serves: what's on the menu, and what was in front of them when the learner sat down, so that another one can be ordered. */
export function onOffer(m: Meeting): MenuItem[] {
  const { learner, stranger } = firstGlasses(m), menu = m.menu ?? [];
  return [...menu, ...[...new Set([learner, stranger])].filter((id) => !menu.some((i) => i.id === id)).map((id) => ({ id, price: usualPrice(id, MONEY[m.language]) }))];
}

/** How the table stands after a line. `here`: the friend is there. `told`: the learner knows what the stranger can't stand. */
export function afterServed(was: Tab, did: Served, m: Meeting, { here, told }: { here: boolean; told: boolean }): Tab {
  if (!was.open) return was;
  if (!did.order) return { ...was, open: false };
  let { items, dishes, glasses, slip, treats, forgot } = was;
  for (const { thing, count: asked, for: who, gone } of did.order) {
    // Only what's served, and no more dishes than there's room for.
    const count = isDrink(thing) ? asked : Math.min(asked, ROOM - dishes.length);
    if (!onOffer(m).some((i) => i.id === thing)) continue;
    if (gone) {
      items = items.filter((i) => i.id !== thing);
      dishes = dishes.filter((d) => d.asked !== thing);
      // What they had before it is in front of them again.
      const first = firstGlasses(m);
      glasses = { learner: glasses.learner === thing ? first.learner : glasses.learner, stranger: glasses.stranger === thing ? first.stranger : glasses.stranger, ...(glasses.friend && glasses.friend !== thing ? { friend: glasses.friend } : {}) };
      if (slip && !slip.fixed && slip.asked === thing) slip = null;
      continue;
    }
    if (count < 1) continue;
    items = items.some((i) => i.id === thing) ? items.map((i) => (i.id === thing ? { ...i, count: i.count + count } : i)) : [...items, { id: thing, count }];
    if (here && who.includes('stranger')) treats = [...treats, thing];
    if (isDrink(thing)) {
      for (const guest of glassesFor(who, count, here)) glasses = { ...glasses, [guest]: thing };
      continue;
    }
    const wrong = !slip && count === 1 && m.wrong && m.wrong !== thing && !dishes.some((d) => d.id === m.wrong) ? m.wrong : undefined;
    if (wrong) slip = { asked: thing, brought: wrong, fixed: false };
    dishes = [...dishes, ...Array.from({ length: count }, () => ({ id: wrong ?? thing, asked: thing }))];
  }
  if (did.fixed && slip) {
    slip = { ...slip, fixed: true };
    dishes = dishes.map((d) => ({ id: d.asked, asked: d.asked }));
  }
  if (did.refused && here && told) forgot = [...forgot, did.refused];
  return { ...was, items, dishes, glasses, slip, treats, forgot, billed: was.billed || !!did.bill };
}

/** Who gets a glass: whoever it was said to be for, or the learner, and the stranger as well when there are more. */
const glassesFor = (who: readonly Guest[], count: number, here: boolean): Guest[] => (who.length ? who : GUESTS.slice(0, count)).filter((g) => here || g !== 'friend');

/** The friend comes over. On a full table the first dish has been eaten, so there's something to order for the stranger. */
export const clearedFor = (tab: Tab): Tab => (tab.dishes.length < ROOM ? tab : { ...tab, dishes: tab.dishes.slice(1) });

/** Whether the menu is on the table: there's room for something on it, and they haven't asked for the check. */
export const menuOut = (tab: Tab): boolean => tab.open && !tab.billed && tab.dishes.length < ROOM;
/** The dish that isn't what was ordered, while it's there. */
export const wrongOn = (tab: Tab): Dish | undefined => tab.dishes.find((d) => d.id !== d.asked);
/** Whether there's anything still to pay. */
export const owes = (tab: Tab): boolean => tab.items.length > 0 && !tab.billed;

/** What's where on the table, as it's drawn (bar.ts): the menu on the right until a second dish takes its place. */
export const tableOn = (tab: Tab): Partial<Record<Spot, FoodId | 'menu'>> => ({
  ...(tab.dishes[0] ? { left: tab.dishes[0].id } : {}), ...(tab.dishes[1] ? { right: tab.dishes[1].id } : menuOut(tab) ? { right: 'menu' as const } : {}), ...tab.glasses,
});
/** Where something has just been put down. What only moved over for it isn't new. */
export function putDown(was: Tab, now: Tab): Spot[] {
  const before = tableOn(was), all = was.dishes.map((d) => d.id);
  return (Object.entries(tableOn(now)) as [Spot, FoodId | 'menu'][]).filter(([spot, id]) => id !== 'menu' && before[spot] !== id && (isDrink(id) || now.dishes.length > was.dishes.length || !all.includes(id))).map(([spot]) => spot);
}

export const totalOf = (tab: Tab, m: Meeting): number => { const offered = onOffer(m); return tab.items.reduce((sum, { id, count }) => sum + count * (offered.find((i) => i.id === id)?.price ?? 0), 0); };

/** A price as the menu has it. */
const TAGS: Record<Money, (n: string) => string> = { baht: (n) => `฿${n}`, euros: (n) => `€${n}`, dollars: (n) => `$${n}`, yen: (n) => `¥${n}`, rubles: (n) => `${n} ₽`, zlotys: (n) => `${n} zł`, kroner: (n) => `${n} kr` };
export const priceTag = (price: number, m: Pick<Meeting, 'language'>): string => TAGS[MONEY[m.language]](price.toLocaleString('en-US'));

// ==== the check ====

/** What it could have been taken for: another ten or hundred, or two figures the other way round, smallest first with the right one among them. Always the same three for a total. */
export function amountsNear(total: number): number[] {
  const figures = String(total).split(''), last = figures.length;
  const swaps = figures.flatMap((_, i) => (i + 1 < last && figures[i] !== figures[i + 1] && figures[i + 1] !== '0' ? [Number([...figures.slice(0, i), figures[i + 1], figures[i], ...figures.slice(i + 2)].join(''))] : []));
  const unit = total >= 1000 ? 100 : total >= 20 ? 10 : 1;
  const around = Math.floor(total / unit) % 2 ? [total + unit, total - unit, total + 2 * unit] : [total - unit, total + unit, total - 2 * unit];
  const others = [...new Set([...swaps.slice(0, 1), ...around])].filter((n) => n > 0 && n !== total).slice(0, 2);
  return [total, ...others].sort((a, b) => a - b);
}

/** The line that says what it comes to, while that's the newest and the learner hasn't picked out the right amount: where it is and what it says. */
export function checkWaiting(chat: Pick<Chat, 'lines'>, total: number): { index: number; tried: readonly number[] } | undefined {
  const index = chat.lines.length - 1, last = chat.lines[index];
  return last?.speaker === 'them' && last.turn.met?.bill && !last.caught?.includes(total) ? { index, tried: last.caught ?? [] } : undefined;
}

/** The chat with an amount picked as what the waiter said. */
export const withCaught = <C extends Pick<Chat, 'lines'>>(chat: C, index: number, n: number): C =>
  ({ ...chat, lines: chat.lines.map((l, i) => (i === index && l.speaker === 'them' && !l.caught?.includes(n) ? { ...l, caught: [...(l.caught ?? []), n] } : l)) });

// ==== as the screen says it ====

const listed = (xs: readonly string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/** What was ordered, for a dish that isn't it: a picture can't say so. */
export const slipNote = (dish: Dish): string => `You ordered ${countOf(dish.asked, 1)}.`;

/** What VoiceOver says is on the table. */
export function tableSaid(tab: Tab): string {
  const there = [...(menuOut(tab) ? ['the menu'] : []), ...tab.dishes.map((d) => countOf(d.id, 1))];
  return there.length ? `On the table: ${listed(there)}.` : '';
}

/** Something about the evening's orders, for How it went. */
export interface TableNote {
  /** What it's about, drawn beside it. */
  foods: FoodId[];
  title: string;
  said?: string;
  /** What they could have said and didn't, in English. */
  couldSay?: string;
}

const wrongly = (asked: FoodId): string => `This isn't what I ordered. I ordered ${countOf(asked, 1)}.`;

/** What the feedback is asked to put in the language besides: that it wasn't what they ordered, when they never said so. */
export const unsaid = ({ slip }: Tab): string[] => (slip && !slip.fixed ? [wrongly(slip.asked)] : []);

/** How ordering went: what it was, what the waiter brought wrong, what the learner remembered of the stranger, and the check. */
export function wentAtTable(chat: Pick<Chat, 'lines'>, tab: Tab, m: Meeting): TableNote[] {
  if (!tab.items.length) return [];
  const { slip } = tab, total = totalOf(tab, m);
  const caught = chat.lines.flatMap((l) => (l.speaker === 'them' && l.turn.met?.bill ? [l.caught ?? []] : []))[0], first = caught?.[0];
  const loved = tab.treats.find((id) => FOODS[id].is === m.loves), forgotten = tab.forgot[0];
  const note = (foods: FoodId[], title: string, said?: string, couldSay?: string): TableNote => ({ foods, title, ...(said ? { said } : {}), ...(couldSay ? { couldSay } : {}) });
  return [
    note(tab.items.map((i) => i.id), `You ordered ${listed(tab.items.map((i) => countOf(i.id, i.count)))}.`,
      !tab.billed ? undefined : first === undefined ? `It came to ${amount(total, MONEY[m.language])}.` : first === total ? `It came to ${amount(total, MONEY[m.language])}, and you heard it right.` : `It came to ${amount(total, MONEY[m.language])}. You picked ${first.toLocaleString('en-US')} first.`),
    ...(slip ? [slip.fixed ? note([slip.brought], `The waiter brought ${countOf(slip.brought, 1)} by mistake.`, 'You had it changed.') : note([slip.brought], `The waiter brought ${countOf(slip.brought, 1)} by mistake.`, undefined, wrongly(slip.asked))] : []),
    ...(loved ? [note([loved], `You ordered ${countOf(loved, 1)} for ${m.name}.`, `You remembered that ${m.name} loves ${LIKES[m.loves].english}.`)] : []),
    ...(forgotten ? [note([forgotten], `You tried to order ${countOf(forgotten, 1)} for ${m.name}.`, `You'd found out that ${m.name} can't stand ${LIKES[m.hates].english}.`)] : []),
  ];
}

// ==== what the server is sent ====

/** All of the table, for the next line: the waiter, the stranger and the friend see it as the learner does. */
export function menuSent(tab: Tab, m: Meeting) {
  if (!tab.open || !m.menu) return {};
  const wrong = wrongOn(tab);
  return {
    menu: {
      money: MONEY[m.language], room: ROOM - tab.dishes.length, billed: tab.billed, treated: tab.treats.length > 0,
      items: onOffer(m).map(({ id, price }) => ({ id, name: FOODS[id].english, price, drink: isDrink(id), hated: FOODS[id].is === m.hates, loved: FOODS[id].is === m.loves })),
      ordered: tab.items.map(({ id, count }) => ({ thing: id, count })),
      dishes: tab.dishes.map((d) => d.id),
      ...(wrong ? { slip: { asked: wrong.asked, brought: wrong.id } } : {}),
    },
  };
}

// ==== reading one back ====

/** What a line did with the menu, leaving out what this app doesn't have. */
export function readServed(v: unknown): Served {
  const r = v as Partial<Record<keyof Served, unknown>> | null | undefined;
  if (!Array.isArray(r?.order)) return {};
  const order = (r.order as unknown[]).flatMap((x): Ordered[] => {
    const o = x as Partial<Record<keyof Ordered, unknown>> | null;
    if (!o || !isFood(o.thing)) return [];
    return [{ thing: o.thing, count: typeof o.count === 'number' && Number.isInteger(o.count) && o.count > 0 ? o.count : 1, for: (Array.isArray(o.for) ? o.for : []).filter((g): g is Guest => GUESTS.some((x) => x === g)), ...(o.gone === true ? { gone: true as const } : {}) }];
  });
  return { order, ...(isFood(r.refused) ? { refused: r.refused } : {}), ...(r.fixed === true ? { fixed: true as const } : {}), ...(r.bill === true ? { bill: true as const } : {}) };
}
