import React, { useMemo } from 'react';
import { Keyboard, useWindowDimensions, View } from 'react-native';
import { friendRoles } from '../../reader/justTalk';
import { differencesIn, foundBy, type Differences } from '../../reader/picture/differing';
import { fitInTalk } from '../../reader/picture/fit';
import { layOut } from '../../reader/picture/layout';
import { RING } from '../../reader/picture/room';
import type { ThingId } from '../../reader/picture/things';
import type { Chat } from '../../reader/situations';
import { Text } from '../kit';
import { hairline, radius, smooth, space, type, useTheme } from '../theme';
import { Places } from './PicturePlaces';
import { PictureView } from './PictureView';
import type { Pointing } from './usePointing';

const DOT = 20;

/**
 * Over the lines of Spot the difference, where it stays while they scroll: the learner's picture, with a ring around each
 * thing found, and how many that is. A tap on a thing picks it, to ask what it's called or to say that it's different in the
 * friend's (PointedRow.tsx); not while `busy`. `note`: why the last one said to be different didn't count.
 */
export function DifferenceTalk({ chat, pictures, keyboard, pointing, busy, note }: { chat: Chat; pictures: Differences; keyboard: number; pointing: Pointing; busy: boolean; note: string | null }) {
  const c = useTheme();
  const { width, height, fontScale } = useWindowDimensions();
  const { beside, widest } = fitInTalk({ width, height, textScale: fontScale, keyboard });
  const { name } = friendRoles(chat.language);
  const spots = useMemo(() => layOut(pictures.things), [pictures.things]);
  const { found, of } = useMemo(() => ({ found: new Set(foundBy({ lines: chat.lines }, pictures)), of: differencesIn(pictures).length }), [chat.lines, pictures]);
  const all = found.size === of;
  // The keyboard goes, or what there is to do with the thing would leave no room for the picture on a small phone.
  const picking = { ...pointing, pick: (id: ThingId) => { Keyboard.dismiss(); pointing.pick(id); } };
  const edge = { borderColor: c.cards?.edge ?? c.border } as const;
  return (
    <View style={[{ ...edge, borderBottomWidth: hairline }, beside ? { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: space.m, padding: space.m } : null]}>
      <View style={beside ? { flex: 1, maxWidth: widest } : null}>
        <PictureView spots={spots} mine rings={found} picked={pointing.thing} label="Your picture" style={beside ? { ...edge, borderWidth: hairline, borderRadius: radius.m, ...smooth } : { ...edge, borderBottomWidth: hairline }} />
        {busy ? null : <Places spots={spots} hint={`Picks this, to ask what it's called or say it's different in ${name}'s picture`} pointing={picking} />}
      </View>
      <View style={beside ? { flex: 1, maxWidth: widest, gap: space.s } : { flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.m, paddingHorizontal: space.l }}>
        <View accessibilityElementsHidden style={{ flexDirection: 'row', gap: space.xs }}>
          {Array.from({ length: of }, (_, i) => <View key={i} style={{ width: DOT, height: DOT, borderRadius: DOT / 2, borderWidth: 3, borderColor: i < found.size ? RING : edge.borderColor }} />)}
        </View>
        <View style={{ flexShrink: 1, gap: 2 }}>
          <Text style={{ ...type.headline, color: c.text }}>{`${found.size} of ${of} found`}</Text>
          <Text accessibilityLiveRegion="polite" style={{ ...type.footnote, color: note && !all ? c.text : c.textSecondary }}>{all ? `Next, you'll see ${name}'s picture.` : note ?? `Tap what isn't the same in ${name}'s picture.`}</Text>
        </View>
      </View>
    </View>
  );
}
