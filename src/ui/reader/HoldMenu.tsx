import { Link, type Href } from 'expo-router';
import type { SFSymbol } from 'expo-symbols';
import React from 'react';
import type { GestureResponderEvent } from 'react-native';

/** A row of a touch and hold menu: something to do, or a submenu of `choices`. */
export type HoldAction =
  | { label: string; icon?: SFSymbol; destructive?: boolean; onPress: () => void }
  | { label: string; icon?: SFSymbol; choices: HoldAction[] };

type Press = (e: GestureResponderEvent) => void;

/**
 * An item that a tap opens and a touch and hold lifts, with iOS's context menu beside it. `children`
 * draws the item and gives its press `open`, event and all: the link reads it to go to `href`. An item
 * whose tap goes somewhere only known then takes its own press instead of `open`. The item itself must
 * not take a long press of its own.
 */
export function HoldMenu({ href, actions, children }: {
  href: Href;
  actions: HoldAction[];
  children: (open: Press) => React.ReactElement;
}) {
  return (
    <Link href={href} push asChild>
      <Link.Trigger>
        <Held render={children} />
      </Link.Trigger>
      <Link.Menu>{actions.map(row)}</Link.Menu>
    </Link>
  );
}

/**
 * What the link hands its press to. The item isn't the link's child itself because `asChild` merges
 * `style` onto that child as a plain object, which loses a Pressable's `({ pressed }) => ...`.
 */
function Held({ onPress, render }: { onPress?: Press; render: (open: Press) => React.ReactElement }) {
  return render(onPress!);
}

function row(a: HoldAction, i: number): React.ReactElement {
  // Two episodes can share a title, so the place in the list is part of the key.
  const key = `${i}:${a.label}`;
  return 'choices' in a
    ? <Link.Menu key={key} title={a.label} icon={a.icon}>{a.choices.map(row)}</Link.Menu>
    : <Link.MenuAction key={key} title={a.label} icon={a.icon} destructive={a.destructive} onPress={a.onPress} />;
}
