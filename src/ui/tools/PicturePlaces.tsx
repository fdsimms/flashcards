import React, { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { HEIGHT, placesToTap, WIDTH, type Spot } from '../../reader/picture/layout';
import { THINGS } from '../../reader/picture/things';
import type { Pointing } from './usePointing';

/** What there is to tap over a picture: a place on each thing, a small one over the big one it's on. `hint`: what picking one is for. */
export function Places({ spots, hint, pointing }: { spots: readonly Spot[]; hint: string; pointing: Pointing }) {
  const places = useMemo(() => placesToTap(spots), [spots]);
  const part = (n: number, of: number) => `${(n / of) * 100}%` as const;
  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {places.map(({ thing, box }) => (
        <Pressable
          key={thing}
          onPress={() => pointing.pick(thing)}
          accessibilityRole="button"
          accessibilityLabel={`The ${THINGS[thing].english}`}
          accessibilityHint={hint}
          accessibilityState={{ selected: pointing.thing === thing }}
          style={{ position: 'absolute', left: part(box.x, WIDTH), top: part(box.y, HEIGHT), width: part(box.width, WIDTH), height: part(box.height, HEIGHT) }}
        />
      ))}
    </View>
  );
}
