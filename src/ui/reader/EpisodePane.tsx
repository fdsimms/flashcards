import { useRouter } from 'expo-router';
import type { SFSymbol } from 'expo-symbols';
import React, { useEffect, useRef, useState } from 'react';
import { Image, View } from 'react-native';
import { ghostWords, nothing } from '../../core/ghost';
import { keyOf, type QueuedEpisode } from '../../reader/audioQueue';
import { placeOf, startAt } from '../../reader/episodePlaces';
import { EPISODE_BACK_SECONDS as BACK_SECONDS, EPISODE_FORWARD_SECONDS as FORWARD_SECONDS } from '../../reader/podcasts';
import { videoLength } from '../../reader/video';
import { Block, Ghost, useGhost } from '../Ghost';
import { haptic } from '../haptics';
import { ErrorNote, Icon, Tappable, Text } from '../kit';
import { PlayCircle } from '../PlayCircle';
import { SHEET_PAD } from '../TableSheet';
import { LEDGE, MIN_TAP, radius, space, type, useTheme } from '../theme';
import { loadQueue, useAudioQueue } from '../useAudioQueue';
import { useReaderPlayerHost } from '../useReaderPlayer';
import { LessonScrubber } from './LessonScrubber';
import { PlayerExtras } from './PlayerExtras';
import { RoundButton } from './RoundButton';
import { ScrubRest } from './ScrubTrack';
import { episodePlacesNow, keepEpisodePlace, loadEpisodePlaces, useEpisodePlaces } from './useEpisodePlaces';
import type { Media } from './VideoPane';

/** How often the time is read for the lines to follow it. */
const POLL_MS = 100;

/**
 * Watch's podcast episode (docs/read-and-listen/architecture.md, "Playing an episode"): the player
 * on the table under the transcript's page. It is the same audio as the tab bar's player and Up Next (useAudioQueue.ts),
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
  /** Watch's row of buttons, shown between the seek line and the play button (WatchControls). */
  controls: React.ReactNode;
}) {
  const router = useRouter();
  const queue = useAudioQueue();
  const host = useReaderPlayerHost();
  const places = useEpisodePlaces();
  const key = keyOf(episode);
  const now = queue.queue.now;
  const mine = now !== null && keyOf(now) === key;
  const playing = mine && queue.playing;
  const loading = mine && queue.loading;
  const place = placeOf(places, episode.feed, episode.guid);

  // Asked of the player itself, not of the last render: a line's tap seeks and plays at once.
  const carried = () => {
    const position = host.position();
    return position?.kind === 'episode' && position.key === key ? position : null;
  };
  // Where Play starts while the player isn't holding it: a line tapped, or `at`. Else its kept place.
  const from = useRef<number | undefined>(at);
  const [position, setPosition] = useState<{ seconds: number; duration: number | null } | null>(null);
  // The time under a finger on the scrubber, shown until it lifts.
  const [scrubAt, setScrubAt] = useState<number | null>(null);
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
    // Up Next's own Play calls off a start that hasn't sounded yet.
    if (loading) queue.toggle(); else if (playing) pause(); else play();
  };
  const step = (run: () => void) => () => { haptic.tap(); run(); };

  return (
    <PaneFace
      show={episode.show}
      artwork={episode.artwork}
      onShow={() => router.push({ pathname: '/show', params: { feed: episode.feed, language: episode.language } })}
      problem={mine && queue.problem ? <ErrorNote message={queue.problem} onRetry={play} /> : null}
      scrubber={mine && queue.live ? <LessonScrubber player={host.player} fallbackDuration={duration} onScrub={setScrubAt} />
        : <ScrubRest progress={duration > 0 ? Math.min(1, seconds / duration) : 0} label={`${videoLength(seconds)} of ${videoLength(duration)}`} />}
      at={videoLength(scrubAt ?? seconds)}
      length={duration ? videoLength(duration) : ''}
      controls={controls}
      buttons={(
        <>
          {paneButton('backward.end.fill', 'Previous item', step(queue.previous), !mine)}
          {paneButton('gobackward.15', `Back ${BACK_SECONDS} seconds`, () => skip(-BACK_SECONDS))}
          <PlayCircle size="bar" playing={playing} loading={loading} onPress={toggle} accessibilityLabel={playing || loading ? 'Pause' : 'Play'} />
          {paneButton('goforward.30', `Forward ${FORWARD_SECONDS} seconds`, () => skip(FORWARD_SECONDS))}
          {paneButton('forward.end.fill', 'Next item', step(queue.next), !mine || (queue.queue.next.length === 0 && queue.queue.repeat !== 'all'))}
        </>
      )}
    />
  );
}

const paneButton = (icon: SFSymbol, label: string, onPress: () => void, disabled = false) => (
  <RoundButton icon={icon} iconSize={icon.startsWith('go') ? 24 : 18} size={MIN_TAP} label={label} disabled={disabled} onPress={onPress} />
);

/** The player as it's drawn, with what it shows and does given. */
function PaneFace({ show, artwork, onShow, problem, scrubber, at, length, controls, buttons }: {
  show: string;
  artwork?: string;
  onShow: () => void;
  problem?: React.ReactNode;
  scrubber: React.ReactNode;
  at: string;
  length: string;
  controls: React.ReactNode;
  buttons: React.ReactNode;
}) {
  const c = useTheme();
  const time = { ...type.footnote, fontWeight: '600', color: c.text, fontVariant: ['tabular-nums'] } as const;
  const ghost = useGhost();
  const picture = { width: 40, height: 40, borderRadius: radius.s } as const;
  return (
    <View style={{ paddingHorizontal: SHEET_PAD, paddingTop: space.m, gap: space.s }}>
      <Tappable
        onPress={onShow}
        accessibilityRole="link"
        accessibilityLabel={`${show}, all episodes`}
        style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}
      >
        {artwork ? <Image source={{ uri: artwork }} accessibilityIgnoresInvertColors style={{ ...picture, backgroundColor: c.fill }} /> : ghost ? <Block style={picture} /> : null}
        <Text style={{ ...type.footnote, color: c.text, fontWeight: '600', flex: 1 }} numberOfLines={1}>{show}</Text>
        <Icon name="chevron.right" size={12} color={c.textSecondary} weight="semibold" />
      </Tappable>
      {problem}
      <View>
        {scrubber}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={time}>{at}</Text>
          <Text style={time}>{length}</Text>
        </View>
      </View>
      {controls}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: LEDGE }}>{buttons}</View>
      <PlayerExtras />
    </View>
  );
}

/** The player's place while the episode's text is read. `episode` is what's on the player already, when that's the one opening. */
export function EpisodePaneSkeleton({ episode, controls }: { episode: QueuedEpisode | null; controls: React.ReactNode }) {
  return (
    <Ghost quiet>
      <PaneFace
        show={episode?.show ?? ghostWords(22)}
        artwork={episode?.artwork}
        onShow={nothing}
        scrubber={<ScrubRest progress={0} label="" />}
        at="0:00"
        length="24:00"
        controls={controls}
        buttons={(
          <>
            {paneButton('backward.end.fill', '', nothing)}
            {paneButton('gobackward.15', '', nothing)}
            <PlayCircle size="bar" playing={false} loading={false} onPress={nothing} accessibilityLabel="" />
            {paneButton('goforward.30', '', nothing)}
            {paneButton('forward.end.fill', '', nothing)}
          </>
        )}
      />
    </Ghost>
  );
}
