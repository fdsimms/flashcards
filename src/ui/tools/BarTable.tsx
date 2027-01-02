import React, { useMemo } from 'react';
import { Pressable, View } from 'react-native';
import { BAR_HEIGHT, BAR_WIDTH, barSvg, barTable, spotBox, spotRing, type Bar, type Spot } from '../../reader/picture/bar';
import { FOODS, type FoodId } from '../../reader/picture/foods';
import { upper } from '../../reader/picture/meeting';
import { glassOf, type Glass, type Guest } from '../../reader/picture/orders';
import { Falling, Layer } from './PictureView';
import { space } from '../theme';

/** What a tap on the table does, and what's been tapped there. */
export interface TableTaps {
  /** The menu's tray is open. */
  open: boolean;
  /** The dish or the glass picked. */
  picked?: FoodId | Glass;
  onMenu: () => void;
  onPick: (id: FoodId | Glass) => void;
}

/** The glasses last, since a tap between the friend's and the dish beside it is more likely for the smaller one. */
const SPOTS: readonly Spot[] = ['left', 'right', 'stranger', 'friend', 'learner'];
/** What a tap there picks: a dish by what it is, and a glass by whose it is. */
const pointOf = (spot: Spot, id: FoodId): FoodId | Glass => (spot === 'left' || spot === 'right' ? id : glassOf(spot));

/** What's on the table at the bar, under the bubbles: what was there already, and what the waiter has just put down falling into place. */
export function TableThings({ bar, friend, fresh, picked }: { bar: Bar; friend: boolean; fresh: readonly Spot[]; picked?: FoodId | Glass }) {
  const still = useMemo(() => barSvg(barTable(bar, friend, (spot) => !fresh.includes(spot))), [bar, friend, fresh]);
  const falling = useMemo(() => (fresh.length ? barSvg(barTable(bar, friend, (spot) => fresh.includes(spot))) : null), [bar, friend, fresh]);
  const ring = SPOTS.find((spot) => { const id = bar.table[spot]; return picked && id && id !== 'menu' && pointOf(spot, id) === picked; });
  return (
    <>
      {ring ? <Layer xml={barSvg(spotRing(ring, friend))} /> : null}
      <Layer xml={still} />
      {falling ? <Falling key={fresh.map((spot) => `${spot} ${bar.table[spot]}`).join()} xml={falling} /> : null}
    </>
  );
}

const part = (n: number, of: number) => `${(n / of) * 100}%` as const;

/** Over the picture, where the menu, the dishes and the glasses take a tap. `whose`: what a glass is called after. */
export function TableSpots({ bar: { table }, friend, whose, taps: { open, picked, onMenu, onPick } }: { bar: Bar; friend: boolean; whose: (guest: Guest) => string; taps: TableTaps }) {
  return SPOTS.map((spot) => {
    const id = table[spot], box = spotBox(spot, friend);
    if (!id || !box) return null;
    const { x, y, width, height } = box, menu = id === 'menu';
    const name = menu ? 'Menu' : spot === 'left' || spot === 'right' ? FOODS[id].english : upper(`${whose(spot)} ${FOODS[id].english}`);
    return (
      <View key={spot} pointerEvents="box-none" style={{ position: 'absolute', left: part(x - width / 2, BAR_WIDTH), top: part(y - height / 2, BAR_HEIGHT), width: part(width, BAR_WIDTH), height: part(height, BAR_HEIGHT) }}>
        <Pressable
          onPress={() => (menu ? onMenu() : onPick(pointOf(spot, id)))}
          accessibilityRole="button"
          accessibilityLabel={name}
          accessibilityHint={menu ? 'Shows what there is to order' : 'Shows what you can say about this'}
          accessibilityState={{ expanded: menu ? open : picked === pointOf(spot, id) }}
          // A glass is narrow: on a small phone, about 30 points across.
          hitSlop={{ left: space.s, right: space.s }}
          style={{ flex: 1 }}
        />
      </View>
    );
  });
}
