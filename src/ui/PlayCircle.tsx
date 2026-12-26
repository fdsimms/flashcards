import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Icon, Tappable } from './kit';
import { QUIET_ICON, QUIET_PLAY_LABEL, useQuietPlay } from './quietPlay';
import { Backing, ledge } from './shapes';
import { MIN_TAP, radius, useTheme } from './theme';

/** The two sizes: `bar` beside something else (a journal entry's text, a listening question once it's answered), `large` anywhere it's the screen's one big control (the reader, a lesson, Now Playing, a line or a Practice question to listen to). */
const SIZES = { bar: { box: 52, icon: 22 }, large: { box: 68, icon: 30 } } as const;

/**
 * The round Play button, gold, or on the card table and its paper dark and thick like the main button; a pause icon while `playing`: Read & Listen's players and the
 * listening questions in Read & Listen and Practice. One component so the screens that have one
 * draw it at the same size and weight. It gives no haptic of its own: the
 * caller's `onPress` does (`useSoundingButton`'s `tap` already does). While `loading`, a spinner is
 * where the icon was; it can still be pressed, since a player's press then calls the start off.
 */
export function PlayCircle({ playing, loading = false, onPress, accessibilityLabel, size = 'large' }: {
  playing: boolean;
  /** Asked to play, and its audio hasn't arrived. */
  loading?: boolean;
  onPress: () => void;
  accessibilityLabel: string;
  size?: keyof typeof SIZES;
}) {
  const c = useTheme();
  const s = SIZES[size];
  const quiet = useQuietPlay();
  return (
    <Tappable
      onPress={quiet ?? onPress}
      accessibilityRole="button"
      accessibilityLabel={quiet ? QUIET_PLAY_LABEL : accessibilityLabel}
      accessibilityState={{ busy: loading }}
      scaleTo={0.92}
      inGhost="waits"
      style={{
        width: s.box, height: s.box, borderRadius: s.box / 2, alignItems: 'center', justifyContent: 'center',
      }}
    >
      <Backing round={s.box / 2} color={quiet ? c.fill : c.cards ? c.button : c.accent} edges={quiet ? undefined : ledge(c.cards?.buttonEdge)} />
      {quiet ? <Icon name={QUIET_ICON} size={s.icon} color={c.textSecondary} weight="semibold" /> : loading
        ? <ActivityIndicator size={size === 'large' ? 'large' : 'small'} color={c.cards ? c.onButton : c.onAccent} />
        : <Icon name={playing ? 'pause.fill' : 'play.fill'} size={s.icon} color={c.cards ? c.onButton : c.onAccent} weight="semibold" />}
    </Tappable>
  );
}

/**
 * The small round play button beside a word or a line: 44pt, gold-tinted, a pause icon while
 * `playing`, a spinner while `loading`. The same size and symbol wherever one sits (a word in the reader, a
 * corrected text, a journal entry, a Situation's turn, a native recording, a text check's line).
 * Like PlayCircle it gives no haptic of its own. Without `onPress` it is only the mark, for a row
 * that plays when any of it is tapped (the sound guide).
 */
export function PlayDot({ label, onPress, playing = false, loading = false, speaker }: { label?: string; onPress?: () => void; playing?: boolean; /** Asked to play, and its audio hasn't arrived. */ loading?: boolean; /** A speaker rather than a play triangle, for a line read aloud. */ speaker?: boolean }) {
  const c = useTheme();
  const look = { width: MIN_TAP, height: MIN_TAP, borderRadius: radius.pill, backgroundColor: c.accentFill, alignItems: 'center', justifyContent: 'center' } as const;
  const mark = loading
    ? <ActivityIndicator size="small" color={c.accent} />
    : <Icon name={playing ? 'pause.fill' : speaker ? 'speaker.wave.2.fill' : 'play.fill'} size={16} color={c.accent} weight="semibold" />;
  if (!onPress) return <View style={look}>{mark}</View>;
  return (
    <Tappable onPress={onPress} accessibilityRole="button" accessibilityLabel={playing ? 'Pause' : label} accessibilityState={{ busy: loading }} scaleTo={0.92} inGhost="waits" style={look}>
      {mark}
    </Tappable>
  );
}
