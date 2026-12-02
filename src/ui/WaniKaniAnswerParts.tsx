import type { SFSymbol } from 'expo-symbols';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Icon, Tappable } from './kit';
import { MIN_TAP, radius, smooth, space, type, useTheme } from './theme';

/** An answer button, with what it does over its label, as on the other decks. */
export function RateButton({ label, detail, color, onPress }: { label: string; detail: string; color: string; onPress: () => void }) {
  const c = useTheme();
  return (
    <Tappable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${detail}`}
      scaleTo={0.95}
      dimTo={0.85}
      style={{ flex: 1, minHeight: 60, borderRadius: radius.m + 2, ...smooth, paddingVertical: space.s, alignItems: 'center', justifyContent: 'center', gap: space.xs, backgroundColor: color }}
    >
      <Text style={{ ...type.caption, color: c.onRating }}>{detail}</Text>
      <Text style={{ ...type.headline, color: c.onRating }}>{label}</Text>
    </Tappable>
  );
}

/**
 * Inside the answer box once a typed answer is judged wrong, at its right edge: what to do with it before
 * Next. Icon buttons like Review's Undo line (ChangeRating.tsx), so the row adds no height and the card
 * above stays where it is. Each has a spoken label, since counting a typo as right is a decision made with
 * the answer in front of you. `onSave` is only for a meaning, `onAskLater` only while the item can still go
 * back in the pile. The box reserves room for them with `wrongActionsWidth`.
 */
export function WrongAnswerActions({ typed, onCountRight, onSave, onAskLater }: { typed: string; onCountRight: () => void; onSave?: () => void; onAskLater?: () => void }) {
  const c = useTheme();
  return (
    <View style={{ position: 'absolute', right: 2, top: 0, bottom: 0, flexDirection: 'row', alignItems: 'center' }}>
      <ActionIcon icon="checkmark" label={typed ? `Count "${typed}" as right` : 'Count my answer as right'} onPress={onCountRight} ink={c.onRating} />
      {onSave ? <ActionIcon icon="bookmark" label={`Save "${typed}" as a correct meaning`} onPress={onSave} ink={c.onRating} /> : null}
      {onAskLater ? <ActionIcon icon="clock.arrow.circlepath" label="Ask later" onPress={onAskLater} ink={c.onRating} /> : null}
    </View>
  );
}

/** How much room the answer box keeps free on its right for the buttons showing, so the typed answer never runs under one. */
export function wrongActionsWidth(count: number): number {
  return count * MIN_TAP;
}

/** One icon button. While held it takes a faint disc of its own ink, as Undo does. */
function ActionIcon({ icon, label, onPress, ink }: { icon: SFSymbol; label: string; onPress: () => void; ink: string }) {
  const [held, setHeld] = useState(false);
  return (
    <Tappable
      onPress={onPress}
      onPressIn={() => setHeld(true)}
      onPressOut={() => setHeld(false)}
      accessibilityRole="button"
      accessibilityLabel={label}
      scaleTo={0.9}
      style={{ width: MIN_TAP, height: MIN_TAP, alignItems: 'center', justifyContent: 'center', borderRadius: radius.m, ...smooth }}
    >
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: radius.m, ...smooth, backgroundColor: ink, opacity: held ? 0.22 : 0 }} />
      <Icon name={icon} size={20} color={ink} weight="semibold" />
    </Tappable>
  );
}
