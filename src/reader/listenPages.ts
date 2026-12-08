/**
 * The Listen tab's pages, under its segmented control (docs/read-and-listen/architecture.md, "Read
 * and Listen tabs"): Videos and Podcasts while their switches are on (Settings, Reading and
 * listening), and Lessons where the language has audio lessons. The tab opens on the page picked
 * last (`Prefs.listenPage`), so someone who mostly watches isn't sent to Lessons each time. Pure, so
 * it's tested.
 */

/** In the control's order. */
export const LISTEN_PAGES = ['videos', 'podcasts', 'lessons'] as const;
export type ListenPage = (typeof LISTEN_PAGES)[number];

export const LISTEN_PAGE_LABELS: Record<ListenPage, string> = { videos: 'Videos', podcasts: 'Podcasts', lessons: 'Lessons' };

/** The pages Listen has, in order. */
export function listenPages(on: { videos: boolean; podcasts: boolean }, lessons: boolean): ListenPage[] {
  return LISTEN_PAGES.filter((p) => (p === 'lessons' ? lessons : on[p]));
}

/** The page shown: the one picked last while it's still there, else Lessons, else the first there is (null with none). */
export function shownListenPage(pages: readonly ListenPage[], last: ListenPage): ListenPage | null {
  if (pages.includes(last)) return last;
  if (pages.includes('lessons')) return 'lessons';
  return pages[0] ?? null;
}
