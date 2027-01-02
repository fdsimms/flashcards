import { useAudioPlayerStatus, type AudioPlayer } from 'expo-audio';
import React, { useState } from 'react';
import { Image, View } from 'react-native';
import { itemDetail, titleOf } from '../../reader/audioQueue';
import { clock } from '../../reader/lessons';
import { haptic } from '../haptics';
import { Tappable, Text } from '../kit';
import { PlayCircle } from '../PlayCircle';
import { radius, smooth, space, type, useTheme } from '../theme';
import { useAudioQueue } from '../useAudioQueue';
import { useReaderPlayerHost } from '../useReaderPlayer';
import { LessonScrubber } from './LessonScrubber';
import { playerSkips } from './playerSkips';
import { RoundButton } from './RoundButton';
import { useOpenPlayer } from './useOpenPlayer';

/**
 * What the tabs' player (TabPlayer) holds while Up Next has something (useAudioQueue.ts): the artwork, the
 * whole title with the show or where it is under it, an audio lesson's or an episode's seek line with its times
 * (LessonScrubber), then the previous item, back, Play or Pause, forward and the next item. Something paused where
 * it stopped, or waiting for Play, shows here too, so the queue is always one tap away. A tap on the title opens
 * Now Playing. The X stops what is playing and hides this, leaving Up Next as it is; it stays hidden until that
 * item is played again (from its page, say). A lesson stopped at a pause for the learner's answer says "Your turn",
 * and its Play goes on.
 */
export function ReaderMiniPlayer() {
  const c = useTheme();
  const openPlayer = useOpenPlayer();
  const host = useReaderPlayerHost();
  const queue = useAudioQueue();
  // Where the finger is on the seek line, shown as the time while it drags.
  const [scrubAt, setScrubAt] = useState<number | null>(null);
  const now = queue.queue.now;
  if (!now) return null;
  const lesson = now.kind === 'lesson' ? now.lesson : null;
  const episode = now.kind === 'episode' ? now : null;
  // A lesson's or an episode's length, for its seek line; null for a text, which moves by lines.
  const seconds = lesson ? lesson.duration_ms / 1000 : episode ? episode.seconds ?? 0 : null;
  // A lesson stopped at a pause for the learner's answer (Wait for my answer): Play goes on.
  const yourTurn = queue.live && lesson !== null && host.waits.held;
  const subtitle = queue.problem ? "Couldn't play this. Tap to see why"
    // One line here: the last of what Up Next says about it ("12 lines", "Started, 1:23 of 4:52").
    : !queue.live ? itemDetail(now).split('\n').pop()!
    : queue.line ? `Line ${queue.line.n} of ${queue.line.of}`
    : episode ? episode.show
    : 'Audio lesson';
  const skips = playerSkips(now.kind);
  const press = (then: () => void) => () => { haptic.tap(); then(); };

  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.m }}>
        {episode?.artwork ? (
          <Image source={{ uri: episode.artwork }} accessibilityIgnoresInvertColors style={{ width: 56, height: 56, borderRadius: radius.s, ...smooth }} />
        ) : null}
        <Tappable
          onPress={() => openPlayer(now)}
          accessibilityRole="button"
          accessibilityLabel={`${titleOf(now)}, ${yourTurn ? 'your turn' : subtitle}`}
          accessibilityHint="Opens the player"
          scaleTo={0.98}
          style={{ flex: 1 }}
        >
          <Text numberOfLines={3} style={{ ...type.subhead, fontWeight: '600', color: c.text }}>{titleOf(now)}</Text>
          {yourTurn
            ? <Text style={{ ...type.caption, fontWeight: '600', color: c.accentInk }}>Your turn</Text>
            : <Text numberOfLines={1} style={{ ...type.caption, color: queue.problem ? c.danger : c.textSecondary }}>{subtitle}</Text>}
        </Tappable>
        <RoundButton icon="xmark" label="Close player" onPress={press(queue.dismiss)} />
      </View>
      {queue.live && seconds !== null ? (
        <View>
          <LessonScrubber player={host.player} fallbackDuration={seconds} onScrub={setScrubAt} onSeek={host.waits.moved} />
          <Times player={host.player} fallbackDuration={seconds} scrubAt={scrubAt} />
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <RoundButton icon="backward.end.fill" label="Previous item" onPress={press(queue.previous)} />
        <RoundButton icon={skips.back.icon} iconSize={22} label={skips.back.label} disabled={!queue.live} onPress={press(() => host.skip(-1))} />
        <PlayCircle playing={queue.playing && !yourTurn} loading={queue.loading && !yourTurn} onPress={press(queue.toggle)} accessibilityLabel={yourTurn ? 'Continue' : queue.playing || queue.loading ? 'Pause' : 'Play'} />
        <RoundButton icon={skips.forward.icon} iconSize={22} label={skips.forward.label} disabled={!queue.live} onPress={press(() => host.skip(1))} />
        <RoundButton icon="forward.end.fill" label="Next item" disabled={queue.queue.next.length === 0 && queue.queue.repeat !== 'all'} onPress={press(queue.next)} />
      </View>
    </>
  );
}

/** How far in and how much is left, under the seek line. It reads the player's own status, so only this redraws as it plays. */
function Times({ player, fallbackDuration, scrubAt }: { player: AudioPlayer; fallbackDuration: number; scrubAt: number | null }) {
  const c = useTheme();
  const status = useAudioPlayerStatus(player);
  const duration = status.duration > 0 ? status.duration : fallbackDuration;
  const at = scrubAt ?? status.currentTime;
  const style = { ...type.caption, color: c.textSecondary, fontVariant: ['tabular-nums' as const] };
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      <Text style={style}>{clock(at)}</Text>
      {duration > 0 ? <Text style={style}>{`-${clock(Math.max(0, duration - at))}`}</Text> : null}
    </View>
  );
}
