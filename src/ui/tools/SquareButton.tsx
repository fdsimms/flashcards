import type { SFSymbol } from 'expo-symbols';
import React from 'react';
import { Icon, Tappable } from '../kit';
import { FOOTER_BUTTON_HEIGHT } from '../ReviewFooter';
import { Backing, ledge } from '../shapes';
import { buttonShape, useTheme } from '../theme';

/** A square button beside a screen's main one, as tall as it, for the other way to do the same thing (Type instead beside Hold to talk). */
export function SquareButton({ icon, label, onPress }: { icon: SFSymbol; label: string; onPress: () => void }) {
  const c = useTheme();
  return (
    <Tappable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{ width: FOOTER_BUTTON_HEIGHT, height: FOOTER_BUTTON_HEIGHT, ...buttonShape(c), alignItems: 'center', justifyContent: 'center' }}
    >
      <Backing round={buttonShape(c).borderRadius} color={c.cards ? c.surface : c.fill} edges={ledge(c.cards?.edge)} />
      <Icon name={icon} size={20} color={c.text} />
    </Tappable>
  );
}
