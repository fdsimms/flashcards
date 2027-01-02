import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, ScrollView, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import { fitBar, linesOverKeyboard } from '../../reader/picture/fit';
import { allTold, barNote, barSaid, eveningOf, freshIn, lineTelling, moodsIn, slipNow, type Evening } from '../../reader/picture/meeting';
import { isFood } from '../../reader/picture/foods';
import { isGlass, owes } from '../../reader/picture/orders';
import { FACTS, type Meeting } from '../../reader/picture/strangers';
import type { Chat } from '../../reader/situations';
import { Text, TextButton } from '../kit';
import { hairline, radius, smooth, space, type, useTheme } from '../theme';
import { HeardSoFar } from './AboutYou';
import { BarView } from './BarView';
import type { Pointing } from './usePointing';

/** How much larger words can get in a column beside the picture too narrow for them: past this, a word breaks in two. */
const NARROW = 200, NARROW_TEXT = 1.15;

/**
 * Over the lines at the bar, where it stays while they scroll: who is there, with what's been found out in the bubbles, and
 * under it what the stranger has understood of the learner, so a word heard as another one shows. Once the friend is there
 * the bubbles are what they've been told. A tap on a full one opens the line that filled it, and a tap on an empty one, the menu, a dish or a glass opens what could be said (BarPointed.tsx); not
 * while `busy`. What was ordered is said there for a moment when the waiter brings something else.
 */
export function BarTalk({ chat, meeting, keyboard, pointing, busy }: { chat: Chat; meeting: Meeting; keyboard: number; pointing: Pointing; busy: boolean }) {
  const c = useTheme();
  const { width, height } = useWindowDimensions();
  const { beside, wide } = fitBar({ width, height, keyboard });
  const { now, moods, fresh, slip: brought, told } = useMemo(() => {
    const lines = { lines: chat.lines, done: chat.done };
    return { now: eveningOf(lines, meeting), moods: moodsIn(lines), fresh: freshIn(lines, meeting), slip: slipNow(lines, meeting), told: FACTS.filter((f) => lineTelling(lines, meeting, f)) };
  }, [chat.lines, chat.done, meeting]);
  const largest = beside && width - wide < NARROW ? NARROW_TEXT : undefined;
  const edge = { borderColor: c.cards?.edge ?? c.border } as const;
  const { thing, tray } = pointing;
  // Where the menu doesn't fit over the keyboard, opening it puts the keyboard away.
  const openMenu = () => { if (keyboard && !linesOverKeyboard(height, keyboard)) Keyboard.dismiss(); pointing.openTray('menu'); };
  const taps = busy || !now.tab.open ? undefined : { open: tray === 'menu', picked: !tray && (isFood(thing) || isGlass(thing)) ? thing : undefined, onMenu: openMenu, onPick: pointing.pickServed };
  // While the dish is picked, what should have come is over what could be said about it.
  const slip = isFood(taps?.picked) ? undefined : brought;
  // Nothing left to tell, and something to pay for.
  const toPay = !busy && allTold(now) && owes(now.tab);
  return (
    <View style={[{ ...edge, borderBottomWidth: hairline }, beside ? { flexDirection: 'row', alignItems: 'center' } : null]}>
      <BarView meeting={meeting} now={now} moods={moods} fresh={fresh.facts} put={fresh.spots} told={told} taps={taps} picked={pointing.fact} onPick={busy ? undefined : pointing.pickFact} label={barSaid(now, meeting)} style={{ width: wide, maxWidth: '100%', alignSelf: 'center' }} />
      <View style={beside ? { flex: 1 } : { ...edge, borderTopWidth: hairline }}>
        {now.here || slip ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', alignContent: 'center', columnGap: space.s, paddingVertical: space.s, paddingHorizontal: beside ? space.m : space.l, minHeight: now.here ? undefined : 60 }}>
            <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={largest} style={{ ...type.subhead, color: slip ? c.text : c.textSecondary, flexShrink: 1 }}>{slip ?? barNote(now, meeting, chat.done)}</Text>
            {toPay && !slip ? <TextButton small label={largest ? 'How?' : 'How do I ask?'} accessibilityLabel="How do I ask for the check?" chevron={tray === 'check' ? 'up' : 'down'} accessibilityState={{ expanded: tray === 'check' }} onPress={() => pointing.openTray('check')} /> : null}
          </View>
        ) : <HeardSoFar now={now} meeting={meeting} fresh={fresh.about} beside={beside} largest={largest} />}
      </View>
    </View>
  );
}
