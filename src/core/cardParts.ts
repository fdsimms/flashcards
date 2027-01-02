// The parts of a native card's answer (the word, then Notes, Examples, Grammar and the rest), so Review can put what was
// typed right under the word and give each part a pill that scrolls to it (src/ui/CardBack.tsx, useCardJump.tsx). Pure, so it's tested.
import { SHOW_MEANING, isOmnilanguage } from './cards';
import type { CardKind, Note, RenderedSide } from './types';

type Block = RenderedSide['blocks'][number];

/** One part of the answer: its blocks, and what its pill says. */
export interface CardPart {
  key: string;
  label: string;
  blocks: Block[];
}

/** How the "From" box names a line from Read & Listen, ahead of the text's title (`withReadingLine`). */
export const READING_SOURCE = 'your reading, ';

/** The key of the first part, the word with everything about it that has no heading of its own. */
export const WORD_PART = 'word';

/** The part a block opens, or undefined for one that goes with what's above it. */
function opens(b: Block): { key: string; label: string } | undefined {
  if (b.role === 'example') {
    if (b.source === undefined) return { key: 'examples', label: 'Example' };
    return b.source.startsWith(READING_SOURCE) ? { key: 'reading', label: 'Reading' } : { key: 'source', label: 'Source' };
  }
  return b.label ? { key: `field:${b.label}`, label: b.label } : undefined;
}

/**
 * An answer side cut into its parts, in the order it shows them. The first holds the word and what has no
 * heading (its romanization, meaning, chips). A note's example sentences share one part.
 */
export function cardParts(blocks: readonly Block[], isWord = true): CardPart[] {
  const parts: CardPart[] = [{ key: WORD_PART, label: isWord ? 'Word' : 'Answer', blocks: [] }];
  for (const b of blocks) {
    const last = parts[parts.length - 1];
    const next = opens(b);
    if (!next || next.key === last.key) {
      if (next?.key === 'examples') last.label = 'Examples';
      last.blocks.push(b);
    } else parts.push({ ...next, blocks: [b] });
  }
  return parts;
}

/** Where a card's scroll view is: how far down, how tall it is, and how tall what it scrolls is. */
export interface ScrollPlace { y: number; view: number; content: number }

/** How close to the end counts as the end, and how much has to be out of view before a card counts as scrolling: less is rounding. */
const SLACK = 4;
/** How far down the card a part's top can be and still be the one being read. */
const READING_LINE = 70;

/** Whether the card is taller than its room. One that isn't gets no pills. */
export const cardScrolls = ({ view, content }: Omit<ScrollPlace, 'y'>): boolean => view > 0 && content - view > SLACK;

/** The part on screen: the last whose top has reached the top of the card, or the last of all at the card's end, which short parts can't scroll past. */
export function litPart(tops: readonly { key: string; top: number }[], place: ScrollPlace): string | undefined {
  if (!tops.length) return undefined;
  const inOrder = [...tops].sort((a, b) => a.top - b.top);
  if (cardScrolls(place) && place.y + place.view >= place.content - SLACK) return inOrder[inOrder.length - 1].key;
  return (inOrder.filter((t) => t.top <= place.y + READING_LINE).pop() ?? inOrder[0]).key;
}

/** A part that was tapped, and where the card is scrolling to for it. */
export interface HeldPart { key: string; target: number; arrived: boolean }

/**
 * A tapped part stays lit where its scroll ends, since the last parts are too short to reach the top and the scroll alone would
 * light another. It's let go once the card has got there and moves off again, however it was moved.
 */
export function heldAfter(held: HeldPart | undefined, y: number): HeldPart | undefined {
  if (!held) return undefined;
  const there = Math.abs(y - held.target) <= SLACK;
  if (held.arrived && !there) return undefined;
  return there && !held.arrived ? { ...held, arrived: true } : held;
}

/** An offset a scroll view can be at: never past either end. */
export const clampScroll = (offset: number, view: number, content: number): number => Math.max(0, Math.min(offset, content - view));

/** The question as it's drawn above the answer once it's been answered: small, since the word is what's being looked at. */
export interface AskedLine {
  icon?: Block['icon'];
  pictures?: Block['pictures'];
  /** The meaning, one entry a sense. */
  lines: string[];
  /** What went with it, each on its own line: the sense, which word was wanted, the hint. */
  under: string[];
}

/**
 * The small question for a card that asks for the word or plays it, whose front isn't needed at full size after the
 * answer. Undefined for one whose front is the word itself (a forward card, a note that isn't an Omnilanguage one),
 * which stays as it was. Leaves out what the answer says again: the forms asked for, and a verb's aspect.
 */
export function askedLine(note: Note, kind: CardKind, front: RenderedSide): AskedLine | undefined {
  if (!isOmnilanguage(note) || (kind !== 'reverse' && kind !== 'audio')) return undefined;
  const asked: AskedLine = { lines: [], under: [] };
  for (const b of front.blocks) {
    if (b.askOnly || b.role === 'asks' || b.role === 'aspect') continue;
    const lines = b.text.split('\n').map((l) => l.trim()).filter(Boolean);
    if (b.role === 'picture') asked.pictures = b.pictures;
    else if (b.emphasis || b.tapLabel === SHOW_MEANING) {
      if (b.icon) asked.icon = b.icon;
      asked.lines.push(...lines);
    } else asked.under.push(...lines);
  }
  return asked;
}
