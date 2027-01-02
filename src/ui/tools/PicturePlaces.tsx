import React, { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { HEIGHT, placesOver, placesToTap, WIDTH, type Place, type Spot } from '../../reader/picture/layout';
import { nameAt, seenAt, type Sale } from '../../reader/picture/selling';
import { covered, type Stood } from '../../reader/picture/stallParts';
import type { Point, StallId } from '../../reader/picture/stalls';
import { asWorn, wordFor, type ThingId } from '../../reader/picture/things';
import type { Pointing } from './usePointing';

type Tapping = { hint: string; pointing: Pointing };

/** What there is to tap over a picture: a place on each thing and each piece of clothing, a small one over the big one it's on, with the wall and the floor behind them all. `hint`: what picking one is for. */
export function Places({ spots, ...tapping }: { spots: readonly Spot[] } & Tapping) {
  const places = useMemo(() => placesToTap(spots), [spots]);
  return <Taps places={places} named={(id) => wordFor(asWorn(id)?.garment ?? (id as ThingId)).english} {...tapping} />;
}

/** The same over a stall: everything on it, and what's been handed over. */
export function StallPlaces({ stall, stood, sale, ...tapping }: { stall: StallId; stood: readonly Stood[]; sale: Sale } & Tapping) {
  const places = useMemo(() => placesOver(covered(stood)), [stood]);
  return <Taps places={places} named={(id) => nameAt(seenAt(sale, stall, id))} {...tapping} />;
}

function Taps<Id extends Point>({ places, named, hint, pointing }: { places: readonly Place<Id>[]; named: (id: Id) => string } & Tapping) {
  const part = (n: number, of: number) => `${(n / of) * 100}%` as const;
  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {places.map(({ id, box }) => (
        <Pressable
          key={id}
          onPress={() => pointing.pick(id)}
          accessibilityRole="button"
          accessibilityLabel={`The ${named(id)}`}
          accessibilityHint={hint}
          accessibilityState={{ selected: pointing.thing === id }}
          style={{ position: 'absolute', left: part(box.x, WIDTH), top: part(box.y, HEIGHT), width: part(box.width, WIDTH), height: part(box.height, HEIGHT) }}
        />
      ))}
    </View>
  );
}
