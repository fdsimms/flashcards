import type { SFSymbol } from 'expo-symbols';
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
 * Above the answer box once a typed answer is judged wrong: what to do with it before Next. The choices
 * are labeled, since counting a typo as right is a decision made with the answer in front of you and an icon
 * alone doesn't say it. `onSave` is only for a meaning, `onAskLater` only while the item can still go back
 * in the pile. Review's last-answer line (ChangeRating.tsx) is the same row for a rated card.
 */
export function WrongAnswerLine({ typed, onCountRight, onSave, onAskLater }: { typed: string; onCountRight: () => void; onSave?: () => void; onAskLater?: () => void }) {
  const c = useTheme();
  const pill = (label: string, icon: SFSymbol, onPress: () => void, good?: boolean, a11y?: string) => (
    <Tappable
      key={label}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y ?? label}
      scaleTo={0.95}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: MIN_TAP, paddingHorizontal: space.m + 2, borderRadius: radius.pill, ...smooth, backgroundColor: good ? c.goodFill : c.fill }}
    >
      <Icon name={icon} size={15} color={good ? c.goodInk : c.textSecondary} weight="semibold" />
      <Text numberOfLines={1} style={{ ...type.footnote, fontWeight: '600', color: good ? c.goodInk : c.text }}>{label}</Text>
    </Tappable>
  );
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s }}>
      {pill('Count as right', 'checkmark', onCountRight, true, typed ? `Count "${typed}" as right` : 'Count my answer as right')}
      {onSave ? pill(`Save "${typed}"`, 'bookmark', onSave, true, `Save "${typed}" as a correct meaning`) : null}
      {onAskLater ? pill('Ask later', 'clock.arrow.circlepath', onAskLater) : null}
    </View>
  );
}
