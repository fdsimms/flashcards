import React from 'react';
import { useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { standing } from '../../reader/picture/stallParts';
import { STALL_IDS, STALLS, type StallId } from '../../reader/picture/stalls';
import { haptic } from '../haptics';
import { Tappable, Text } from '../kit';
import { hairline, radius, smooth, space, type, useTheme } from '../theme';
import { StallView } from './StallView';

/** Each stall as it is before anything is bought. */
const EMPTY = { noodles: standing('noodles', []), clothes: standing('clothes', []), fruit: standing('fruit', []) } satisfies Record<StallId, unknown>;

/** What there is to do at each, besides pointing at a thing and saying you'll have it. */
const DOES: Record<StallId, string> = {
  noodles: "Order noodles and something to drink. Check what you're given: if it isn't what you asked for, say so.",
  clothes: 'Ask about colors, sizes and prices. You can ask the seller to lower a price.',
  fruit: 'Say how many you want, or how many kilos or bunches.',
};
export const stallHow = (stall: StallId): string[] => [
  "Tap a thing to point at it, then say you'll have it or ask about it. You don't need to know what it's called.",
  DOES[stall],
  'Not sure what to say? Point at something, then tap “What can I say?”',
];

export function StallExample({ stall, style }: { stall: StallId; style?: StyleProp<ViewStyle> }) {
  return <StallView stall={stall} stood={EMPTY[stall]} mood="talking" style={style} />;
}

/** With text larger than this, two tiles fit across a phone and not three. */
const LARGE_TEXT = 1.3;

/** The stalls in Situations' list, side by side, since more of them can come: each opens its start screen. */
export function StallTiles({ onPick }: { onPick: (stall: StallId) => void }) {
  const c = useTheme();
  const { fontScale } = useWindowDimensions();
  const edge = { borderWidth: hairline, borderColor: c.cards?.edge ?? c.border, ...smooth } as const;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
      {STALL_IDS.map((stall) => (
        <Tappable
          key={stall}
          onPress={() => { haptic.tap(); onPick(stall); }}
          accessibilityRole="button"
          scaleTo={0.97}
          style={{ ...edge, backgroundColor: c.surface, borderRadius: radius.l, padding: space.s, gap: space.s, flexGrow: 1, ...(fontScale > LARGE_TEXT ? { flexBasis: '40%', maxWidth: '49%' } : { flexBasis: '28%', maxWidth: '33%' }) }}
        >
          <StallExample stall={stall} style={{ ...edge, borderRadius: radius.m }} />
          <Text style={{ ...type.subhead, fontWeight: '600', color: c.text, textAlign: 'center' }}>{STALLS[stall].title}</Text>
        </Tappable>
      ))}
    </View>
  );
}
