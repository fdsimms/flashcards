import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, useWindowDimensions, View, type ScrollViewInstance } from 'react-native';
import { fitBar } from '../../reader/picture/fit';
import { barNote, barSaid, eveningOf, freshIn, heardLabel, heardTitle, moodsIn, type Evening } from '../../reader/picture/meeting';
import type { Meeting } from '../../reader/picture/strangers';
import type { Chat } from '../../reader/situations';
import { Text } from '../kit';
import { hairline, radius, smooth, space, type, useTheme } from '../theme';
import { BarView } from './BarView';
import { HeardTile } from './HeardTile';
import type { Pointing } from './usePointing';

/** How much larger words can get in a column beside the picture too narrow for them: past this, a word breaks in two. */
const NARROW = 200, NARROW_TEXT = 1.15;

/**
 * Over the lines at the bar, where it stays while they scroll: who is there, with what's been found out in the bubbles, and
 * under it what the stranger has understood of the learner, so a word heard as another one shows. Once the friend is there
 * the bubbles are what they've been told. A tap on an empty one opens ways to say it (BarTray.tsx); not while `busy`.
 */
export function BarTalk({ chat, meeting, keyboard, pointing, busy }: { chat: Chat; meeting: Meeting; keyboard: number; pointing: Pointing; busy: boolean }) {
  const c = useTheme();
  const { width, height } = useWindowDimensions();
  const { beside, wide } = fitBar({ width, height, keyboard });
  const { now, moods, fresh } = useMemo(() => {
    const lines = { lines: chat.lines, done: chat.done };
    return { now: eveningOf(lines, meeting), moods: moodsIn(lines), fresh: freshIn(lines, meeting) };
  }, [chat.lines, chat.done, meeting]);
  const largest = beside && width - wide < NARROW ? NARROW_TEXT : undefined;
  const edge = { borderColor: c.cards?.edge ?? c.border } as const;
  return (
    <View style={[{ ...edge, borderBottomWidth: hairline }, beside ? { flexDirection: 'row', alignItems: 'center' } : null]}>
      <BarView meeting={meeting} now={now} moods={moods} fresh={fresh.facts} picked={pointing.fact} onPick={busy ? undefined : pointing.pickFact} label={barSaid(now, meeting)} style={{ width: wide, maxWidth: '100%', alignSelf: 'center' }} />
      <View style={beside ? { flex: 1 } : { ...edge, borderTopWidth: hairline }}>
        {now.here ? (
          <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={largest} style={{ ...type.subhead, color: c.textSecondary, paddingVertical: space.s, paddingHorizontal: beside ? space.m : space.l }}>{barNote(now, meeting, chat.done)}</Text>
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
      <Text accessibilityLiveRegion="polite" maxFontSizeMultiplier={largest} style={{ ...type.subhead, color: said ? c.text : c.textSecondary, flexGrow: 1, flexShrink: 1 }}>{said ? heardLabel(said) : heardTitle(now, meeting)}</Text>
      {now.heard.length ? (
        <ScrollView ref={tiles} horizontal showsHorizontalScrollIndicator={false} onContentSizeChange={() => tiles.current?.scrollToEnd({ animated: true })} style={{ flexGrow: 0, maxWidth: beside ? '100%' : '58%', borderRadius: radius.s, ...smooth }} contentContainerStyle={{ gap: space.s }}>
          {now.heard.map((h) => <HeardTile key={`${h.about} ${h.what}`} heard={h} fresh={fresh.includes(h.about)} picked={tapped === h.about} onPress={() => setTapped((t) => (t === h.about ? null : h.about))} />)}
        </ScrollView>
      ) : <Text maxFontSizeMultiplier={largest} style={{ ...type.subhead, color: c.textSecondary }}>Nothing yet</Text>}
    </View>
  );
}
