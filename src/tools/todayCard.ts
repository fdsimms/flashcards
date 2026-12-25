import { outcomeOf, type PlanItem } from './plan';

/**
 * The card on top of the pile on Today (src/ui/TodayTopCard.tsx): the plan's next item, or one picked from
 * the row under it. Once the plan is finished, or has nothing in it, the next deck to study. Otherwise (the
 * plan off, or no deck waiting) it's what is waiting across every deck. That the plan is finished is said
 * over its own items (`planLine`), never on this card: over a deck's counts it read as if they were the plan's.
 */
export type TodayCard =
  | { kind: 'item'; item: PlanItem }
  | { kind: 'deck'; deck: WaitingDeck }
  | { kind: 'counts' };

/** A deck on Today's list, with what its row counts. */
export interface WaitingDeck {
  deck: string;
  name: string;
  due: number;
  fresh: number;
  /** WaniKani's own row, which opens its own review. */
  wanikani?: boolean;
}

/** An item picked from the row, and whether it was done then: once that changes, the pick has been acted on and the next item comes up. */
export interface PickedItem { key: string; done: boolean }

/** One plan never has two items of a kind in a language. */
export const itemKey = (item: PlanItem): string => `${item.kind}|${item.language ?? ''}`;

/** The first item left to do. A weekly test still waiting for the day's reviews can't be started, so it's passed over. */
export const nextToDo = (items: readonly PlanItem[], testLocked: boolean): PlanItem | undefined =>
  items.find((i) => !i.done && !(i.kind === 'test' && testLocked));

/** What a tap on an item in the row picks. On the one already on the card (`shown`) it's nothing, which brings back what's next. */
export const pickOf = (item: PlanItem, shown: string | undefined): PickedItem | undefined =>
  (itemKey(item) === shown ? undefined : { key: itemKey(item), done: !!item.done });

/** `decks` are Today's rows, in the order they're listed. */
export function todayCard(plan: { on: boolean; items: readonly PlanItem[]; testLocked: boolean }, picked: PickedItem | undefined, decks: readonly WaitingDeck[]): TodayCard {
  if (!plan.on) return { kind: 'counts' };
  const chosen = picked && plan.items.find((i) => itemKey(i) === picked.key && !!i.done === picked.done);
  const item = chosen ?? nextToDo(plan.items, plan.testLocked);
  if (item) return { kind: 'item', item };
  const over = !plan.items.length || outcomeOf(plan.items) === 'all';
  const deck = over ? decks.find((d) => d.due + d.fresh > 0) : undefined;
  return deck ? { kind: 'deck', deck } : { kind: 'counts' };
}

/** The line over the row of items: that the plan is finished, with its minutes on a line of their own, that it has nothing in it today, or how many of its minutes are done. */
export function planLine(plan: { items: readonly PlanItem[]; doneMinutes: number; planned: number; languageName: string }): { text: string; detail?: string; done: boolean } {
  const { languageName: language, planned } = plan;
  if (!plan.items.length) return { text: language ? `Nothing to do in ${language} today` : 'Nothing to do today', done: false };
  if (outcomeOf(plan.items) === 'all') return { text: language ? `${language} plan done` : 'Plan done', detail: `${planned} min`, done: true };
  return { text: `${plan.doneMinutes} of ${planned} min`, done: false };
}

const NAMES: Record<PlanItem['kind'], string> = {
  reviews: 'Reviews', cram: 'Cram', new: 'New', read: 'Read', watch: 'Watch', ear: 'Listen', listen: 'Listen', drill: 'Practice', speak: 'Speak', write: 'Write', test: 'Test',
};

/** An item in one word, for the row of them. A podcast episode is planned as something to watch and titled "Listen: ...". */
export const itemName = (item: PlanItem): string => (item.kind === 'watch' && item.title.startsWith('Listen') ? 'Listen' : NAMES[item.kind]);

/** The widest row of items a phone has room for at the usual text size. */
const MOST_IN_A_ROW = 6;

/** The items in rows of about the same length: one row while they fit, fewer in each as the text grows. */
export function itemRows<T>(items: readonly T[], fontScale: number): T[][] {
  const most = Math.max(2, Math.floor(MOST_IN_A_ROW / Math.max(1, fontScale)));
  const rows = Math.ceil(items.length / most);
  const each = Math.ceil(items.length / Math.max(1, rows));
  return Array.from({ length: rows }, (_, i) => items.slice(i * each, (i + 1) * each));
}
