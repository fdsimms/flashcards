import React from 'react';
import { ScrollView, View } from 'react-native';
import { Help, Meter, Text } from '../kit';
import { RoundScore } from '../RoundScore';
import { CardSurface } from '../SwipeCard';
import { hairline, space, type, readable, useTheme } from '../theme';

/** What a round asked about (a sound, a band, a grammar point) and how many of its questions were right. */
export interface RoundPart {
  id: string;
  label: string;
  right: number;
  asked: number;
}

/**
 * The end of any round, on the card its questions were on: how many were right, then `children`, a `RoundSection`
 * each. The caller moves it below the header (`useHeaderInset`).
 */
export function RoundCard({ right, asked, what, children }: { right: number; asked: number; /** What the score counts (`RoundScore`). */ what: string; children?: React.ReactNode }) {
  return (
    <CardSurface>
      <ScrollView contentContainerStyle={{ ...readable, flexGrow: 1, justifyContent: 'center', padding: space.xl, gap: space.xl }}>
        <RoundScore right={right} asked={asked} what={what} />
        {children}
      </ScrollView>
    </CardSurface>
  );
}

/** A part of a round's end under a line and its heading. */
export function RoundSection({ title, gap = space.m, children }: { title: string; gap?: number; children: React.ReactNode }) {
  const c = useTheme();
  return (
    <View style={{ gap, borderTopWidth: hairline, borderTopColor: c.border, paddingTop: space.l }}>
      <Text accessibilityRole="header" style={{ ...type.sheetTitle, color: c.text }}>{title}</Text>
      {children}
    </View>
  );
}

/**
 * The end of a round (Hearing sounds, Production ear, a grammar drill), on the card the questions were on: how many
 * were right, then each part's share, the weakest first and in red. `note` says what comes of it.
 */
export function RoundResults({ title, parts, right, asked, weakest, what = 'heard right', note }: { title: string; parts: RoundPart[]; right: number; asked: number; weakest?: string; /** What the score counts (`RoundScore`). */ what?: string; note?: string }) {
  return (
    <RoundCard right={right} asked={asked} what={what}>
      <Parts title={title} parts={parts} weakest={weakest} />
      {note ? <Help>{note}</Help> : null}
    </RoundCard>
  );
}

function Parts({ title, parts, weakest }: { title: string; parts: RoundPart[]; weakest?: string }) {
  const c = useTheme();
  return (
    <RoundSection title={title}>
      {parts.map((p) => (
        <View key={p.id} style={{ gap: space.xs }} accessible accessibilityLabel={`${p.label}: ${p.right} of ${p.asked} right`}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.s }}>
            <Text style={{ ...type.subhead, color: c.text, flex: 1 }}>{p.label}</Text>
            <Text style={{ ...type.subhead, color: c.textSecondary, fontVariant: ['tabular-nums'] }}>{`${p.right} of ${p.asked}`}</Text>
          </View>
          <Meter value={p.right / p.asked} color={p.id === weakest ? c.danger : c.countDue} />
        </View>
      ))}
    </RoundSection>
  );
}
