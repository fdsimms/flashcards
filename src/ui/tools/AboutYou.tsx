import React, { useMemo, useRef } from 'react';
import { ScrollView, View, type ScrollViewInstance } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { heardLabel, heardSaid, heardTitle } from '../../reader/picture/aboutYou';
import { badgeAlone, drawingAlone } from '../../reader/picture/bar';
import { upper, type Evening, type Heard } from '../../reader/picture/meeting';
import type { Meeting } from '../../reader/picture/strangers';
import { Icon, Text } from '../kit';
import { Reveal } from '../motion';
import { hairline, radius, smooth, space, type, useTheme } from '../theme';
import { Tile, TILE } from './FactTile';

/** What the stranger has understood of the learner so far, newest last, each with what it's about over it. It says who knows it until there's something to show. */
export function HeardSoFar({ now, meeting, fresh, beside, largest }: { now: Evening; meeting: Meeting; fresh: readonly string[]; beside: boolean; largest?: number }) {
  const c = useTheme();
  const tiles = useRef<ScrollViewInstance>(null);
  const title = heardTitle(now, meeting), any = now.heard.length > 0;
  return (
    <View style={{ flexDirection: beside ? 'column' : 'row', alignItems: beside ? 'flex-start' : 'center', gap: beside ? space.s : space.m, paddingVertical: space.s, paddingHorizontal: beside ? space.m : space.l, minHeight: 60 }}>
      <Text accessibilityLabel={title} maxFontSizeMultiplier={largest} style={{ ...type.subhead, fontWeight: '700', color: c.text, flexShrink: any && !beside ? 0 : 1, flexGrow: 1 }}>{any && !beside ? 'About you' : title}</Text>
      {any ? (
        <ScrollView ref={tiles} horizontal showsHorizontalScrollIndicator={false} onContentSizeChange={() => tiles.current?.scrollToEnd({ animated: true })} style={{ flexGrow: 0, flexShrink: 1, maxWidth: '100%', borderRadius: radius.s, ...smooth }} contentContainerStyle={{ gap: space.s }}>
          {now.heard.map((h) => { const tile = <HeardTile key={h.about} heard={h} />; return fresh.includes(h.about) ? <Reveal key={`${h.about} ${h.what}`} rise={-10}>{tile}</Reveal> : tile; })}
        </ScrollView>
      ) : <Text maxFontSizeMultiplier={largest} style={{ ...type.subhead, color: c.textSecondary }}>Nothing yet</Text>}
    </View>
  );
}

/** One of them, small: its drawing where it has one, and what it is under what it's about. */
function HeardTile({ heard }: { heard: Heard }) {
  const c = useTheme();
  const xml = useMemo(() => (heard.picture ? drawingAlone(heard.picture) : null), [heard.picture]);
  return (
    <View accessible accessibilityLabel={heardLabel(heard)} style={{ flexDirection: 'row', alignItems: 'center', minHeight: TILE, borderRadius: radius.s, ...smooth, borderWidth: hairline, borderColor: c.cards?.edge ?? c.border, backgroundColor: c.surface, overflow: 'hidden' }}>
      {xml ? <SvgXml xml={xml} width={TILE} height={TILE} /> : null}
      <View style={{ paddingHorizontal: space.s }}>
        <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ ...type.caption, color: c.textSecondary }}>{upper(heard.about)}</Text>
        <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ ...type.caption, fontWeight: '700', color: c.text }}>{heard.what}</Text>
      </View>
    </View>
  );
}

const MARKS: Partial<Record<string, 'name' | 'from' | 'work'>> = { name: 'name', from: 'from', work: 'work' };

/** One of them in How it went, as a sentence, with its drawing or a mark for what it's about. */
export function HeardSentence({ heard }: { heard: Heard }) {
  const c = useTheme();
  const xml = useMemo(() => { const mark = MARKS[heard.about]; return heard.picture ? drawingAlone(heard.picture) : mark ? badgeAlone(mark) : null; }, [heard.picture, heard.about]);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
      <Tile xml={xml}><Icon name="text.bubble.fill" size={18} color={c.accent} /></Tile>
      <Text style={{ ...type.body, color: c.text, flex: 1 }}>{heardSaid(heard)}</Text>
    </View>
  );
}
