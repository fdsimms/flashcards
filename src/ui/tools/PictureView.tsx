import React, { useMemo } from 'react';
import { Easing, StyleSheet, useColorScheme, View, type StyleProp, type ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { SHAPE } from '../../reader/picture/fit';
import type { Spot } from '../../reader/picture/layout';
import { foodAlone } from '../../reader/picture/foodParts';
import type { Seen } from '../../reader/picture/games';
import { factsOf, toSay, type Placed } from '../../reader/picture/picture';
import { alone, backdrop, layersOf, outlineOn, paintedOn, ringsOn, svg } from '../../reader/picture/room';
import { stoodAlone } from '../../reader/picture/stallParts';
import type { Point } from '../../reader/picture/stalls';
import type { ThingId } from '../../reader/picture/things';
import { Reveal } from '../motion';
import { hairline, radius, smooth, useTheme } from '../theme';

const NONE: ReadonlySet<ThingId> = new Set();
/** How far a new thing falls into the drawing, how long it takes, and the bounce it lands with. */
const FALL = 18;
const FALL_MS = 500;
const LAND = Easing.bezier(0.3, 1.5, 0.5, 1);

/**
 * One picture of a conversation about one (src/reader/picture/room.ts), as wide as what it's in: the learner's, or the
 * friend's drawing with the things in `fresh` falling into place, a ring around each of `rings` and an outline around the
 * one `picked`. `label` is what
 * VoiceOver says before what's in it; without one the picture is only an example, and is passed over.
 */
export function PictureView({ spots, mine, fresh = NONE, rings = NONE, picked, label, style }: {
  spots: readonly Spot[];
  mine: boolean;
  fresh?: ReadonlySet<ThingId>;
  rings?: ReadonlySet<ThingId>;
  picked?: Point;
  label?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const night = useColorScheme() === 'dark';
  const back = useMemo(() => backdrop(spots, mine, night), [spots, mine, night]);
  const painted = useMemo(() => (mine ? [] : paintedOn(spots, night)), [spots, mine, night]);
  const layers = useMemo(() => layersOf(spots, fresh, night), [spots, fresh, night]);
  const marked = useMemo(() => (rings.size || picked ? svg(ringsOn(spots, rings) + (picked ? outlineOn(spots, picked) : '')) : null), [spots, rings, picked]);
  return (
    <View
      accessible={!!label}
      accessibilityElementsHidden={!label}
      accessibilityRole="image"
      accessibilityLabel={label ? `${label}. ${spoken(spots)}` : undefined}
      style={[{ width: '100%', aspectRatio: SHAPE, overflow: 'hidden' }, style]}
    >
      <Layer xml={back} />
      {painted.map((p) => (fresh.has(p.id)
        // Paint comes up where it is, and doesn't fall.
        ? <Reveal key={`${p.id} ${p.color ?? ''}`} rise={0} duration={FALL_MS} style={StyleSheet.absoluteFill}><Layer xml={p.svg} /></Reveal>
        : <Layer key={`${p.id} ${p.color ?? ''}`} xml={p.svg} />))}
      {layers.map((l, i) => (l.fresh
        ? <Falling key={`${i} ${[...fresh].join(' ')}`} xml={l.svg} />
        : <Layer key={i} xml={l.svg} />))}
      {marked ? <Layer xml={marked} /> : null}
    </View>
  );
}

/** One thing from a picture by itself, as it looks there: beside a line about it, and its word. Whatever it's beside says what it is. `held`: what's in or on it, when that's shown too. */
export function ThingPicture({ thing, size = 44, held }: { thing: Seen; size?: number; held?: readonly Placed[] }) {
  const c = useTheme();
  const night = useColorScheme() === 'dark';
  const xml = useMemo(() => ('food' in thing ? foodAlone(thing.food) : 'ware' in thing ? stoodAlone(thing) : alone(thing, night, held, thing.worn)), [thing, night, held]);
  return (
    <View accessibilityElementsHidden style={{ width: size, height: size, borderRadius: radius.s, ...smooth, borderWidth: hairline, borderColor: c.cards?.edge ?? c.border, overflow: 'hidden' }}>
      <SvgXml xml={xml} width="100%" height="100%" />
    </View>
  );
}

const spoken = (things: readonly Placed[]) => toSay(things).flatMap((p) => factsOf(p)).join(' ') || "There's nothing in it yet.";

/** Something new in a picture, falling into place. `children`: what's laid over it, which falls with it. */
export function Falling({ xml, children }: { xml: string; children?: React.ReactNode }) {
  return <Reveal rise={-FALL} duration={FALL_MS} easing={LAND} style={StyleSheet.absoluteFill}><Layer xml={xml} />{children}</Reveal>;
}

export function Layer({ xml }: { xml: string }) {
  return <View pointerEvents="none" style={StyleSheet.absoluteFill}><SvgXml xml={xml} width="100%" height="100%" /></View>;
}
