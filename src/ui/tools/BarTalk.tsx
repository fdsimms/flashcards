import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Keyboard, ScrollView, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import { fitBar, linesOverKeyboard } from '../../reader/picture/fit';
import { allTold, barNote, barSaid, eveningOf, freshIn, heardLabel, heardTitle, lineTelling, moodsIn, slipNow, type Evening } from '../../reader/picture/meeting';
import { isFood } from '../../reader/picture/foods';
import { isGlass, owes } from '../../reader/picture/orders';
import { FACTS, type Meeting } from '../../reader/picture/strangers';
import type { Chat } from '../../reader/situations';
import { Text, TextButton } from '../kit';
import { hairline, radius, smooth, space, type, useTheme } from '../theme';
import { BarView } from './BarView';
import { HeardTile } from './HeardTile';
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
    <View style={[{ ...edge, borderBottomWidth: 2 }, beside ? { flexDirection: 'row', alignItems: 'center' } : null]}>
      <BarView meeting={meeting} now={now} moods={moods} fresh={fresh.facts} put={fresh.spots} told={told} taps={taps} picked={pointing.fact} onPick={busy ? undefined : pointing.pickFact} label={barSaid(now, meeting)} style={{ width: wide, maxWidth: '100%', alignSelf: 'center' }} />
      {/* A filled band under a bold title, so it isn't read as a line of the conversation (the owner's choice, 2 January 2027, over a strip of the table's color or a small heading on a line of its own). */}
      <View style={[{ backgroundColor: c.fill }, beside ? { flex: 1, alignSelf: 'stretch', justifyContent: 'center' } : { ...edge, borderTopWidth: hairline }]}>
        {now.here || slip ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', alignContent: 'center', columnGap: space.s, paddingVertical: space.s, paddingHorizontal: beside ? space.m : space.l, minHeight: now.here ? undefined : 60 }}>
            <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={largest} style={{ ...type.subhead, fontWeight: '700', color: c.text, flexShrink: 1 }}>{slip ?? barNote(now, meeting, chat.done)}</Text>
            {toPay && !slip ? <TextButton small label={largest ? 'How?' : 'How do I ask?'} accessibilityLabel="How do I ask for the check?" chevron={tray === 'check' ? 'up' : 'down'} accessibilityState={{ expanded: tray === 'check' }} onPress={() => pointing.openTray('check')} /> : null}
          </View>
        ) : <HeardSoFar now={now} meeting={meeting} fresh={fresh.about} beside={beside} largest={largest} />}
      </View>
    </View>
  );
}

/** What the stranger has understood of the learner, newest last. A tap on one says it in words, since a picture can be taken for something else. */
function HeardSoFar({ now, meeting, fresh, beside, largest }: { now: Evening; meeting: Meeting; fresh: readonly string[]; beside: boolean; largest?: number }) {
  const c = useTheme();
  const [tapped, setTapped] = useState<string | null>(null);
  const tiles = useRef<ScrollViewInstance>(null);
  const said = now.heard.find((h) => h.about === tapped);
  // Something newly understood takes back the words of one tapped before it.
  const newest = fresh.join(' ');
  useEffect(() => { if (newest) setTapped(null); }, [newest]);
  return (
    <View style={{ flexDirection: beside ? 'column' : 'row', alignItems: beside ? 'flex-start' : 'center', gap: space.s, paddingVertical: space.s, paddingHorizontal: beside ? space.m : space.l, minHeight: 60 }}>
      <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={largest} style={{ ...type.subhead, fontWeight: '700', color: c.text, flexGrow: 1, flexShrink: 1 }}>{said ? heardLabel(said) : heardTitle(now, meeting)}</Text>
      {now.heard.length ? (
        <ScrollView ref={tiles} horizontal showsHorizontalScrollIndicator={false} onContentSizeChange={() => tiles.current?.scrollToEnd({ animated: true })} style={{ flexGrow: 0, maxWidth: beside ? '100%' : '58%', borderRadius: radius.s, ...smooth }} contentContainerStyle={{ gap: space.s }}>
          {now.heard.map((h) => <HeardTile key={`${h.about} ${h.what}`} heard={h} fresh={fresh.includes(h.about)} picked={tapped === h.about} onPress={() => setTapped((t) => (t === h.about ? null : h.about))} />)}
        </ScrollView>
      ) : <Text maxFontSizeMultiplier={largest} style={{ ...type.subhead, color: c.textSecondary }}>Nothing yet</Text>}
    </View>
  );
}
