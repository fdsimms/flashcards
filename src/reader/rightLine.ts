// What's said under a line of a conversation that was right (How it went). Pure, so it's tested; nothing here grades a card.
import type { SituationFeedback } from './api';

const wordsOf = (text: string): string[] => text.toLowerCase().match(/[\p{L}\p{N}'’]+/gu) ?? [];

/**
 * The note on a right line, or "Right." where there's none. One that only says over again what the line means ("Natural
 * reply: not yet, very hungry, and you?") is left out: under a line, it reads as a correction. The server asks for none
 * like it, and conversations from before it did have them.
 */
export function rightNote({ note, meant }: Pick<SituationFeedback['lines'][number], 'note' | 'meant'>): string {
  const means = new Set(wordsOf(meant ?? '')), said = wordsOf(note.replace(/^[^:]{1,40}:/, ''));
  return said.every((w) => means.has(w)) ? 'Right.' : note;
}
