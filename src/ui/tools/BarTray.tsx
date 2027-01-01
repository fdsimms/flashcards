import React from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { waysToSay } from '../../reader/picture/barLines';
import { askLabel, eveningOf, friendOf, introduceLabel, trayTitle } from '../../reader/picture/meeting';
import type { Fact, Meeting } from '../../reader/picture/strangers';
import type { Chat } from '../../reader/situations';
import { CloseButton, Text } from '../kit';
import { hairline, radius, smooth, space, type, useTheme } from '../theme';
import { useParticle } from '../useParticle';
import { Question, type Asking } from './PointedRow';
import { FootButton } from './PracticeCard';

/** How much of the window the lines take at most, the rest a scroll away, so the bar stays in view: less of a short one (`REST`, what's around them). With the keyboard up there's room for about one. */
const TALLEST = 0.24, REST = 200, ONE_LINE = 76;
export const tallest = (height: number, keyboard: number) => (keyboard ? ONE_LINE : Math.max(ONE_LINE, Math.min(height * TALLEST, height / 2 - REST)));

/**
 * Over the microphone once an empty bubble is tapped: two ways to ask for what goes in it. With the friend there, it's how to
 * start saying it, with what it is left out, since that's the learner's to remember, and how to ask for it again. Of someone
 * they've met before, it's the start of a guess, and the same.
 */
export function BarTray({ chat, meeting, fact, onClose, ...asking }: Asking & { chat: Chat; meeting: Meeting; fact: Fact; onClose: () => void }) {
  const c = useTheme();
  const { height } = useWindowDimensions();
  const now = eveningOf(chat, meeting), { lines, ask } = waysToSay(meeting, fact, now, useParticle());
  const rule = { borderTopWidth: hairline, borderTopColor: c.cards?.edge ?? c.border } as const;
  return (
    <View style={{ backgroundColor: c.surface, borderWidth: hairline, borderColor: c.cards?.edge ?? c.border, borderRadius: radius.l, ...smooth, paddingVertical: space.xs, paddingLeft: space.m }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
        <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={{ ...type.callout, fontWeight: '600', color: c.text, flex: 1 }}>{trayTitle(fact, now, meeting)}</Text>
        <CloseButton label="Close" onPress={onClose} />
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: tallest(height, asking.keyboard) }} contentContainerStyle={{ paddingRight: space.s }}>
        {lines.map(({ line, english }) => (
          <View key={line} style={{ ...rule, flexDirection: 'row', paddingVertical: space.xs }}>
            <Question small question={line} english={english === line ? undefined : english} unsaid={line.includes('…')} {...asking} />
          </View>
        ))}
        {ask ? (
          <View style={{ ...rule, paddingVertical: space.xs }}>
            <Text style={{ ...type.footnote, color: c.textSecondary }}>{askLabel(fact, now, meeting)}</Text>
            <View style={{ flexDirection: 'row' }}><Question small question={ask.line} english={ask.english === ask.line ? undefined : ask.english} {...asking} /></View>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

/** In place of the microphone once the friend has walked in: they come over when the learner says so. */
export function WalkedIn({ chat, meeting, onIntroduce }: { chat: Chat; meeting: Meeting; onIntroduce: () => void }) {
  const c = useTheme();
  return (
    <View style={{ gap: space.m }}>
      <Text accessibilityLiveRegion="polite" style={{ ...type.body, color: c.text, textAlign: 'center' }}>{`${friendOf(meeting)} just walked in.`}</Text>
      <FootButton label={introduceLabel(eveningOf(chat, meeting), meeting)} onPress={onIntroduce} />
    </View>
  );
}
