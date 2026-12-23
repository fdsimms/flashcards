import type { GoalUnit, SubdeckLimitHold } from './dailyGoal';
import { TIER_DECK_PART } from './deckTree';

/** The most decks named before the rest are counted ("and 5 more"). */
const NAMED = 3;

const newCards = (n: number) => `${n.toLocaleString('en-US')} new ${n === 1 ? 'card' : 'cards'} a day`;
const listed = (names: string[]) => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
const lastPart = (deck: string) => deck.split('::').pop()!;

/** The decks as the message names them: by their last part, or by the path under `deck` where two share it. */
function namesOf(hold: SubdeckLimitHold, deck: string): string[] {
  const last = hold.decks.map((d) => lastPart(d.deck));
  return last.map((name, i) => (last.indexOf(name) === last.lastIndexOf(name) ? name : hold.decks[i].deck.slice(deck.length + 2).split('::').join(' / ')));
}

/** What the message, its button and Undo call the limits: "tier limits" where every deck is a tier. */
export function subdeckLimitsName(hold: SubdeckLimitHold): string {
  if (hold.decks.length === 1) return `${lastPart(hold.decks[0].deck)} limit`;
  return hold.decks.every((d) => TIER_DECK_PART.test(lastPart(d.deck))) ? 'tier limits' : 'subdeck limits';
}

/**
 * The message for a goal held back by the new card limits of the decks under its deck (`GoalResult.subdeckLimits`), and
 * its button (LimitNotice.tsx). `budget`: the deck is in the daily time budget, which has the time and not a goal.
 */
export function subdeckLimitWords(hold: SubdeckLimitHold, deck: string, a: { unit: GoalUnit; budget: boolean }): { message: string; button: string } {
  const what = subdeckLimitsName(hold);
  const names = namesOf(hold, deck);
  const shown = names.length > NAMED + 1 ? [...names.slice(0, NAMED), `${names.length - NAMED} more`] : names;
  const limits = hold.decks.map((d) => d.limit);
  const [least, most] = [Math.min(...limits), Math.max(...limits)];
  const allow = names.length === 1 ? 'allows' : 'each allow';
  const room = a.budget ? 'the budget has time for more' : a.unit === 'minutes' ? 'this goal has time for more' : 'this goal has room for more';
  return {
    message: `This deck's ${what} ${names.length === 1 ? 'is' : 'are'} holding new cards back. ${listed(shown)} ${allow} ${least === most ? newCards(most) : `${least.toLocaleString('en-US')} to ${newCards(most)}`}, and ${room}.`,
    button: `Raise the ${what} to ${hold.raiseTo.toLocaleString('en-US')}`,
  };
}
