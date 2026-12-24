// Read & Listen's home as books on shelves (docs/read-and-listen/architecture.md, Shelf, Browse): what
// each cover and the pinned story at the top say. Pure, so it's tested.
import type { PastText, Rating, ShelfStory, StoryListItem } from './api';
import { readAgo } from './relisten';
import { storyNext, storyPlace } from './stories';

const RATING_TEXT: Record<Rating, string> = { too_easy: 'Too easy', about_right: 'About right', too_hard: 'Too hard' };

/** Where the pinned story has got to while it has no episode to play. */
export function waitingLine(story: ShelfStory): string {
  const n = story.read + 1;
  if (story.writing) return `Writing episode ${n}`;
  if (story.failed) return `Couldn't write episode ${n}. The server tries again in half an hour.`;
  return `Episode ${n} isn't written yet`;
}

/** The season a story is in: "Season 1", or "Series" from a server older than seasons. */
export function seasonName(story: Pick<ShelfStory, 'season'>): string {
  return story.season ? `Season ${story.season}` : 'Series';
}

/** A story cover's bottom line: what's next, or how much of an ended one was read. */
export function storyCoverMeta(story: StoryListItem): string {
  return storyNext(story)?.text ?? storyPlace(story);
}

/** How far through its season a running story is, 0 to 1, for the cover's bar; null for an ended one or a server older than seasons. */
export function seasonProgress(story: StoryListItem): number | null {
  if (!story.running || !story.season_episode || !story.season_length) return null;
  // `season_episode` is the episode the story is on (waiting or next to be written), so the ones before it are read.
  return Math.min(1, Math.max(0, (story.season_episode - 1) / story.season_length));
}

/** A past text's cover line: "Read yesterday · About right". */
export function pastMeta(text: Pick<PastText, 'read_at' | 'rating'>, now: Date, dayStartsAtHour: number): string {
  const ago = readAgo(text.read_at, now, dayStartsAtHour);
  return [ago ? `Read ${ago}` : null, text.rating ? RATING_TEXT[text.rating] : null].filter(Boolean).join('\n');
}

/** The texts read before, newest first: past texts that aren't story episodes (those are on their story's page). */
export function readBefore(texts: PastText[], limit: number): PastText[] {
  return texts.filter((t) => !t.episode).slice(0, limit);
}

/** The sizes a cover's title comes in, largest first. */
export const COVER_TITLE_SIZES = [18, 16, 14] as const;

/** A bold letter's width against its size, on the wide side of the app's fonts. */
const LETTER = 0.6;

/** A letter of a script written without spaces between words: Thai, Lao, Burmese, Khmer, kana, Chinese characters. */
const UNSPACED = /[\p{Script=Thai}\p{Script=Lao}\p{Script=Myanmar}\p{Script=Khmer}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u;

/**
 * The first of `sizes` (largest first) at which every word of a title fits on one line of `width`, so a narrow
 * cover doesn't cut "Nieoczekiwana" in two. A script written without spaces wraps inside its run of letters anyway.
 */
export function coverTitleSize(title: string, width: number, sizes: readonly number[] = COVER_TITLE_SIZES): number {
  const longest = Math.max(0, ...title.split(/[\s-]+/).filter((word) => !UNSPACED.test(word)).map((word) => [...word].length));
  return sizes.find((size) => longest * size * LETTER <= width) ?? sizes[sizes.length - 1];
}
