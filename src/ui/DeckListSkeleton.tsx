import React from 'react';
import { ghostWords } from '../core/ghost';
import type { ShownRow } from './DeckList';
import { DeckRowView } from './DeckRowView';
import { Ghost } from './Ghost';

/** A few languages, two of them opened to their subdecks, drawn in a sheet of the deck list. */
const ROWS: ShownRow[] = [[12, 0], [9, 1], [7, 1], [16, 0], [8, 1], [13, 0], [10, 0], [18, 0]].map(([length, depth], i) => ({
  deck: `loading-${i}`, name: ghostWords(length), depth, due: 24, fresh: 8, total: 32, unstudied: 0, hasSubdecks: false, collapsed: false,
}));

/** The deck list the first time the app opens, while the decks are counted: later it starts from the rows it last showed (useDeckSnapshot). */
export function DeckListSkeleton({ first }: { first: boolean }) {
  return <Ghost>{ROWS.map((row, i) => <DeckRowView key={row.deck} row={row} first={first && i === 0} toggleSlot />)}</Ghost>;
}
