/**
 * A false friend of English: a word that looks like an English word but means something else (German Gift,
 * poison). The MCP tags it `false-friend::` and the English word it looks like, underscores for spaces
 * (false-friend::gift; note_guide, omnilanguage.py), or `false-friend` alone. The answer side shows a badge.
 * Display only. Pure, so it's tested.
 */

const TAG = 'false-friend';

/** The English word a note's tags say it looks like (empty when they don't name one), or undefined when it isn't tagged a false friend. */
export function falseFriendOf(tags: readonly string[]): string | undefined {
  for (const tag of tags) {
    const [prefix, ...rest] = tag.split('::');
    if (prefix.toLowerCase() === TAG) return rest.join('::').replace(/_/g, ' ').trim();
  }
  return undefined;
}

/** The badge's words: 'False friend: not "gift"', or 'False friend' when the tag names no word. */
export const falseFriendText = (looksLike: string): string => (looksLike ? `False friend: not "${looksLike}"` : 'False friend');
