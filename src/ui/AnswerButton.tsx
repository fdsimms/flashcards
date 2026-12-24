import React from 'react';
import { Icon, Tappable, Text } from './kit';
import { FOOTER_BUTTON_HEIGHT } from './ReviewFooter';
import { buttonShape, space, type, useTheme } from './theme';

/**
 * Review's answer buttons: Again and Good, a skill drill's Missed it and Got it, and More beside them. On the
 * table they're thick, with a darker bottom edge in their own color. A suggested rating is outlined, and the
 * others can be drawn quieter; the tap is still the learner's.
 */

/** The border is always there, transparent unless suggested, so outlining a button doesn't change its size. */
const OUTLINE = 3;

export function AnswerButton({ kind, label, interval, suggested = false, quieter = false, wide = false, onPress, onLongPress, accessibilityLabel = label, accessibilityHint }: {
  kind: 'again' | 'good';
  label: string;
  /** When the card would next be due, above the label as in Anki, so the eye lands on it. */
  interval?: string;
  suggested?: boolean;
  quieter?: boolean;
  /** Twice as wide as the button beside it. */
  wide?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}) {
  const c = useTheme();
  return (
    <Tappable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      scaleTo={0.95}
      dimTo={0.85}
      restOpacity={quieter ? 0.55 : 1}
      style={{
        flex: wide ? 2 : 1, minHeight: FOOTER_BUTTON_HEIGHT, ...buttonShape(c, kind === 'again' ? c.cards?.againEdge : c.cards?.goodEdge),
        alignItems: 'center', justifyContent: 'center', gap: space.xs, backgroundColor: kind === 'again' ? c.again : c.good,
        borderWidth: OUTLINE, borderColor: suggested ? c.text : 'transparent',
      }}
    >
      {interval ? <Text style={{ ...type.footnote, color: c.onRating, fontVariant: ['tabular-nums'] }}>{interval}</Text> : null}
      <Text style={{ ...type.headline, color: c.onRating }}>{label}</Text>
    </Tappable>
  );
}

/** Opens Hard and Easy, and Again with a reason. */
export function MoreAnswersButton({ suggested, quieter, onPress }: { suggested: boolean; quieter: boolean; onPress: () => void }) {
  const c = useTheme();
  return (
    <Tappable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={suggested ? 'More answers, one is suggested' : 'More answers'}
      scaleTo={0.95}
      dimTo={0.85}
      restOpacity={quieter ? 0.55 : 1}
      style={{
        width: FOOTER_BUTTON_HEIGHT, minHeight: FOOTER_BUTTON_HEIGHT, ...buttonShape(c, c.cards?.edge),
        alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface,
        borderWidth: OUTLINE, borderColor: suggested ? c.text : 'transparent',
      }}
    >
      <Icon name="ellipsis" size={22} color={c.text} weight="bold" />
    </Tappable>
  );
}
