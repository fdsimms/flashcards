import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, ScrollView, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import { fitBar, linesOverKeyboard } from '../../reader/picture/fit';
import { barSaid, eveningOf, freshIn, lineTelling, moodIn, slipNow } from '../../reader/picture/meeting';
import { isFood } from '../../reader/picture/foods';
import { isGlass } from '../../reader/picture/orders';
import { FACTS, type Meeting } from '../../reader/picture/strangers';
import type { Chat } from '../../reader/situations';
import { Text } from '../kit';
import { hairline, radius, smooth, space, type, useTheme } from '../theme';
import { HeardSoFar } from './AboutYou';
import { BarView } from './BarView';
import type { Pointing } from './usePointing';

/** How much larger words can get in a column beside the picture too narrow for them: past this, a word breaks in two. */
const NARROW = 200, NARROW_TEXT = 1.15;

/**
 * Over the lines at the bar, where it stays while they scroll: who is there, with what's been found out in the bubbles, and
 * under it what the stranger has understood of the learner, so a word heard as another one shows. A tap on a full one opens the line that filled it, and a tap on an empty one, the menu, a dish or a glass opens what could be said (BarPointed.tsx); not
 * while `busy`. What was ordered is said there for a moment when the waiter brings something else.
 */
export function BarTalk({ chat, meeting, keyboard, pointing, busy }: { chat: Chat; meeting: Meeting; keyboard: number; pointing: Pointing; busy: boolean }) {
  const c = useTheme();
  const { width, height } = useWindowDimensions();
  const { beside, wide } = fitBar({ width, height, keyboard });
  const { now, mood, fresh, slip: brought, told } = useMemo(() => {
    const lines = { lines: chat.lines, done: chat.done };
    return { now: eveningOf(lines, meeting), mood: moodIn(lines), fresh: freshIn(lines, meeting), slip: slipNow(lines, meeting), told: FACTS.filter((f) => lineTelling(lines, meeting, f)) };
  }, [chat.lines, chat.done, meeting]);
  const largest = beside && width - wide < NARROW ? NARROW_TEXT : undefined;
  const edge = { borderColor: c.cards?.edge ?? c.border } as const;
  const { thing, menu } = pointing;
  // Where the menu doesn't fit over the keyboard, opening it puts the keyboard away.
  const openMenu = () => { if (keyboard && !linesOverKeyboard(height, keyboard)) Keyboard.dismiss(); pointing.openMenu(); };
  const taps = busy || !now.tab.open ? undefined : { open: menu, picked: !menu && (isFood(thing) || isGlass(thing)) ? thing : undefined, onMenu: openMenu, onPick: pointing.pickServed };
  // While the dish is picked, what should have come is over what could be said about it.
  const slip = isFood(taps?.picked) ? undefined : brought;
  return (
    <View style={[{ ...edge, borderBottomWidth: hairline }, beside ? { flexDirection: 'row', alignItems: 'center' } : null]}>
      <BarView meeting={meeting} now={now} mood={mood} fresh={fresh.facts} put={fresh.spots} told={told} taps={taps} picked={pointing.fact} onPick={busy ? undefined : pointing.pickFact} label={barSaid(now, meeting)} style={{ width: wide, maxWidth: '100%', alignSelf: 'center' }} />
      <View style={beside ? { flex: 1 } : { ...edge, borderTopWidth: hairline }}>
        {slip ? (
          <View style={{ justifyContent: 'center', paddingVertical: space.s, paddingHorizontal: beside ? space.m : space.l, minHeight: 60 }}>
            <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={largest} style={{ ...type.subhead, color: c.text }}>{slip}</Text>
          </View>
        ) : <HeardSoFar now={now} meeting={meeting} fresh={fresh.about} beside={beside} largest={largest} />}
      </View>
    </View>
  );
}
