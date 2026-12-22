import { useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Image, View } from 'react-native';
import { keyOf, type QueuedEpisode } from '../../reader/audioQueue';
import { placeOf, startAt } from '../../reader/episodePlaces';
import { EPISODE_BACK_SECONDS as BACK_SECONDS, EPISODE_FORWARD_SECONDS as FORWARD_SECONDS } from '../../reader/podcasts';
import { videoLength } from '../../reader/video';
import { haptic } from '../haptics';
import { ErrorNote, Icon, Meter, Tappable, Text } from '../kit';
import { MIN_TAP, hairline, radius, space, type, useTheme } from '../theme';
import { loadQueue, useAudioQueue } from '../useAudioQueue';
import { useReaderPlayerHost } from '../useReaderPlayer';
import { LessonScrubber } from './LessonScrubber';
import { PlayerExtras } from './PlayerExtras';
import { episodePlacesNow, keepEpisodePlace, loadEpisodePlaces, useEpisodePlaces } from './useEpisodePlaces';
import type { Media } from './VideoPane';

/** How often the time is read for the lines to follow it. */
const POLL_MS = 100;

/**
 * Watch's podcast episode (docs/read-and-listen/architecture.md, "Playing an episode"): the player
 * under the transcript. It is the same audio as the tab bar's player and Up Next (useAudioQueue.ts),
 * so opening, leaving and coming back never restart or hand over anything: the show, a seek line, Watch's
 * controls, previous, back 15, play, forward 30 and next, then the sleep timer, repeat and Up Next.
 * The screen drives it through `bind` and hears its time through `onTime`. Opened while something else
 * is on the player, the episode takes its place, paused, and Play starts it from `at` or where it stopped.
 */
