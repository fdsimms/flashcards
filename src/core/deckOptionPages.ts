import { goalUnitOf } from './dailyGoal';
import { deckFontMode, type AppFont } from './fonts';
import { inBudget } from './timeBudget';
import type { DeckSettings } from './types';

/**
 * Deck options is one page of rows (DeckOptions.tsx); a setting with more to it than a switch or a
 * short choice opens a page of its own, the same screen with `page` set. Each page's title here.
 */
export const DECK_OPTION_PAGES = {
  goal: 'Daily goal',
  gate: 'Cards in progress',
  tagged: 'Tagged cards first',
  fonts: 'Card fonts',
  forms: 'Forms practice',
  lookalikes: 'Lookalike words',
} as const;

export type DeckOptionPage = keyof typeof DECK_OPTION_PAGES;

/** The page a route's `page` parameter names, or undefined for the row page (and anything it doesn't know). */
export function deckOptionPage(param: string | string[] | undefined): DeckOptionPage | undefined {
  return typeof param === 'string' && Object.hasOwn(DECK_OPTION_PAGES, param) ? (param as DeckOptionPage) : undefined;
}

/** What the Daily goal row says: Off, Shared (the daily time budget), or the goal with its unit. */
export function goalValue(settings: DeckSettings): string {
  if (inBudget(settings)) return 'Shared';
  const goal = settings.dailyGoal;
  if (goal === undefined) return 'Off';
  return goalUnitOf(settings) === 'minutes' ? `${goal} min a day` : `${goal} ${goal === 1 ? 'card' : 'cards'} a day`;
}

/** What the Limit cards in progress row says: Off, or the most cards in progress. */
export const gateValue = (settings: DeckSettings): string => (settings.gateCap === undefined ? 'Off' : String(settings.gateCap));

/** What the Card fonts row says, from the fonts this deck's cards use (`deckCardFonts`). */
export function fontsValue(pool: readonly AppFont[]): string {
  const mode = deckFontMode(pool);
  return mode === 'app' ? 'App font' : mode === 'deck' ? 'Deck font' : 'Randomize';
}

export const onOff = (on: boolean): string => (on ? 'On' : 'Off');
