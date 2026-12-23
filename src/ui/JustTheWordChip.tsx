import React from 'react';
import { haptic } from './haptics';
import { Icon, Tappable, Text } from './kit';
import { MIN_TAP, radius, space, type, useTheme } from './theme';

/**
 * Plays the word alone on a listening card that plays a sentence (reader/heardSentence.ts), for when the
 * sentence went by too fast or to hear which word is being rated. The card is rated the same either way.
 */
export function JustTheWordChip({ onPlay }: { onPlay: () => void }) {
  const c = useTheme();
  return (
    <Tappable
      onPress={() => { haptic.tap(); onPlay(); }}
      accessibilityRole="button"
      accessibilityLabel="Just the word"
      accessibilityHint="Plays the word without the sentence"
      scaleTo={0.94}
      style={{ alignSelf: 'center', minHeight: MIN_TAP, flexDirection: 'row', alignItems: 'center', gap: space.s, paddingHorizontal: space.l, borderRadius: radius.pill, borderWidth: 1, borderColor: c.controlEdge }}
    >
      <Icon name="speaker.wave.2.fill" size={16} color={c.text} weight="semibold" />
      <Text style={{ ...type.callout, fontWeight: '600', color: c.text }}>Just the word</Text>
    </Tappable>
  );
}
