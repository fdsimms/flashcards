import React from 'react';
import { View } from 'react-native';
import { hairline, radius, useTheme } from '../theme';

/** The height a scrubber takes, most of it room for a finger. */
export const SCRUB_HEIGHT = 28;
const LINE = 6;
/** Across the thumb. */
const THUMB = 22;

/** The line of a player's scrubber on the card table: what has played filled in, with a round thumb to drag. The touches are the scrubber's own. */
export function ScrubTrack({ progress, thumb = true }: { /** From 0 to 1. */ progress: number; thumb?: boolean }) {
  const c = useTheme();
  return (
    <View pointerEvents="none" style={{ height: LINE, borderRadius: radius.pill, backgroundColor: c.cards?.back ?? c.fill }}>
      <View style={{ width: `${progress * 100}%`, height: '100%', borderRadius: radius.pill, backgroundColor: c.text }} />
      {thumb ? (
        // Kept on the line at both ends, where a thumb centered on them would hang off it.
        <View style={{ position: 'absolute', left: `${progress * 100}%`, top: (LINE - THUMB) / 2, marginLeft: -THUMB * progress, width: THUMB, height: THUMB, borderRadius: radius.pill, backgroundColor: c.cards?.thumb ?? c.surface, borderWidth: hairline, borderColor: c.cards?.edge ?? c.border }} />
      ) : null}
    </View>
  );
}

/** A scrubber's place while the player doesn't hold what's shown yet: how far in it will start, and no thumb, since there's nothing to move. */
export function ScrubRest({ progress, label }: { progress: number; label: string }) {
  return (
    <View accessible accessibilityLabel={label} style={{ height: SCRUB_HEIGHT, justifyContent: 'center' }}>
      <ScrubTrack progress={progress} thumb={false} />
    </View>
  );
}
