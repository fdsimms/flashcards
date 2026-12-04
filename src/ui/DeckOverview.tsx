import { Stack, useRouter } from 'expo-router';
import React from 'react';
import { ScrollView, View } from 'react-native';
import type { DeckRow } from '../core/deckTree';
import { useApp } from './AppContext';
import { DeckTotalsCard } from './DeckCounts';
import { HoldStrip } from './HoldUndo';
import { Button, Card, EmptyState, Group, NavRow, Screen, Text, TextButton } from './kit';
import { readable, space, type, useTheme } from './theme';
import { useDeckOverview } from './useDeckOverview';
import { useOpenOnce } from './useOpenOnce';
import { markDeckTap } from './useAnswerTiming';

/** What's due and new today in a deck, as two figures: its row's own counts, so the overview and the list agree. */
export function DeckFigures({ row }: { row: DeckRow }) {
  const c = useTheme();
  const figure = (value: number, label: string, color: string) => (
    <View style={{ flex: 1, gap: 2, alignItems: 'center' }}>
      <Text style={{ ...type.title, color: value ? color : c.textDim, fontVariant: ['tabular-nums'] }}>{value.toLocaleString()}</Text>
      <Text style={{ ...type.subhead, color: c.textSecondary }}>{label}</Text>
    </View>
  );
  return (
    <Card>
      <View accessible accessibilityLabel={`${row.due} due today, ${row.fresh} new today`} style={{ flexDirection: 'row', gap: space.m }}>
        {figure(row.due, 'due today', c.countDue)}
        {figure(row.fresh, 'new today', c.countNew)}
      </View>
    </Card>
  );
}

/** The overview's own part (`useDeckOverview`): Unbury, while cards are buried, and the deck's description. */
export function DeckOverviewParts({ overview }: { overview: ReturnType<typeof useDeckOverview> }) {
  const c = useTheme();
  return (
    <>
      {overview.buried ? (
        <Card style={{ backgroundColor: c.accentFill, flexDirection: 'row', alignItems: 'center', gap: space.m }}>
          <Text style={{ ...type.subhead, color: c.text, flex: 1 }}>
            {`${overview.buried.toLocaleString('en-US')} ${overview.buried === 1 ? 'card is' : 'cards are'} buried until tomorrow.`}
          </Text>
          <TextButton label="Unbury" onPress={() => void overview.unbury()} />
        </Card>
      ) : null}
      {overview.description ? (
        <Card style={{ gap: space.xs }}>
          <Text style={{ ...type.caption, color: c.textSecondary, textTransform: 'uppercase', letterSpacing: 0.5 }}>Description</Text>
          <Text selectable style={{ ...type.body, color: c.text }}>{overview.description}</Text>
        </Card>
      ) : null}
    </>
  );
}

/**
 * A deck's overview on a phone (Overview in a deck's menu), as Anki shows one before studying and as the
 * wide window's deck panel does (DeckPanel.tsx): today's counts, Unbury while cards are buried, the deck's
 * description, its cards by state, Custom study, Browse cards, and Study. A tap on the deck's row still
 * starts studying at once; this is for a look first.
 */
export function DeckOverview({ deck }: { deck: string }) {
  const router = useRouter();
  const study = useOpenOnce(() => { markDeckTap(); router.push({ pathname: '/review', params: { deck } }); });
  const { decks, undo } = useApp();
  const row = decks.find((r) => r.deck === deck);
  const overview = useDeckOverview(deck, row?.name ?? deck);
  if (!row) return <Screen title="Overview"><EmptyState icon="rectangle.stack" title="This deck is gone" body="It was deleted or renamed. Go back to the deck list." /></Screen>;
  const options = () => router.push(row.filtered ? { pathname: '/filtered-deck', params: { deck } } : { pathname: '/deck-options', params: { deck } });
  return (
    <Screen
      title={row.name}
      toolbar={<Stack.Toolbar placement="right"><Stack.Toolbar.Button icon="gearshape" accessibilityLabel={`Options for "${row.name}"`} onPress={options} /></Stack.Toolbar>}
      floating={undo.offer ? <HoldStrip offer={undo.offer} onUndo={undo.onOffer} /> : undefined}
      footer={<Button label="Study" accessibilityLabel={`Study "${row.name}"`} onPress={study} />}
    >
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={[readable, { gap: space.l, padding: space.l }]}>
        <DeckFigures row={row} />
        <DeckOverviewParts overview={overview} />
        {row.totals ? <DeckTotalsCard totals={row.totals} compact /> : null}
        <Group>
          {row.filtered ? null : <NavRow first label="Custom study" onPress={() => router.push({ pathname: '/custom-study', params: { deck } })} />}
          <NavRow first={!!row.filtered} label="Browse cards" onPress={() => router.push({ pathname: '/browse', params: { deck } })} />
          <NavRow label="Deck counts" onPress={() => router.push({ pathname: '/deck-counts', params: { deck } })} />
        </Group>
      </ScrollView>
    </Screen>
  );
}
