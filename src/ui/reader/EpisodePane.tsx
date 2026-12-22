import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import React, { useEffect, useRef } from 'react';
import { Image, View } from 'react-native';
import type { PodcastRef } from '../../reader/api';
import { EPISODE_BACK_SECONDS as BACK_SECONDS, EPISODE_FORWARD_SECONDS as FORWARD_SECONDS } from '../../reader/podcasts';
import { videoLength } from '../../reader/video';
import { haptic } from '../haptics';
import { Icon, Meter, Tappable, Text } from '../kit';
import { idleMode, LISTENING_MODE } from '../listeningAudio';
import { hairline, radius, space, type, useTheme } from '../theme';
import { useOutputWake } from '../useOutputWake';
import type { Media } from './VideoPane';

/** How often an episode's place is kept while it plays on Watch, as Up Next keeps one. */
const PLACE_EVERY_MS = 15_000;


/**
 * Watch's podcast episode (docs/read-and-listen/architecture.md, "Podcasts"): the episode's audio,
 * played from the show's own site, as a player under the lines: the show and its artwork, a progress bar, the controls (WatchControls), and back 15, play and forward 30. It
 * keeps playing with the screen locked, with the lock screen's controls, while Watch is open. When
 * Watch closes it stops, telling `onLeave` where it was and whether it was playing, so Up Next can
 * carry it on ("Playing an episode"); `onPlace` hears where it is every so often while it plays, and
 * `startAt` (seconds) is where it starts once it has loaded. The screen drives it through `bind` and
 * hears its time through `onTime`.
 */
export function EpisodePane({ episode, title, rate, bind, onTime, onPlaying, controls, source, startAt, onPlace, onLeave }: {
  episode: PodcastRef & { audio: string };
  title: string;
  /** The speed it plays at. */
  rate: number;
  bind: (media: Media) => void;
  onTime: (ms: number) => void;
  onPlaying: (playing: boolean) => void;
  /** The row of icon buttons, shown between the progress bar and the play button (WatchControls). */
  controls: React.ReactNode;
  /** A downloaded file to play in place of the show's site, read as Watch opens. */
  source?: string | null;
  /** Where to start, in seconds, once known; undefined while it's still being looked up. */
  startAt?: number;
  onPlace?: (seconds: number, duration: number | null) => void;
  onLeave?: (seconds: number, duration: number | null, playing: boolean) => void;
}) {
  const c = useTheme();
  const player = useAudioPlayer({ uri: source ?? episode.audio }, { updateInterval: 200 });
  const status = useAudioPlayerStatus(player);
  // A Play after quiet waits for Bluetooth headphones, which lose its first words otherwise (useOutputWake).
  const wake = useOutputWake();

  useEffect(() => {
    bind({
      seek: (seconds) => { void player.seekTo(Math.max(0, seconds)); },
      play: () => { void wake().then(() => player.play()); },
      pause: () => player.pause(),
    });
  }, [player, bind, wake]);

  useEffect(() => { player.setPlaybackRate(rate, 'high'); }, [player, rate, status.isLoaded]);

  // Starts where it stopped, once, as soon as the audio has loaded and the place is known.
  const started = useRef(false);
  useEffect(() => {
    if (started.current || startAt === undefined || !status.isLoaded) return;
    started.current = true;
    if (startAt > 0) void player.seekTo(startAt);
  }, [startAt, status.isLoaded, player]);

  const known = (d: number) => (Number.isFinite(d) && d > 0 ? d : null);
  // Where it is, kept every so often while it plays, so it starts there next time however it's opened.
  const placeRef = useRef(onPlace);
  placeRef.current = onPlace;
  useEffect(() => {
    if (!status.playing) return;
    const timer = setInterval(() => placeRef.current?.(player.currentTime, known(player.duration)), PLACE_EVERY_MS);
    return () => clearInterval(timer);
  }, [status.playing, player]);
  const leaveRef = useRef(onLeave);
  leaveRef.current = onLeave;

  // Plays on with the screen locked while Watch is open, then lets other apps' sound mix again.
  useEffect(() => {
    setAudioModeAsync(LISTENING_MODE).catch(() => undefined);
    player.setActiveForLockScreen(true, { title, artist: episode.show, albumTitle: 'Read & Listen', artworkUrl: episode.artwork || undefined }, {
      showSeekBackward: true, showSeekForward: true, seekBackwardIntervalSeconds: BACK_SECONDS, seekForwardIntervalSeconds: FORWARD_SECONDS,
    });
    return () => {
      // Read before it's paused: whether it was playing is what decides if Up Next carries it on.
      // A player already let go throws; then there's nothing to carry on.
      try {
        leaveRef.current?.(player.currentTime, known(player.duration), player.playing);
      } catch {
        // Nothing to hand over.
      }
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
