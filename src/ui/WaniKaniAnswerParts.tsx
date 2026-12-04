import { Tappable, Text } from './kit';
import { radius, smooth, space, type, useTheme } from './theme';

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
