import { outcomeOf, type PlanItem } from './plan';
import { slotOf } from './planSwap';

/**
 * The card on top of the pile on Today (src/ui/TodayTopCard.tsx): the plan's next item, or one picked from
 * the row under it. With the plan off, finished or empty, it's what is waiting across every deck.
 */
export type TodayCard =
  | { kind: 'item'; item: PlanItem }
  /** `plan` says why there's no item: everything in the plan is done, or it has nothing in it today. */
  | { kind: 'counts'; plan?: 'done' | 'empty' };

/** An item picked from the row, and whether it was done or skipped then: once it's newly either, the pick has been acted on and the next item comes up. */
export interface PickedItem { key: string; done: boolean; skipped: boolean }

/** One plan never has two items of a kind in a language, nor two in a slot (planSwap.ts): by the slot, one swapped for another keeps its place on the card and in the row. */
export const itemKey = (item: PlanItem): string => `${slotOf(item.kind) ?? item.kind}|${item.language ?? ''}`;

export const pickOf = (item: PlanItem): PickedItem => ({ key: itemKey(item), done: !!item.done, skipped: !!item.skipped });

/** The first item left to do, past any skipped. A weekly test still waiting for the day's reviews can't be started, so it's passed over. */
export const nextToDo = (items: readonly PlanItem[], testLocked: boolean): PlanItem | undefined =>
  items.find((i) => !i.done && !i.skipped && !(i.kind === 'test' && testLocked));

export function todayCard(plan: { on: boolean; items: readonly PlanItem[]; testLocked: boolean }, picked?: PickedItem): TodayCard {
  if (!plan.on) return { kind: 'counts' };
  const chosen = picked && plan.items.find((i) => itemKey(i) === picked.key && !!i.done === picked.done && (!i.skipped || picked.skipped));
  const item = chosen ?? nextToDo(plan.items, plan.testLocked);
  if (item) return { kind: 'item', item };
  if (!plan.items.length) return { kind: 'counts', plan: 'empty' };
  // With some of it skipped, doing the rest is doing the plan; skipping all of it isn't.
  return outcomeOf(plan.items) === 'all' ? { kind: 'counts', plan: 'done' } : { kind: 'counts' };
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
