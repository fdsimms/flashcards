import type { GlossLanguage } from './api';
import { TEXT_LANGUAGE_ORDER } from './languages';

/**
 * The language chips under Listen's Videos and Podcasts pages: which languages the page lists
 * together. Subscriptions are kept in every language at once; a chip only narrows what is shown, and
 * All shows them all. Pure, so it's tested.
 */

/** One language, or every language together. */
export type ListenChip = GlossLanguage | 'all';

/** The chips' languages, in the language menu's order: the languages something is followed in, and the flag's own. */
export function chipLanguages(flag: GlossLanguage, followedIn: Iterable<GlossLanguage>): GlossLanguage[] {
  const have = new Set<GlossLanguage>([flag, ...followedIn]);
  return TEXT_LANGUAGE_ORDER.filter((l) => have.has(l));
}

/**
 * The chip shown: the one picked (`null` before one is) while it is still there, else the flag's
 * language. All needs a second language to mean anything, so with one it falls back too.
 */
export function shownChip(picked: ListenChip | null, languages: readonly GlossLanguage[], flag: GlossLanguage): ListenChip {
  if (picked === 'all' && languages.length > 1) return 'all';
  if (picked && picked !== 'all' && languages.includes(picked)) return picked;
  return flag;
}

/** What the chip lists: everything on All, else the items in its language. */
export const inChip = <T extends { language: string }>(list: readonly T[], chip: ListenChip): T[] => (chip === 'all' ? [...list] : list.filter((x) => x.language === chip));

/** The languages a chip covers. */
export const chipCovers = (chip: ListenChip, languages: readonly GlossLanguage[]): GlossLanguage[] => (chip === 'all' ? [...languages] : [chip]);
