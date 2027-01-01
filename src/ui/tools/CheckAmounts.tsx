import React from 'react';
import { View } from 'react-native';
import { eveningOf, pickedAmount } from '../../reader/picture/meeting';
import { amountsNear, checkWaiting, priceTag, totalOf } from '../../reader/picture/orders';
import type { Meeting } from '../../reader/picture/strangers';
import type { Chat } from '../../reader/situations';
import { haptic } from '../haptics';
import { HoverPressable } from '../hover';
import { answerLook, Text } from '../kit';
import { MIN_TAP, space, type, useTheme } from '../theme';

/** At the bar, while the waiter's line says what it all comes to and the learner hasn't picked out the amount: where that line is, and how to pick one. */
export function useCheck({ chat, meeting, onChat, onShown }: { chat: Chat; meeting: Meeting | null; onChat: (chat: Chat) => void; /** One was picked, and the line has its text once it's right. */ onShown: () => void }) {
  if (!meeting || chat.lines[chat.lines.length - 1]?.speaker !== 'them') return undefined;
  const total = totalOf(eveningOf(chat, meeting).tab, meeting), waiting = checkWaiting(chat, total);
  return waiting && {
    ...waiting,
    amounts: amountsNear(total).map((n) => ({ n, tag: priceTag(n, meeting) })),
    pick: (n: number) => {
      if (n === total) haptic.success(); else haptic.warning();
      onChat(pickedAmount(chat, meeting, waiting.index, n));
      onShown();
    },
  };
}

/** In place of the microphone then: three amounts that sound alike. A wrong one stays out of reach, and the line can be heard again. */
export function CheckAmounts({ tried, amounts, pick }: NonNullable<ReturnType<typeof useCheck>>) {
  const c = useTheme();
  return (
    <View style={{ gap: space.m }}>
      <Text accessibilityLiveRegion="polite" style={{ ...type.body, color: c.text, textAlign: 'center' }}>{tried.length ? "That's not it. Play the line again." : 'How much did the waiter say?'}</Text>
      <View style={{ flexDirection: 'row', gap: space.s }}>
        {amounts.map(({ n, tag }) => {
          const wrong = tried.includes(n);
          return (
            <HoverPressable key={n} hover="lift" disabled={wrong} onPress={() => pick(n)} accessibilityRole="button" accessibilityLabel={tag} accessibilityState={{ disabled: wrong }} style={{ ...answerLook(c, wrong ? 'wrong' : 'open'), flex: 1, minHeight: MIN_TAP + space.s, alignItems: 'center', justifyContent: 'center', padding: space.s }}>
              <Text numberOfLines={1} adjustsFontSizeToFit style={{ ...type.headline, color: wrong ? c.textSecondary : c.text }}>{tag}</Text>
            </HoverPressable>
          );
        })}
      </View>
    </View>
  );
}
