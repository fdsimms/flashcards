import React, { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { TOTALS_LABELS, type DeckTotals } from '../core/deckTotals';
import { waitingForParts } from '../core/compoundHold';
import { waitingForWord } from '../core/reverseHold';
import { waitingForSeries } from '../core/seriesHold';
import type { Repo } from '../db/repo';
import type { DeckRow } from '../core/deckTree';
import { Divider, Help, PageTitle, Screen, Text } from './kit';
import { SheetBody, TableSheet } from './TableSheet';
import { readable, space, type, useTheme } from './theme';

/**
 * A deck's cards and notes by state, one row each, on paper: Deck counts' table, and a deck's page and the
 * Decks tab's panel on a wide screen (DeckOverview.tsx, DeckPanel.tsx), where `compact` leaves out each
 * state's explanation and narrows the columns to fit.
 */
export function DeckTotalsTable({ totals: t, compact = false, waiting, waitingParts, waitingSeries }: {
  totals: DeckTotals;
  compact?: boolean;
  /** New cards waiting for their word (`waitingForWord`), shown under New when there are any. */
  waiting?: { notes: number; cards: number };
  /** New cards of compound words waiting for their parts (`waitingForParts`), shown under New when there are any. */
  waitingParts?: { notes: number; cards: number };
  /** New cards of months, numbers and the like waiting for the word before them (`waitingForSeries`), shown under New when there are any. */
  waitingSeries?: { notes: number; cards: number };
}) {
  const c = useTheme();
  const column = compact ? 60 : 68;
  const heading = { ...type.footnote, fontWeight: '600', color: c.textSecondary } as const;
  const row = (key: string, label: string, hint: string | undefined, n: { notes: number; cards: number }) => (
    <View key={key} accessible accessibilityLabel={`${label}: ${n.notes} notes, ${n.cards} cards`} style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: compact ? 34 : 44, paddingVertical: space.xs }}>
      <Divider inset={0} end={0} />
      <View style={{ flex: 1 }}>
        <Text style={{ ...type.callout, color: c.textBody }}>{label}</Text>
        {hint && !compact ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{hint}</Text> : null}
      </View>
      {[n.notes, n.cards].map((v, i) => <Text key={i} style={{ ...type.callout, fontWeight: '600', color: c.text, width: column, textAlign: 'right', fontVariant: ['tabular-nums'] }}>{v.toLocaleString()}</Text>)}
    </View>
  );
  // Under New, when there are any.
  const held = (key: string, label: string, hint: string, n: { notes: number; cards: number } | undefined) => (n?.cards ? row(key, label, hint, n) : null);
  return (
    <View>
      <View style={{ flexDirection: 'row', gap: space.s, paddingBottom: space.s }}>
        <Text style={{ ...heading, flex: 1 }}>With its subdecks</Text>
        <Text style={{ ...heading, width: column, textAlign: 'right' }}>Notes</Text>
        <Text style={{ ...heading, width: column, textAlign: 'right' }}>Cards</Text>
      </View>
      {TOTALS_LABELS.map(({ key, label, hint }) => (
        <React.Fragment key={key}>
          {row(key, label, hint, t[key])}
          {key === 'new' ? (
            <>
              {held('waiting', 'Waiting for the main card', "Included in New. Reverse and listening cards start once you know the word's main card well.", waiting)}
              {held('waitingParts', 'Waiting for their parts', 'Included in New. Compound words start once you know each of their parts.', waitingParts)}
              {held('waitingSeries', 'Waiting for the word before', 'Included in New. Months, numbers and the like start once the word before has been studied.', waitingSeries)}
            </>
          ) : null}
        </React.Fragment>
      ))}
    </View>
  );
}

/**
 * A deck's cards and notes by state (Deck counts, on the deck's menu): new and not suspended first,
 * then learning, young, mature, suspended and buried, for the deck and its subdecks. Read from the
 * deck list's own row (`deckRows`), so it agrees with the line under the deck's name.
 */
export function DeckCounts({ row, repo }: { row?: DeckRow; repo: Pick<Repo, 'listCards' | 'listNotes' | 'listDeckSettings'> }) {
  const t = row?.totals;
  // New reverse and listening cards held until their word is recognized: the deck's own count leaves them out.
  const [waiting, setWaiting] = useState<{ deck: string; notes: number; cards: number }>();
  // New compound word cards held until their parts are known (`heldCompoundCards`), likewise.
  const [waitingParts, setWaitingParts] = useState<{ deck: string; notes: number; cards: number }>();
  // New month, number and ordinal cards held until the word before them is started (`heldSeriesCards`), likewise.
  const [waitingSeries, setWaitingSeries] = useState<{ deck: string; notes: number; cards: number }>();
  const deck = row?.deck;
  useEffect(() => {
    if (!deck) return;
    let live = true;
    Promise.all([repo.listCards(), repo.listNotes(), repo.listDeckSettings()]).then(([cards, notes, settings]) => {
      if (!live) return;
      setWaiting({ deck, ...waitingForWord(deck, cards, notes, settings) });
      setWaitingParts({ deck, ...waitingForParts(deck, cards, notes, settings) });
      setWaitingSeries({ deck, ...waitingForSeries(deck, cards, notes) });
    }, () => undefined);
    return () => { live = false; };
  }, [repo, deck]);
  return (
    <Screen>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={readable}>
        <View style={{ paddingHorizontal: space.l, paddingBottom: space.l }}><PageTitle>{row?.name ?? 'Deck counts'}</PageTitle></View>
        <TableSheet>
          <SheetBody>
            {!t ? <Help>This deck isn't in the deck list. Go back and open it again.</Help> : (
              <>
                <DeckTotalsTable totals={t} waiting={waiting?.deck === deck ? waiting : undefined} waitingParts={waitingParts?.deck === deck ? waitingParts : undefined} waitingSeries={waitingSeries?.deck === deck ? waitingSeries : undefined} />
                {waiting && waiting.deck === deck && waiting.cards ? <Help>{"A word's reverse and listening cards wait until its main card is scheduled far enough out (Deck options). Then they come up as new cards."}</Help> : null}
                {waitingParts && waitingParts.deck === deck && waitingParts.cards ? <Help>A compound word's new cards wait until each of its parts is a card you know, then come in as new cards.</Help> : null}
                {waitingSeries && waitingSeries.deck === deck && waitingSeries.cards ? <Help>Months, days of the week, numbers and ordinals come in order. Each new card waits until the word before it has been started.</Help> : null}
                <Help>A note shows under each state its cards are in, so the totals can add up to more than the deck's notes.</Help>
              </>
            )}
          </SheetBody>
        </TableSheet>
      </ScrollView>
    </Screen>
  );
}
