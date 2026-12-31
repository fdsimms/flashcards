import React, { useMemo } from 'react';
import { Easing, StyleSheet, useColorScheme, View, type StyleProp, type ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { SHAPE } from '../../reader/picture/fit';
import type { Spot } from '../../reader/picture/layout';
import { factOf, toSay, type Placed } from '../../reader/picture/picture';
import { backdrop, layersOf, ringsOn, svg } from '../../reader/picture/room';
import type { ThingId } from '../../reader/picture/things';
import { Reveal } from '../motion';

const NONE: ReadonlySet<ThingId> = new Set();
/** How far a new thing falls into the drawing, how long it takes, and the bounce it lands with. */
const FALL = 18;
const FALL_MS = 500;
const LAND = Easing.bezier(0.3, 1.5, 0.5, 1);

/**
 * One picture of a conversation about one (src/reader/picture/room.ts), as wide as what it's in: the learner's, or the
 * friend's drawing with the things in `fresh` falling into place, and a ring around each of `rings`. `label` is what
 * VoiceOver says before what's in it; without one the picture is only an example, and is passed over.
 */
export function PictureView({ spots, mine, fresh = NONE, rings = NONE, label, style }: {
  spots: readonly Spot[];
  mine: boolean;
  fresh?: ReadonlySet<ThingId>;
  rings?: ReadonlySet<ThingId>;
  label?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const night = useColorScheme() === 'dark';
  const back = useMemo(() => backdrop(mine, night), [mine, night]);
  const layers = useMemo(() => layersOf(spots, fresh, night), [spots, fresh, night]);
  const ringed = useMemo(() => (rings.size ? svg(ringsOn(spots, rings)) : null), [spots, rings]);
  return (
    <View
      accessible={!!label}
      accessibilityElementsHidden={!label}
      accessibilityRole="image"
      accessibilityLabel={label ? `${label}. ${spoken(spots)}` : undefined}
      style={[{ width: '100%', aspectRatio: SHAPE, overflow: 'hidden' }, style]}
    >
      <Layer xml={back} />
      {layers.map((l, i) => (l.fresh
        ? <Reveal key={`${i} ${[...fresh].join(' ')}`} rise={-FALL} duration={FALL_MS} easing={LAND} style={StyleSheet.absoluteFill}><Layer xml={l.svg} /></Reveal>
        : <Layer key={i} xml={l.svg} />))}
      {ringed ? <Layer xml={ringed} /> : null}
    </View>
  );
}

const spoken = (things: readonly Placed[]) => toSay(things).map(factOf).join(' ') || "There's nothing in it yet.";

function Layer({ xml }: { xml: string }) {
  return <View pointerEvents="none" style={StyleSheet.absoluteFill}><SvgXml xml={xml} width="100%" height="100%" /></View>;
}
