import React, { useMemo } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { fitInTalk } from '../../reader/picture/fit';
import { handedOver, moodIn, saleNow, stageNote, stallSaid, type Selling } from '../../reader/picture/selling';
import { standing } from '../../reader/picture/stallParts';
import type { Chat } from '../../reader/situations';
import { Text } from '../kit';
import { hairline, radius, smooth, space, type, useTheme } from '../theme';
import { StallPlaces } from './PicturePlaces';
import { StallView } from './StallView';
import type { Pointing } from './usePointing';

/**
 * Over the lines at a stall, where it stays while they scroll: the stall, with what the seller's newest line handed over
 * falling onto the counter, and under it one line in English that says what the picture can't, e.g. that no chili was asked
 * for. A tap on a thing points at it, and the next line is said about it (StallPointed.tsx); not while `busy`.
 */
export function StallTalk({ chat, shop, keyboard, pointing, busy }: { chat: Chat; shop: Selling; keyboard: number; pointing: Pointing; busy: boolean }) {
  const c = useTheme();
  const { width, height, fontScale } = useWindowDimensions();
  const { beside, widest } = fitInTalk({ width, height, textScale: fontScale, keyboard });
  const { sale, stood, fresh, mood } = useMemo(() => {
    const lines = { lines: chat.lines }, now = saleNow(lines, shop);
    return { sale: now, stood: standing(shop.stall, now.counter), fresh: handedOver(lines, shop), mood: moodIn(lines) };
  }, [chat.lines, shop]);
  const wrong = !!sale.slip && !sale.slip.fixed;
  const edge = { borderColor: c.cards?.edge ?? c.border } as const;
  return (
    <View style={[{ ...edge, borderBottomWidth: hairline }, beside ? { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: space.m, padding: space.m } : null]}>
      <View style={beside ? { flex: 1, maxWidth: widest } : null}>
        <StallView stall={shop.stall} stood={stood} mood={mood} fresh={fresh} picked={pointing.thing} label={stallSaid(shop.stall, sale)} style={beside ? { ...edge, borderWidth: hairline, borderRadius: radius.m, ...smooth } : { ...edge, borderBottomWidth: hairline }} />
        {busy ? null : <StallPlaces stall={shop.stall} stood={stood} sale={sale} hint="Points at this" pointing={pointing} />}
      </View>
      <View style={beside ? { flex: 1, maxWidth: widest, alignItems: 'flex-start' } : null}>
        <View style={[{ backgroundColor: wrong ? c.accentFill : undefined }, beside ? { padding: space.s, borderRadius: radius.m, ...smooth } : { paddingVertical: space.s, paddingHorizontal: space.l }]}>
          <Text accessibilityLiveRegion="polite" style={wrong ? { ...type.callout, fontWeight: '600', color: c.text } : { ...type.subhead, color: c.textSecondary }}>{stageNote(sale)}</Text>
        </View>
      </View>
    </View>
  );
}
