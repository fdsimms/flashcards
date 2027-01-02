import React from 'react';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { waysToSay } from '../../reader/picture/barLines';
import { trayTitle } from '../../reader/picture/meeting';
import type { Fact, Meeting } from '../../reader/picture/strangers';
import { CloseButton, Text } from '../kit';
import { hairline, radius, smooth, space, type, useTheme } from '../theme';
import { useParticle } from '../useParticle';
import { Question, type Asking } from './PointedRow';

/** How much of the window the lines take at most, the rest a scroll away, so the bar stays in view: less of a short one (`REST`, what's around them). With the keyboard up there's room for about one. */
const TALLEST = 0.24, REST = 200, ONE_LINE = 76;
export const tallest = (height: number, keyboard: number) => (keyboard ? ONE_LINE : Math.max(ONE_LINE, Math.min(height * TALLEST, height / 2 - REST)));

/**
 * Over the microphone once an empty bubble is tapped: two ways to ask for what goes in it. Of someone they've met before,
 * it's the start of a guess, with what it is left out, since that's the learner's to remember, and how to ask for it again.
 */
export function BarTray({ meeting, fact, onClose, ...asking }: Asking & { meeting: Meeting; fact: Fact; onClose: () => void }) {
  const c = useTheme();
  const { height } = useWindowDimensions();
  const lines = waysToSay(meeting, fact, useParticle());
  const rule = { borderTopWidth: hairline, borderTopColor: c.cards?.edge ?? c.border } as const;
  return (
    <View style={{ backgroundColor: c.surface, borderWidth: hairline, borderColor: c.cards?.edge ?? c.border, borderRadius: radius.l, ...smooth, paddingVertical: space.xs, paddingLeft: space.m }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
        <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={{ ...type.callout, fontWeight: '600', color: c.text, flex: 1 }}>{trayTitle(fact, meeting)}</Text>
        <CloseButton label="Close" onPress={onClose} />
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: tallest(height, asking.keyboard) }} contentContainerStyle={{ paddingRight: space.s }}>
        {lines.map(({ line, english }) => (
          <View key={line} style={{ ...rule, flexDirection: 'row', paddingVertical: space.xs }}>
            <Question small question={line} english={english === line ? undefined : english} unsaid={line.includes('…')} {...asking} />
          </View>
        ))}
      </ScrollView>
    </View>
  );
}
