import type { GlossLanguage, Shelf } from './api';
import { TEXT_LANGUAGE_ORDER } from './languages';
import { makingByTab, ownByTab } from './shelf';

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

/**
 * Whether anything the chip lists is still to be read, so an empty page isn't an answer yet: the
 * follows, or one of the shelves (the flag's and `toRead`'s) that isn't in `read`. A shelf that
 * couldn't be read counts as read, since there is nothing more to wait for.
 */
export function chipWaits(chip: ListenChip, flag: GlossLanguage, state: { follows: boolean; toRead: readonly GlossLanguage[]; read: ReadonlySet<GlossLanguage> }): boolean {
  return !state.follows || [flag, ...state.toRead].some((l) => (chip === 'all' || chip === l) && !state.read.has(l));
}

/** The languages a chip covers. */
export const chipCovers = (chip: ListenChip, languages: readonly GlossLanguage[]): GlossLanguage[] => (chip === 'all' ? [...languages] : [chip]);

/**
 * The languages with a video or an episode added, or being made, among these shelves: a page offers a
 * chip for them though nothing is followed there, so what was added doesn't go missing. Only the page
 * whose switch is on counts.
 */
export function watchedLanguages(shelves: readonly { language: GlossLanguage; shelf: Pick<Shelf, 'own' | 'writing'> }[], on: { videos: boolean; podcasts: boolean }): GlossLanguage[] {
  return shelves.filter(({ shelf }) => {
    const own = ownByTab(shelf);
    const making = makingByTab(shelf);
    return (on.videos && own.videos.length + making.videos.length > 0) || (on.podcasts && own.episodes.length + making.episodes.length > 0);
  }).map((x) => x.language);
}

/** The languages whose shelves are read besides the flag's: those followed in, and those with texts waiting that might hold something added. */
export function shelfLanguagesToRead(flag: GlossLanguage, followedIn: Iterable<GlossLanguage>, shelfLanguages: readonly { code: GlossLanguage; ready: number }[]): GlossLanguage[] {
  const want = new Set<GlossLanguage>([...followedIn, ...shelfLanguages.filter((l) => l.ready > 0).map((l) => l.code)]);
  return TEXT_LANGUAGE_ORDER.filter((l) => l !== flag && want.has(l));
}
