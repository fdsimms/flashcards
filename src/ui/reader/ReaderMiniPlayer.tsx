import { NativeTabs } from 'expo-router/native-tabs';
import React, { useState } from 'react';
import { ActivityIndicator, Image, View } from 'react-native';
import { itemDetail, titleOf } from '../../reader/audioQueue';
import { clock } from '../../reader/lessons';
import { haptic } from '../haptics';
import { Icon, Tappable, Text } from '../kit';
import { LessonScrubber } from './LessonScrubber';
import { useOpenPlayer } from './useOpenPlayer';
import { MIN_TAP, radius, smooth, space, type, useTheme } from '../theme';
import { useAudioQueue } from '../useAudioQueue';
import { useReaderPlayerHost } from '../useReaderPlayer';

/**
 * What the tab bar's bottom accessory holds while Up Next has something (useAudioQueue.ts): the
 * title, where it is ("Line 6 of 18", or an audio lesson's or a podcast episode's seek line along
 * the bottom edge, LessonScrubber, with the episode's show under its title, and its artwork before them) and how many come after it, with Play or Pause and the next item. Something paused
 * where it stopped, or waiting for Play, shows here too, so the queue is always one tap away. A tap
 * on the title opens Now Playing. The X stops what is playing and hides this, leaving Up Next as it is; it stays hidden until that item is played again (from its page, say). A lesson stopped at a pause for the learner's answer says "Your
 * turn", and its Play goes on. Drawn on the system's glass, so it has no background of its own; the
 * compact form (`inline`, once the tab bar shrinks as a list scrolls) keeps only the title.
 */
export function ReaderMiniPlayer() {
  const c = useTheme();
  const openPlayer = useOpenPlayer();
  const host = useReaderPlayerHost();
  const queue = useAudioQueue();
  const placement = NativeTabs.BottomAccessory.usePlacement();
  // Where the finger is on the lesson's seek line, shown in place of the subtitle while it drags.
  const [scrubAt, setScrubAt] = useState<number | null>(null);
  const now = queue.queue.now;
  if (!now) return null;
  const compact = placement === 'inline';
  const lesson = now.kind === 'lesson' ? now.lesson : null;
  const episode = now.kind === 'episode' ? now : null;
  // A lesson's or an episode's length, for its seek line; null for a text, which moves by lines.
  const seconds = lesson ? lesson.duration_ms / 1000 : episode ? episode.seconds ?? 0 : null;
  // A lesson stopped at a pause for the learner's answer (Wait for my answer): Play goes on.
  const yourTurn = queue.live && lesson !== null && host.waits.held;
  
  const where = queue.problem ? "Couldn't play this. Tap to see why"
        // One line here: the last of what Up Next says about it ("12 lines", "Started, 1:23 of 4:52").
    : !queue.live ? itemDetail(now).split('\n').pop()!
    : queue.line ? `Line ${queue.line.n} of ${queue.line.of}`
    : scrubAt !== null && seconds ? `${clock(scrubAt)} of ${clock(seconds)}`
    : scrubAt !== null ? clock(scrubAt)
    : episode ? episode.show
    : 'Audio lesson';
    const subtitle = where;

  const button = (icon: 'pause.fill' | 'play.fill' | 'forward.fill' | 'xmark', label: string, onPress: () => void, loading = false) => (
    <Tappable
      onPress={() => { haptic.tap(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: loading }}
      scaleTo={0.9}
      style={{ width: MIN_TAP, height: MIN_TAP, alignItems: 'center', justifyContent: 'center' }}
    >
      {loading ? <ActivityIndicator size="small" color={c.text} /> : <Icon name={icon} size={18} color={c.text} weight="semibold" />}
    </Tappable>
  );
  return (
    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', paddingLeft: space.l, paddingRight: space.xs, gap: space.s }}>
      {episode?.artwork ? (
        <Image source={{ uri: episode.artwork }} accessibilityIgnoresInvertColors style={{ width: compact ? 28 : 36, height: compact ? 28 : 36, borderRadius: radius.s, ...smooth }} />
      ) : null}
      <Tappable
        onPress={() => openPlayer(now)}
        accessibilityRole="button"
        accessibilityLabel={`${titleOf(now)}, ${yourTurn ? 'your turn' : subtitle}`}
        accessibilityHint="Opens the player"
        scaleTo={0.98}
        style={{ flex: 1, minHeight: MIN_TAP, justifyContent: 'center' }}
      >
        <Text numberOfLines={1} style={{ ...type.subhead, fontWeight: '600', color: c.text }}>{titleOf(now)}</Text>
        {compact ? null : yourTurn && scrubAt === null
          ? <Text numberOfLines={1} style={{ ...type.caption, fontWeight: '600', color: c.accentInk }}>Your turn</Text>
          : <Text numberOfLines={1} style={{ ...type.caption, color: queue.problem ? c.danger : c.textSecondary }}>{subtitle}</Text>}
      </Tappable>
      {button(queue.playing && !yourTurn ? 'pause.fill' : 'play.fill', yourTurn ? 'Continue' : queue.playing || queue.loading ? 'Pause' : 'Play', queue.toggle, queue.loading && !yourTurn)}
      {queue.queue.next.length > 0 || queue.queue.repeat === 'all' ? button('forward.fill', 'Next item', queue.next) : null}
      {compact ? null : button('xmark', 'Close player', queue.dismiss)}
      {queue.live && seconds !== null ? <LessonScrubber player={host.player} fallbackDuration={seconds} onScrub={setScrubAt} onSeek={host.waits.moved} /> : null}
    </View>
  );
}
