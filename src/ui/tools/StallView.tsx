import React, { useMemo } from 'react';
import { StyleSheet, useColorScheme, View, type StyleProp, type ViewStyle } from 'react-native';
import { SHAPE } from '../../reader/picture/fit';
import type { SellerMood } from '../../reader/picture/people';
import { outlineAround, svg } from '../../reader/picture/room';
import { awning, covered, putDown, stallScene, type Stood } from '../../reader/picture/stallParts';
import type { Point, ServedId, StallId } from '../../reader/picture/stalls';
import { Falling, Layer } from './PictureView';

const NONE: readonly ServedId[] = [];

/**
 * A stall and its seller (src/reader/picture/stallParts.ts), as wide as what it's in, with what's in `fresh` falling onto the
 * counter and an outline around what's `picked`. `label` is what VoiceOver says of it; without one it's only an example, and
 * is passed over.
 */
export function StallView({ stall, stood, mood, fresh = NONE, picked, label, style }: {
  stall: StallId;
  stood: readonly Stood[];
  mood: SellerMood;
  fresh?: readonly ServedId[];
  picked?: Point;
  label?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const night = useColorScheme() === 'dark';
  const { still, falling } = useMemo(() => {
    const isFresh = (s: Stood) => fresh.some((id) => id === s.id), down = stood.filter(isFresh);
    return { still: svg(stallScene(stall, stood.filter((s) => !isFresh(s)), mood, night)), falling: down.length ? svg(putDown(down)) : null };
  }, [stall, stood, mood, night, fresh]);
  const over = useMemo(() => svg(awning(stall)), [stall]);
  const outline = useMemo(() => {
    const at = covered(stood).find((p) => p.id === picked);
    return at ? svg(outlineAround(at.box)) : null;
  }, [stood, picked]);
  return (
    <View
      accessible={!!label}
      accessibilityElementsHidden={!label}
      accessibilityRole="image"
      accessibilityLabel={label}
      style={[{ width: '100%', aspectRatio: SHAPE, overflow: 'hidden' }, style]}
    >
      <Layer xml={still} />
      {falling ? <Falling key={falling} xml={falling} /> : null}
      <Layer xml={over} />
      {outline ? <Layer xml={outline} /> : null}
    </View>
  );
}