export function EpisodePane({ episode, at, bind, onTime, onPlaying, controls }: {
  episode: QueuedEpisode;
  /** Where Play starts it, in seconds, when it isn't on the player already. */
  at?: number;
  bind: (media: Media) => void;
  onTime: (ms: number) => void;
  onPlaying: (playing: boolean) => void;
  /** The row of icon buttons, shown between the seek line and the play button (WatchControls). */
  controls: React.ReactNode;
}) {
  const c = useTheme();
  const router = useRouter();
  const queue = useAudioQueue();
  const host = useReaderPlayerHost();
  const places = useEpisodePlaces();
  const key = keyOf(episode);
  const now = queue.queue.now;
  const mine = now !== null && keyOf(now) === key;
  const playing = mine && queue.playing;
  const place = placeOf(places, episode.feed, episode.guid);

  // Asked of the player itself, not of the last render: a line's tap seeks and plays at once.
  const carried = () => {
    const position = host.position();
    return position?.kind === 'episode' && position.key === key ? position : null;
  };
  // Where Play starts while the player isn't holding it: a line tapped, or `at`. Else its kept place.
  const from = useRef<number | undefined>(at);
  const [position, setPosition] = useState<{ seconds: number; duration: number | null } | null>(null);
  const seconds = position?.seconds ?? from.current ?? startAt(place);
  const duration = position?.duration ?? place?.duration ?? episode.seconds ?? 0;

  const seek = (to: number) => {
    const target = Math.max(0, to);
    if (carried()) void host.player.seekTo(target).catch(() => undefined);
    else from.current = target;
    setPosition({ seconds: target, duration: position?.duration ?? null });
  };
  const play = () => {
    if (carried()) {
      if (!host.player.playing) host.toggle();
      return;
    }
    queue.playAt(episode, from.current);
    from.current = undefined;
  };
  const pause = () => { if (carried()) host.pause(); };
  const media = useRef({ seek, play, pause });
  media.current = { seek, play, pause };
  useEffect(() => {
    bind({
      seek: (to) => media.current.seek(to),
      play: () => media.current.play(),
      pause: () => media.current.pause(),
      // An episode's speed is the queue's, kept for every episode.
      rate: () => undefined,
    });
  }, [bind]);

  // Takes the player's place, paused, unless it's on it already. Waits for Up Next to be read, or
  // what's in it would be overwritten.
  useEffect(() => {
    let live = true;
    void Promise.all([loadQueue(), loadEpisodePlaces()]).then(() => {
      if (!live) return;
      if (!carried()) queue.setNow(episode);
      else if (at !== undefined) media.current.seek(at);
      // The kept place, for the lines to open at.
      onTime(Math.round((carried()?.seconds ?? at ?? startAt(placeOf(episodePlacesNow(), episode.feed, episode.guid))) * 1000));
    });
    return () => {
      live = false;
      // Paused just before leaving: the place is kept here, as it is every so often while it plays.
      const left = carried();
      if (left && left.seconds > 1) keepEpisodePlace(episode, left.seconds, left.duration);
    };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps -- once per episode

  useEffect(() => {
    const read = () => {
      const got = carried();
      if (!got) return;
      setPosition((p) => (p?.seconds === got.seconds && p.duration === got.duration ? p : { seconds: got.seconds, duration: got.duration }));
      onTime(Math.round(got.seconds * 1000));
    };
    read();
    const timer = setInterval(read, POLL_MS);
    return () => clearInterval(timer);
  }, [key, queue.live]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { onPlaying(playing); }, [playing]); // eslint-disable-line react-hooks/exhaustive-deps

  const skip = (by: number) => {
    haptic.select();
    seek(Math.min(duration || Infinity, (carried()?.seconds ?? seconds) + by));
  };
  const toggle = () => {
    haptic.tap();
    if (playing) pause(); else play();
  };
  const step = (run: () => void) => () => { haptic.tap(); run(); };

  const button = (icon: React.ComponentProps<typeof Icon>['name'], label: string, onPress: () => void, disabled = false) => (
    <Tappable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={{ width: MIN_TAP, height: MIN_TAP, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.35 : 1 }}
    >
      <Icon name={icon} size={24} color={c.text} />
    </Tappable>
  );

  return (
    <View style={{ paddingHorizontal: space.l, paddingTop: space.m, gap: space.s, borderTopWidth: hairline, borderTopColor: c.border, backgroundColor: c.bg }}>
      <Tappable
        onPress={() => router.push({ pathname: '/show', params: { feed: episode.feed, language: episode.language } })}
        accessibilityRole="link"
        accessibilityLabel={`${episode.show}, all episodes`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}
      >
        {episode.artwork ? (
          <Image source={{ uri: episode.artwork }} accessibilityIgnoresInvertColors style={{ width: 40, height: 40, borderRadius: radius.s, backgroundColor: c.fill }} />
        ) : null}
        <Text style={{ ...type.footnote, color: c.textSecondary, flex: 1 }} numberOfLines={1}>{episode.show}</Text>
        <Icon name="chevron.right" size={12} color={c.textTertiary} weight="semibold" />
      </Tappable>
      {mine && queue.problem ? <ErrorNote message={queue.problem} onRetry={play} /> : null}
      <View style={{ width: '100%', gap: space.xs }}>
        {mine && queue.live ? (
          <View style={{ height: 22, marginHorizontal: -space.l }}>
            <LessonScrubber player={host.player} fallbackDuration={duration} onScrub={() => undefined} roomy />
          </View>
        ) : (
          <Meter value={duration > 0 ? Math.min(1, seconds / duration) : 0} color={c.accent} label={`${videoLength(seconds)} of ${videoLength(duration)}`} />
        )}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ ...type.caption, color: c.textTertiary, fontVariant: ['tabular-nums'] }}>{videoLength(seconds)}</Text>
          <Text style={{ ...type.caption, color: c.textTertiary, fontVariant: ['tabular-nums'] }}>{duration ? videoLength(duration) : ''}</Text>
        </View>
      </View>
      {controls}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        {button('backward.fill', 'Previous item', step(queue.previous), !mine)}
        {button('gobackward.15', `Back ${BACK_SECONDS} seconds`, () => skip(-BACK_SECONDS))}
        <Tappable
          onPress={toggle}
          accessibilityRole="button"
          accessibilityLabel={playing ? 'Pause' : 'Play'}
          style={{ width: 58, height: 58, borderRadius: radius.pill, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}
        >
          <Icon name={playing ? 'pause.fill' : 'play.fill'} size={22} color={c.onAccent} />
        </Tappable>
        {button('goforward.30', `Forward ${FORWARD_SECONDS} seconds`, () => skip(FORWARD_SECONDS))}
        {button('forward.fill', 'Next item', step(queue.next), !mine || (queue.queue.next.length === 0 && queue.queue.repeat !== 'all'))}
      </View>
      <PlayerExtras />
    </View>
  );
}
