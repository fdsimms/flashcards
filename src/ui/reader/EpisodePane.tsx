import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import React, { useEffect } from 'react';
import { Image, View } from 'react-native';
import type { PodcastRef } from '../../reader/api';
import { videoLength } from '../../reader/video';
import { haptic } from '../haptics';
import { Icon, Meter, Tappable, Text } from '../kit';
import { idleMode, LISTENING_MODE } from '../listeningAudio';
import { hairline, radius, space, type, useTheme } from '../theme';
import { useOutputWake } from '../useOutputWake';
import type { Media } from './VideoPane';

/** The lock screen's skip buttons, as an audio lesson's: 15 seconds back, 30 forward. */
const BACK_SECONDS = 15;
const FORWARD_SECONDS = 30;

/**
 * Watch's podcast episode (docs/read-and-listen/architecture.md, "Podcasts"): the episode's audio,
 * played from the show's own site, as a player under the lines: the show and its artwork, a progress bar, the controls (WatchControls), and back 15, play and forward 30. It
 * keeps playing with the screen locked, with the lock screen's controls, while Watch is open, and
 * stops when Watch closes. The screen drives it through `bind` and hears its time through `onTime`.
 */
export function EpisodePane({ episode, title, bind, onTime, onPlaying, controls }: {
  episode: PodcastRef & { audio: string };
  title: string;
  bind: (media: Media) => void;
  onTime: (ms: number) => void;
  onPlaying: (playing: boolean) => void;
  /** The row of icon buttons, shown between the progress bar and the play button (WatchControls). */
  controls: React.ReactNode;
}) {
  const c = useTheme();
  const player = useAudioPlayer({ uri: episode.audio }, { updateInterval: 200 });
  const status = useAudioPlayerStatus(player);
  // A Play after quiet waits for Bluetooth headphones, which lose its first words otherwise (useOutputWake).
  const wake = useOutputWake();

  useEffect(() => {
    bind({
      seek: (seconds) => { void player.seekTo(Math.max(0, seconds)); },
      play: () => { void wake().then(() => player.play()); },
      pause: () => player.pause(),
      rate: (r) => player.setPlaybackRate(r, 'high'),
    });
  }, [player, bind, wake]);

  // Plays on with the screen locked while Watch is open, then lets other apps' sound mix again.
  useEffect(() => {
    setAudioModeAsync(LISTENING_MODE).catch(() => undefined);
    player.setActiveForLockScreen(true, { title, artist: episode.show, albumTitle: 'Read & Listen', artworkUrl: episode.artwork || undefined }, {
      showSeekBackward: true, showSeekForward: true, seekBackwardIntervalSeconds: BACK_SECONDS, seekForwardIntervalSeconds: FORWARD_SECONDS,
    });
    return () => {
      player.pause();
      player.clearLockScreenControls();
      setAudioModeAsync(idleMode()).catch(() => undefined);
    };
  }, [player]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { onTime(Math.round(status.currentTime * 1000)); }, [status.currentTime]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { onPlaying(status.playing); }, [status.playing]); // eslint-disable-line react-hooks/exhaustive-deps

  const skip = (seconds: number) => {
    haptic.select();
    void player.seekTo(Math.max(0, Math.min(status.duration || Infinity, status.currentTime + seconds)));
  };
  const toggle = () => {
    haptic.tap();
    if (status.playing) player.pause(); else void wake().then(() => player.play());
  };
  const share = status.duration > 0 ? Math.min(1, status.currentTime / status.duration) : 0;

  return (
    <View style={{ paddingHorizontal: space.l, paddingTop: space.m, gap: space.s, borderTopWidth: hairline, borderTopColor: c.border, backgroundColor: c.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
        {episode.artwork ? (
          <Image source={{ uri: episode.artwork }} accessibilityIgnoresInvertColors style={{ width: 40, height: 40, borderRadius: radius.s, backgroundColor: c.fill }} />
        ) : null}
        <Text style={{ ...type.footnote, color: c.textSecondary, flex: 1 }} numberOfLines={1}>{episode.show}</Text>
      </View>
      <View style={{ width: '100%', gap: 4 }}>
        <Meter value={share} color={c.accent} label={`${videoLength(status.currentTime)} of ${videoLength(status.duration)}`} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ ...type.caption, color: c.textTertiary, fontVariant: ['tabular-nums'] }}>{videoLength(status.currentTime)}</Text>
          <Text style={{ ...type.caption, color: c.textTertiary, fontVariant: ['tabular-nums'] }}>{status.duration ? videoLength(status.duration) : ''}</Text>
        </View>
      </View>
      {controls}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xl }}>
        <Tappable onPress={() => skip(-BACK_SECONDS)} accessibilityRole="button" accessibilityLabel={`Back ${BACK_SECONDS} seconds`} style={{ padding: space.s }}>
          <Icon name="gobackward.15" size={24} color={c.text} />
        </Tappable>
        <Tappable
          onPress={toggle}
          accessibilityRole="button"
          accessibilityLabel={status.playing ? 'Pause' : 'Play'}
          style={{ width: 58, height: 58, borderRadius: radius.pill, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name={status.playing ? 'pause.fill' : 'play.fill'} size={22} color={c.onAccent} />
        </Tappable>
        <Tappable onPress={() => skip(FORWARD_SECONDS)} accessibilityRole="button" accessibilityLabel={`Forward ${FORWARD_SECONDS} seconds`} style={{ padding: space.s }}>
          <Icon name="goforward.30" size={24} color={c.text} />
        </Tappable>
      </View>
    </View>
  );
}
