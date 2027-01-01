import React from 'react';
import { haptic } from './haptics';
import { Icon, Tappable } from './kit';
import { QUIET_ICON, QUIET_PLAY_LABEL, useQuietPlay } from './quietPlay';
import { radius, useTheme } from './theme';

/** The round speaker button under a drill's answer and beside a lesson's sentence. */
export function RoundPlay({ label, onPress }: { label: string; onPress: () => void }) {
  const c = useTheme();
  const quiet = useQuietPlay();
  return (
    <Tappable onPress={quiet ?? (() => { haptic.select(); onPress(); })} accessibilityRole="button" accessibilityLabel={quiet ? QUIET_PLAY_LABEL : label} scaleTo={0.95} style={{ alignSelf: 'center', width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: quiet ? c.fill : c.accentFill }}>
      <Icon name={quiet ? QUIET_ICON : 'speaker.wave.2.fill'} size={20} color={quiet ? c.textSecondary : c.accentInk} />
    </Tappable>
  );
}
