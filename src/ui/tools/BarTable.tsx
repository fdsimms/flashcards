import React, { useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { BAR_HEIGHT, BAR_WIDTH, barSvg, barTable, dishBox, dishRing, type Bar, type Spot } from '../../reader/picture/bar';
import { FOODS, type FoodId } from '../../reader/picture/foods';
import { Falling, Layer } from './PictureView';

/** What a tap on the table does, and what's been tapped there. */
export interface TableTaps {
  /** The menu's tray is open. */
  open: boolean;
  /** The dish picked. */
  dish?: FoodId;
  onMenu: () => void;
  onDish: (id: FoodId) => void;
}

const SIDES = ['left', 'right'] as const;

/** What's on the table at the bar, under the bubbles: what was there already, and what the waiter has just put down falling into place. */
export function TableThings({ bar, friend, fresh, dish }: { bar: Bar; friend: boolean; fresh: readonly Spot[]; dish?: FoodId }) {
  const still = useMemo(() => barSvg(barTable(bar, friend, (spot) => !fresh.includes(spot))), [bar, friend, fresh]);
  const falling = useMemo(() => (fresh.length ? barSvg(barTable(bar, friend, (spot) => fresh.includes(spot))) : null), [bar, friend, fresh]);
  const ring = SIDES.find((side) => dish && bar.table[side] === dish);
  return (
    <>
      {ring ? <Layer xml={barSvg(dishRing(ring, friend))} /> : null}
      <Layer xml={still} />
      {falling ? <Falling key={fresh.map((spot) => `${spot} ${bar.table[spot]}`).join()} xml={falling} /> : null}
    </>
  );
}

const part = (n: number, of: number) => `${(n / of) * 100}%` as const;

/** Over the picture, where the menu and the dishes take a tap. */
export function TableSpots({ bar: { table }, friend, taps: { open, dish, onMenu, onDish } }: { bar: Bar; friend: boolean; taps: TableTaps }) {
  return SIDES.map((side) => {
    const id = table[side];
    if (!id) return null;
    const { x, y, width, height } = dishBox(side, friend), menu = id === 'menu';
    return (
      <View key={side} pointerEvents="box-none" style={{ position: 'absolute', left: part(x - width / 2, BAR_WIDTH), top: part(y - height / 2, BAR_HEIGHT), width: part(width, BAR_WIDTH), height: part(height, BAR_HEIGHT) }}>
        <Pressable
          onPress={() => (menu ? onMenu() : onDish(id))}
          accessibilityRole="button"
          accessibilityLabel={menu ? 'Menu' : FOODS[id].english}
          accessibilityHint={menu ? 'Shows what there is to order' : 'Shows what you can say about this'}
          accessibilityState={{ expanded: menu ? open : dish === id }}
          style={{ flex: 1 }}
        />
      </View>
    );
  });
}
