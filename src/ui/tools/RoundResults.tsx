import React from 'react';
import { ScrollView, View } from 'react-native';
import { AnswerReading } from '../AnswerReading';
import { Help, Icon, Meter, Text } from '../kit';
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
 * One typed answer at a round's end: the word, under it which form was asked, then the right answer and what was typed
 * where that was wrong. `asked` is what the screen reader calls the question. The rows of a section go with no gap.
 */
export function AnswerRow({ word, which, asked, answer, reading, note, right, given, first }: { word: string; which?: string; asked: string; answer: string; reading?: string; /** Why a miss was counted right. */ note?: string; right: boolean; /** What was typed, empty where the learner didn't know it. */ given: string; first: boolean }) {
  const c = useTheme();
  const wrong = given.trim() ? `You answered “${given}”` : "You didn't know it";
  return (
    <View
      accessible
      accessibilityLabel={`${asked}: ${answer}. ${right ? 'Right' : given.trim() ? `Wrong, you answered “${given}”` : "Wrong, you didn't know it"}`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 52, paddingVertical: space.s, borderTopWidth: first ? 0 : hairline, borderTopColor: c.border }}
    >
      <View style={{ width: 130 }}>
        <Text style={{ ...type.subhead, color: c.textSecondary }}>{word}</Text>
        {which ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{which}</Text> : null}
      </View>
      <View style={{ flex: 1, gap: space.xs }}>
        <Text style={{ ...type.headline, color: c.text }}>{answer}</Text>
        <AnswerReading reading={reading} />
        {note ? <Text style={{ ...type.footnote, color: c.warning }}>{note}</Text> : null}
        {!right ? <Text style={{ ...type.footnote, color: c.danger }}>{wrong}</Text> : null}
      </View>
      <Icon name={right ? 'checkmark' : 'xmark'} size={18} color={right ? c.countDue : c.danger} weight="bold" />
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
