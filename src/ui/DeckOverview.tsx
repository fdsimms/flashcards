import { Stack, useRouter } from 'expo-router';
import React from 'react';
import { ScrollView, View } from 'react-native';
import { leadingEmoji } from '../core/deckBadge';
import type { DeckRow } from '../core/deckTree';
import { useApp } from './AppContext';
import { CardStack } from './CardPile';
import { DeckTotalsTable } from './DeckCounts';
import { GrammarBookRow } from './grammarBook/GrammarBookRow';
import { HoldStrip } from './HoldUndo';
import { Button, EmptyState, Group, NavRow, Screen, SectionTitle, Text, TextButton } from './kit';
import { SheetBody, TableSheet } from './TableSheet';
import { readable, space, type, useTheme } from './theme';
import { useDeckOverview } from './useDeckOverview';
import { useOpenOnce } from './useOpenOnce';
import { markDeckTap } from './useAnswerTiming';

/** What's due and new today in a deck, as two figures: its row's own counts, so the overview and the list agree. On paper. */
export function DeckFigures({ row }: { row: DeckRow }) {
  const c = useTheme();
  const figure = (value: number, label: string, color: string) => (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text numberOfLines={1} adjustsFontSizeToFit style={{ ...type.figure, color: value ? color : c.textDim, fontVariant: ['tabular-nums'] }}>{value.toLocaleString()}</Text>
      <Text style={{ ...type.subhead, color: c.textSecondary }}>{label}</Text>
    </View>
  );
  return (
    <View accessible accessibilityLabel={`${row.due} due today, ${row.fresh} new today`} style={{ flexDirection: 'row', gap: space.m }}>
      {figure(row.due, 'due today', c.countDue)}
      {figure(row.fresh, 'new today', c.countNew)}
    </View>
  );
}

/** A deck's name with its emoji beside it. A long one wraps. */
export function DeckTitle({ name }: { name: string }) {
  const c = useTheme();
  const { emoji, rest } = leadingEmoji(name);
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={name} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
      {emoji ? <Text style={{ fontSize: 30, lineHeight: 38 }}>{emoji}</Text> : null}
      <Text selectable style={{ ...type.cardBack, fontWeight: '700', color: c.text, flex: 1 }}>{rest}</Text>
    </View>
  );
}

/** How many of the deck's cards are buried until tomorrow, with Unbury. Nothing when none is. */
export function BuriedLine({ overview }: { overview: ReturnType<typeof useDeckOverview> }) {
  const c = useTheme();
  if (!overview.buried) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
      <Text style={{ ...type.subhead, fontWeight: '600', color: c.text, flex: 1 }}>
        {`${overview.buried.toLocaleString('en-US')} ${overview.buried === 1 ? 'card is' : 'cards are'} buried until tomorrow.`}
      </Text>
      <TextButton label="Unbury" onPress={() => void overview.unbury()} />
    </View>
  );
}

/** The deck's own description, from Anki. Nothing when it has none. */
export function DeckDescription({ overview }: { overview: ReturnType<typeof useDeckOverview> }) {
  const c = useTheme();
  if (!overview.description) return null;
  return (
    <View style={{ gap: space.xs }}>
      <SectionTitle>Description</SectionTitle>
      <Text selectable style={{ ...type.body, color: c.text }}>{overview.description}</Text>
    </View>
  );
}

/**
 * A deck's overview on a phone (Overview in a deck's menu), as Anki shows one before studying and as the
 * wide window's deck panel does (DeckPanel.tsx): today's counts and Study on a pile of cards, Unbury while
 * cards are buried, then on the sheet Custom study, Browse cards and Deck counts, the deck's description, and
 * its cards by state. A tap on the deck's row still starts studying at once; this is for a look first.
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
    // No title: the deck's name is on the card.
    <Screen
      toolbar={<Stack.Toolbar placement="right"><Stack.Toolbar.Button icon="gearshape" accessibilityLabel={`Options for "${row.name}"`} onPress={options} /></Stack.Toolbar>}
      floating={undo.offer ? <HoldStrip offer={undo.offer} onUndo={undo.onOffer} /> : undefined}
    >
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={readable}>
        <View style={{ paddingHorizontal: space.xl, paddingTop: space.s, paddingBottom: space.l, gap: space.m }}>
          <CardStack>
            <View style={{ gap: space.m }}>
              <DeckTitle name={row.name} />
              <DeckFigures row={row} />
              <Button label="Study" accessibilityLabel={`Study "${row.name}"`} onPress={study} style={{ marginTop: space.xs }} />
            </View>
          </CardStack>
          <BuriedLine overview={overview} />
        </View>
        <TableSheet>
          <SheetBody gap={space.l}>
            <Group>
              {row.filtered ? null : <NavRow first label="Custom study" onPress={() => router.push({ pathname: '/custom-study', params: { deck } })} />}
              <NavRow first={!!row.filtered} label="Browse cards" onPress={() => router.push({ pathname: '/browse', params: { deck } })} />
              <GrammarBookRow deck={deck} />
              <NavRow label="Deck counts" onPress={() => router.push({ pathname: '/deck-counts', params: { deck } })} />
            </Group>
            <DeckDescription overview={overview} />
            {row.totals ? <DeckTotalsTable totals={row.totals} compact /> : null}
          </SheetBody>
        </TableSheet>
      </ScrollView>
    </Screen>
  );
}
