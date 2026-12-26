import React from 'react';
import { Icon, Tappable } from './kit';
import { QUIET_ICON, QUIET_PLAY_LABEL } from './quietPlay';
import { controlFill, MIN_TAP, radius, useTheme } from './theme';

/** `PlayDot`'s size, for a card's small play button while Quiet mode is on (quietPlay.tsx). */
export function QuietDot({ onPress }: { onPress: () => void }) {
  const c = useTheme();
  return (
    <Tappable onPress={onPress} accessibilityRole="button" accessibilityLabel={QUIET_PLAY_LABEL} scaleTo={0.92} style={{ width: MIN_TAP, height: MIN_TAP, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: controlFill(c) }}>
      <Icon name={QUIET_ICON} size={16} color={c.textSecondary} weight="semibold" />
    </Tappable>
  );
}
