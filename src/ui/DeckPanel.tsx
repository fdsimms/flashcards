import { useRouter } from 'expo-router';
import React from 'react';
import type { DeckRow } from '../core/deckTree';
import { DeckTotalsTable } from './DeckCounts';
import { BuriedLine, DeckDescription, DeckFigures, DeckTitle } from './DeckOverview';
import { GrammarBookRow } from './grammarBook/GrammarBookRow';
import { Button, Group, NavRow } from './kit';
import { SidePanel } from './SidePanel';
import { useDeckOverview } from './useDeckOverview';
import { useOpenOnce } from './useOpenOnce';
import { markDeckTap } from './useAnswerTiming';

/**
 * The deck picked on the Decks tab, beside the list on a wide screen (SidePanel.tsx): what's due
 * and new today, Study (the review a tap on the row starts on a phone), its cards and notes by
 * state as Deck counts shows them, Unbury and the deck's description as the phone's Overview shows them
 * (DeckOverview.tsx), and Browse cards, the language's grammar book and Deck options. Everything is the deck
 * list's own row, so the panel and the list never disagree. The rest of a deck's menu stays on
 * the row's long press and its menu button.
 */
export function DeckPanel({ row, onOptions }: { /** The deck picked; none, and the panel says what it's for. */ row: DeckRow | undefined; onOptions: (deck: string) => void }) {
  if (!row) return <SidePanel label="Deck" empty="Tap a deck to see it here." />;
  return <PickedDeck key={row.deck} row={row} onOptions={onOptions} />;
}

/** The panel for a deck picked: what the phone's overview shows (DeckOverview.tsx), beside the list. */
function PickedDeck({ row, onOptions }: { row: DeckRow; onOptions: (deck: string) => void }) {
  const router = useRouter();
  const study = useOpenOnce(() => { markDeckTap(); router.push({ pathname: '/review', params: { deck: row.deck } }); });
  const overview = useDeckOverview(row.deck, row.name);
  return (
    <SidePanel
      label="Deck"
      empty=""
      footer={<Button label="Study" accessibilityLabel={`Study "${row.name}"`} onPress={study} />}
    >
      <DeckTitle name={row.name} />
      <DeckFigures row={row} />
      <BuriedLine overview={overview} />
      <Group>
        <NavRow first label="Browse cards" onPress={() => router.push({ pathname: '/browse', params: { deck: row.deck } })} />
        <GrammarBookRow deck={row.deck} />
        <NavRow label="Deck options" onPress={() => onOptions(row.deck)} />
      </Group>
      <DeckDescription overview={overview} />
      {row.totals ? <DeckTotalsTable totals={row.totals} compact /> : null}
    </SidePanel>
  );
}
