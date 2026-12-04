import { useRouter } from 'expo-router';
import React from 'react';
import type { DeckRow } from '../core/deckTree';
import { DeckTotalsCard } from './DeckCounts';
import { DeckFigures, DeckOverviewParts } from './DeckOverview';
import { Button, Group, NavRow, Text } from './kit';
import { SidePanel } from './SidePanel';
import { type, useTheme } from './theme';
import { useDeckOverview } from './useDeckOverview';
import { useOpenOnce } from './useOpenOnce';
import { markDeckTap } from './useAnswerTiming';

/**
 * The deck picked on the Decks tab, beside the list on a wide screen (SidePanel.tsx): what's due
 * and new today, Study (the review a tap on the row starts on a phone), its cards and notes by
 * state as Deck counts shows them, Unbury and the deck's description as the phone's Overview shows them
 * (DeckOverview.tsx), and Browse cards and Deck options. Everything is the deck
 * list's own row, so the panel and the list never disagree. The rest of a deck's menu stays on
 * the row's long press and its menu button.
 */
export function DeckPanel({ row, onOptions }: { /** The deck picked; none, and the panel says what it's for. */ row: DeckRow | undefined; onOptions: (deck: string) => void }) {
  if (!row) return <SidePanel label="Deck" empty="Tap a deck to see it here." />;
  return <PickedDeck key={row.deck} row={row} onOptions={onOptions} />;
}

/** The panel for a deck picked: what the phone's overview shows (DeckOverview.tsx), beside the list. */
function PickedDeck({ row, onOptions }: { row: DeckRow; onOptions: (deck: string) => void }) {
  const c = useTheme();
  const router = useRouter();
  const study = useOpenOnce(() => { markDeckTap(); router.push({ pathname: '/review', params: { deck: row.deck } }); });
  const overview = useDeckOverview(row.deck, row.name);
  return (
    <SidePanel
      label="Deck"
      empty=""
      footer={<Button label="Study" accessibilityLabel={`Study "${row.name}"`} onPress={study} />}
    >
      <Text selectable style={{ ...type.cardBack, color: c.text }}>{row.name}</Text>
      <DeckFigures row={row} />
      <DeckOverviewParts overview={overview} />
      {row.totals ? <DeckTotalsCard totals={row.totals} compact /> : null}
      <Group>
        <NavRow first label="Browse cards" onPress={() => router.push({ pathname: '/browse', params: { deck: row.deck } })} />
        <NavRow label="Deck options" onPress={() => onOptions(row.deck)} />
      </Group>
    </SidePanel>
  );
}
