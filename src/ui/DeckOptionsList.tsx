import React from 'react';
import type { DeckNode } from '../core/deckTree';
import { Ghost } from './Ghost';
import { GhostRows } from './Skeleton';
import { EmptyState, Group, Help, NavRow, Screen, Section } from './kit';
import { SheetScroll } from './SheetScroll';
import { space } from './theme';

/**
 * Every deck, in the deck list's order with subdecks under their parents, each opening its Deck
 * options: the way to a deck's settings (Skill cards, cards in progress, fonts) from Settings,
 * besides Options on the deck's own menu.
 */
export function DeckOptionsList({ decks, loaded, onOpen }: {
  decks: readonly DeckNode[];
  /** Whether the decks have been read once: an empty list before then isn't "no decks". */
  loaded: boolean;
  onOpen: (deck: string) => void;
}) {
  return (
    <Screen title="Deck options">
      <SheetScroll gap={space.m}>
        {!decks.length && !loaded ? (
          <Ghost>
            <GhostRows count={9} names={[8, 14, 10, 7, 16, 12, 9]} row={(i) => ({ indent: i % 4 ? 1 : 0 })} />
          </Ghost>
        ) : (
          <Section footer={decks.length ? <Help>Each opens the same options as Options on the deck's own menu.</Help> : undefined}>
            {decks.length ? (
              <Group>
                {decks.map((d, i) => <NavRow key={d.deck} first={i === 0} indent={d.depth} label={d.name} onPress={() => onOpen(d.deck)} />)}
              </Group>
            ) : <EmptyState icon="rectangle.stack" title="No decks yet" body="Import a deck or sync with Anki, and its options will be here." />}
          </Section>
        )}
      </SheetScroll>
    </Screen>
  );
}
