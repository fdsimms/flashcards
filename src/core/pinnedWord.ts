// The card's word, pinned to the top of Review's card once it has scrolled out of view (src/ui/PinnedWord.tsx). Pure, so it's tested.
import { isOmnilanguage } from './cards';
import { headword } from './forms';
import { htmlToText } from './html';
import { isSkillNote } from './skillTag';
import type { Note, NoteType } from './types';

/** How tall the bar is taken to be before it has been drawn, and the room a template page leaves above its answer for it. */
export const PINNED_HEIGHT = 68;

/** What the bar says: the word, and a language note's meaning under it. */
export interface PinnedLines {
  word: string;
  meaning?: string;
}

/** Undefined for a card with no one word to pin: a cloze (its first field is the whole text), a skill card, an empty first field. */
export function pinnedLines(note: Note, noteType?: NoteType): PinnedLines | undefined {
  if (isSkillNote(note) || noteType?.kind === 'cloze') return undefined;
  const word = headword(note).trim();
  if (!word) return undefined;
  const meaning = isOmnilanguage(note) ? htmlToText(note.fields.Meaning ?? '').split('\n').map((l) => l.trim()).find(Boolean) : undefined;
  return { word, ...(meaning ? { meaning } : {}) };
}

/** Whether a word whose bottom is `bottom` down the card's content has left a card scrolled to `y`. */
export const wordGone = (bottom: number | undefined, y: number): boolean => bottom !== undefined && y >= bottom - 8;

/** Where to scroll so `target` (a part's top, with room above) isn't under the bar, which shows once the word is out of view. */
export const belowPinned = (target: number, bottom: number | undefined, barHeight: number): number => (wordGone(bottom, target) ? target - barHeight : target);

/**
 * Where Show answer scrolls so the answer starts in view: `clearance` above its divider (the room the language pill takes),
 * or the whole bar and a gap where that scroll takes the word off and the bar comes in, which is taller than the pill.
 */
export const answerTop = (divider: number, clearance: number, bottom: number | undefined, barHeight: number, gap: number): number =>
  divider - (wordGone(bottom, divider - clearance) ? Math.max(clearance, barHeight + gap) : clearance);

/**
 * Run in a template card's page: posts `{"wordGone": boolean}` whenever the word scrolls out of view or back.
 * The word is the first place the page draws it; a page that doesn't draw it posts nothing, so no bar shows.
 */
export const pageWordScript = (word: string): string => `
(function () {
  var word = ${JSON.stringify(word)}.toLocaleLowerCase(), was = false;
  function drawn() {
    var root = document.getElementById('qa') || document.body;
    var walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), node;
    while ((node = walk.nextNode())) {
      var at = node.data.toLocaleLowerCase().indexOf(word);
      if (at < 0) continue;
      var range = document.createRange();
      range.setStart(node, at);
      range.setEnd(node, Math.min(node.length, at + word.length));
      var box = range.getBoundingClientRect();
      if (box.width && box.height) return box;
    }
    return null;
  }
  function check() {
    var box = drawn(), gone = !!box && box.bottom <= 8;
    if (gone === was) return;
    was = gone;
    window.ReactNativeWebView.postMessage(JSON.stringify({ wordGone: gone }));
  }
  window.addEventListener('scroll', check, { passive: true });
  window.addEventListener('resize', check);
  window.addEventListener('load', check);
  check();
})();
true;
`;

/** The page script's message, or undefined for any other. */
export function pageWordGone(data: string): boolean | undefined {
  if (!data.startsWith('{"wordGone"')) return undefined;
  try {
    const m = JSON.parse(data) as { wordGone?: unknown };
    return typeof m.wordGone === 'boolean' ? m.wordGone : undefined;
  } catch {
    return undefined;
  }
}

/** Takes a template card's page back to its top (the bar was tapped). */
export const PAGE_TOP_SCRIPT = "window.scrollTo({ top: 0, behavior: 'smooth' }); true;";
