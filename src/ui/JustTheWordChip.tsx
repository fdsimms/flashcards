import React from 'react';
import { haptic } from './haptics';
import { Icon, Tappable, Text } from './kit';
import { QUIET_ICON, QUIET_PLAY_LABEL, useQuietPlay } from './quietPlay';
import { MIN_TAP, radius, space, type, useTheme } from './theme';

/**
 * Plays the word alone on a listening card that plays a sentence (reader/heardSentence.ts), for when the
 * sentence went by too fast or to hear which word is being rated. The card is rated the same either way.
 */
export function JustTheWordChip({ onPlay }: { onPlay: () => void }) {
  const c = useTheme();
  const quiet = useQuietPlay();
  return (
    <Tappable
      onPress={quiet ?? (() => { haptic.tap(); onPlay(); })}
      accessibilityRole="button"
      accessibilityLabel={quiet ? QUIET_PLAY_LABEL : 'Just the word'}
      accessibilityHint={quiet ? undefined : 'Plays the word without the sentence'}
      scaleTo={0.94}
      style={{ alignSelf: 'center', minHeight: MIN_TAP, flexDirection: 'row', alignItems: 'center', gap: space.s, paddingHorizontal: space.l, borderRadius: radius.pill, borderWidth: 1, borderColor: c.controlEdge }}
    >
      <Icon name={quiet ? QUIET_ICON : 'speaker.wave.2.fill'} size={16} color={c.text} weight="semibold" />
      <Text style={{ ...type.callout, fontWeight: '600', color: c.text }}>Just the word</Text>
    </Tappable>
  );
}
