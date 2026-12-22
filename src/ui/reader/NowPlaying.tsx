import { useAudioPlayerStatus, type AudioPlayer } from 'expo-audio';
import { useRouter } from 'expo-router';
import type { SFSymbol } from 'expo-symbols';
import React, { useEffect, useState } from 'react';
import { Image, ScrollView, View } from 'react-native';
import { showActionSheet } from '../actionSheet';
import { itemDetail, keyOf, languageOf, nextRepeat, repeatLabel, sleepIn, sleepLabel, SLEEP_MINUTES, titleOf } from '../../reader/audioQueue';
import { glossInfo } from '../../reader/languages';
import { clock, SKIP_SECONDS } from '../../reader/lessons';
import { NORMAL_RATE, SLOW_RATE } from '../../reader/playbackRate';
import { rateLabel } from '../../reader/prefs';
import { FLAG_IMAGES } from '../flagImages';
import { haptic } from '../haptics';
import { Button, ErrorNote, Help, Icon, Screen, Tappable, Text, TextButton } from '../kit';
import { MIN_TAP, radius, readable, smooth, space, type, useTheme } from '../theme';
import { useAudioQueue } from '../useAudioQueue';
import { useReaderPlayerHost } from '../useReaderPlayer';
import { EPISODE_BACK_SECONDS, EPISODE_FORWARD_SECONDS } from '../../reader/podcasts';
import { SpeedMenu } from './SpeedMenu';
import { LessonScrubber } from './LessonScrubber';
import { useEpisodeReadAlong } from './useEpisodeReadAlong';
import { LineScrubber } from './LineScrubber';
import type { ReaderSource } from './Reader';
import { PlayCircle } from '../PlayCircle';
import { placeOf } from '../../reader/episodePlaces';
import { useEpisodePlaces } from './useEpisodePlaces';

/**
 * Now Playing, opened from the tab bar's player: what Up Next is playing (useAudioQueue.ts), with
 * the previous and next item on the outside, the previous and next line (or 15 seconds back and
 * forward in a lesson) on the inside, and Play in the middle. Under them: the speed (Normal or Slow,
 * for a text in a language that offers Slow), a sleep timer, repeat (off, the whole queue, this
 * one), and Up Next, where items are removed (swipe, or Clear), as in other players. A text opens in the reader and a
 * lesson on its own screen from here, which take the player over as they always have.
 *
 * A podcast episode ("Playing an episode") shows its show's artwork and name, skips back 15 and forward
 * 30 seconds, and has a speed button opening a menu of speeds (SpeedMenu). Read along opens Watch from where it is
 * when the episode is prepared, else its show's list at that episode, with its check. Its label and the line
 * under it (only where the button doesn't say it all) follow the episode's state (`readAlongAsk`), read once as Now Playing opens. The show's name under the
 * title opens the show's episode list on its own.
 */
export function NowPlaying() {
  const c = useTheme();
  const router = useRouter();
  const queue = useAudioQueue();
  const host = useReaderPlayerHost();
  const places = useEpisodePlaces();
  const now = queue.queue.now;
  // The line under a finger on the text's scrubber, shown in the label until it lifts.
  const [scrubbing, setScrubbing] = useState<number | null>(null);
  // The sleep timer's minutes count down on screen.
  const [clockNow, setClockNow] = useState(Date.now());
  useEffect(() => {
    if (queue.sleep?.kind !== 'minutes') return;
    const timer = setInterval(() => setClockNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, [queue.sleep]);

  const readAlong = useEpisodeReadAlong(now?.kind === 'episode' ? now : null);
  // Emptied (a removal elsewhere, or Clear): nothing to show, so the sheet closes.
  useEffect(() => { if (!now && router.canGoBack()) router.back(); }, [now]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!now) return <Screen title="Now Playing" largeTitle={false}><View /></Screen>;

  const language = languageOf(now);
  const lesson = now.kind === 'lesson' ? now.lesson : null;
  const episode = now.kind === 'episode' ? now : null;
  // A lesson or an episode is one recording, moved through by seconds; a text by its lines.
  const seconds = lesson ? lesson.duration_ms / 1000 : episode ? episode.seconds ?? 0 : null;
  const yourTurn = queue.live && lesson !== null && host.waits.held;
  const tap = (run: () => void) => () => { haptic.tap(); run(); };

  const open = () => {
    router.back();
    if (now.kind === 'lesson') router.push({ pathname: '/read-lesson', params: { lesson: JSON.stringify(now.lesson) } });
    else if (now.kind === 'episode') {
      const at = host.position();
      const from = at?.kind === 'episode' && at.key === keyOf(now) ? at.seconds : now.resume ?? 0;
      // A prepared episode opens Watch itself, a page; the others open the show at it, where the check or the price is.
      if (readAlong.watch != null) router.push({ pathname: '/watch', params: { text: String(readAlong.watch), at: String(Math.round(from)) } });
      else router.push({ pathname: '/show', params: { feed: now.feed, guid: now.guid, language: now.language, at: String(Math.round(from)) } });
    } else {
      // Where it is now if it's playing, else where Up Next stopped it: the reader plays on from that line.
      const at = host.position();
      const line = at?.kind === 'text' && at.textId === now.textId ? at.line : now.resume;
      const resume = line !== undefined && line > 0 ? { resume: line } : {};
      const source: ReaderSource = now.past ? { kind: 'past', text: now.past, ...resume } : { kind: 'shelf', textId: now.textId, order: [now.textId], ...resume };
      router.push({ pathname: '/reader', params: { source: JSON.stringify(source) } });
    }
  };

  // The sheet closes first: a screen pushed from inside a formSheet isn't reliably shown over the one beneath it.
  const openShow = () => {
    if (now.kind !== 'episode') return;
    router.back();
    router.push({ pathname: '/show', params: { feed: now.feed, language: now.language } });
  };

  const chooseSleep = () => {
    const options = [...SLEEP_MINUTES.map((m) => `${m} minutes`), 'End of this item', ...(queue.sleep ? ['Turn off'] : []), 'Cancel'];
    showActionSheet(
      { title: 'Pause playing after', options, cancelButtonIndex: options.length - 1, ...(queue.sleep ? { destructiveButtonIndex: options.length - 2 } : {}) },
      (i) => {
        if (i < SLEEP_MINUTES.length) queue.setSleep(sleepIn(SLEEP_MINUTES[i], Date.now()));
        else if (i === SLEEP_MINUTES.length) queue.setSleep({ kind: 'item' });
        else if (queue.sleep && i === SLEEP_MINUTES.length + 1) queue.setSleep(null);
        else return;
        setClockNow(Date.now());
        haptic.tap();
      },
    );
  };

  const control = (icon: SFSymbol, label: string, onPress: () => void, disabled = false) => (
    <Tappable
      onPress={tap(onPress)}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      scaleTo={0.88}
      style={{ width: MIN_TAP + space.s, height: MIN_TAP + space.s, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.35 : 1 }}
    >
      <Icon name={icon} size={24} color={c.text} weight="semibold" />
    </Tappable>
  );

  return (
    <Screen title="Now Playing" largeTitle={false}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: space.xl, paddingTop: space.l, paddingBottom: space.xxl, gap: space.l }}>
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ alignSelf: 'center', width: 168, height: 168, borderRadius: radius.xl, ...smooth, backgroundColor: c.accentFill, alignItems: 'center', justifyContent: 'center', gap: space.s }}
        >
          {episode?.artwork ? (
            <Image source={{ uri: episode.artwork }} accessibilityIgnoresInvertColors style={{ width: 168, height: 168, borderRadius: radius.xl }} />
          ) : (
            <>
              <Image source={FLAG_IMAGES[language]} style={{ width: 48, height: 48, borderRadius: radius.pill }} />
              <Icon name={lesson ? 'waveform' : episode ? 'mic.fill' : 'book.fill'} size={26} color={c.accentInk} />
            </>
          )}
        </View>

        <Tappable onPress={tap(open)} accessibilityRole="button" accessibilityHint={lesson ? 'Opens the lesson' : episode ? 'Opens Read along' : 'Opens the text in Read'} scaleTo={0.98} style={{ gap: space.xs, alignItems: 'center' }}>
          <Text style={{ ...type.title, color: c.text, textAlign: 'center' }}>{titleOf(now)}</Text>
          {episode ? null : <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{`${glossInfo(language).name}\n${lesson ? 'Audio lesson' : 'Read & Listen'}`}</Text>}
        </Tappable>
        {episode ? (
          // The show's own page, as a tap on it in Listen opens: its episodes, this one among them.
          <Tappable onPress={tap(openShow)} accessibilityRole="link" accessibilityLabel={`${episode.show}, all episodes`} accessibilityHint="Opens the show's episodes" scaleTo={0.98} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', alignSelf: 'center', gap: space.xs, minHeight: MIN_TAP, marginTop: -space.m }}>
            <Text style={{ ...type.subhead, color: c.accentInk, textAlign: 'center', flexShrink: 1 }}>{episode.show}</Text>
            <Icon name="chevron.right" size={12} color={c.accentInk} weight="semibold" />
          </Tappable>
        ) : null}

        {queue.shown ? (
          <View style={{ backgroundColor: c.fill, borderRadius: radius.m, ...smooth, paddingVertical: space.m, paddingHorizontal: space.l, gap: space.xs }}>
            <Text style={{ fontSize: glossInfo(language).fontSize, lineHeight: glossInfo(language).fontSize * glossInfo(language).lineHeight, color: c.text, textAlign: 'center' }}>{queue.shown.text}</Text>
            {queue.shown.english ? <Text style={{ ...type.footnote, color: c.textSecondary, textAlign: 'center' }}>{queue.shown.english}</Text> : null}
          </View>
        ) : null}

        {queue.problem ? <ErrorNote message={queue.problem} onRetry={queue.toggle} /> : null}

        <View style={{ gap: space.s }}>
          {queue.live && seconds !== null ? (
            <>
              <View style={{ height: 22, marginHorizontal: -space.l }}>
                <LessonScrubber player={host.player} fallbackDuration={seconds} onScrub={() => undefined} onSeek={host.waits.moved} roomy />
              </View>
              <LessonTimes player={host.player} fallback={seconds} />
            </>
          ) : queue.line ? (
            <>
              <LineScrubber current={queue.line.n - 1} total={queue.line.of} onDrag={setScrubbing} onSeek={host.seekLine} />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ ...type.caption, color: c.textSecondary, fontVariant: ['tabular-nums'] }}>{`Line ${(scrubbing ?? queue.line.n - 1) + 1}`}</Text>
                <Text style={{ ...type.caption, color: c.textSecondary }}>{`of ${queue.line.of}`}</Text>
              </View>
            </>
          ) : (
            <Text style={{ ...type.footnote, color: c.textSecondary, textAlign: 'center' }}>{itemDetail(now)}</Text>
          )}
          {yourTurn ? <Text style={{ ...type.subhead, fontWeight: '600', color: c.accentInk, textAlign: 'center' }}>Your turn</Text> : null}
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          {control('backward.fill', 'Previous item', queue.previous)}
          {episode
            ? control('gobackward.15', `Back ${EPISODE_BACK_SECONDS} seconds`, () => host.skip(-1), !queue.live)
            : lesson
            ? control('gobackward.15', `Back ${SKIP_SECONDS} seconds`, () => host.skip(-1), !queue.live)
            : control('chevron.left', 'Previous line', () => host.skip(-1), !queue.live)}
          <PlayCircle playing={queue.playing && !yourTurn} onPress={tap(queue.toggle)} accessibilityLabel={yourTurn ? 'Continue' : queue.playing ? 'Pause' : 'Play'} />
          {episode
            ? control('goforward.30', `Forward ${EPISODE_FORWARD_SECONDS} seconds`, () => host.skip(1), !queue.live)
            : lesson
            ? control('goforward.15', `Forward ${SKIP_SECONDS} seconds`, () => host.skip(1), !queue.live)
            : control('chevron.right', 'Next line', () => host.skip(1), !queue.live)}
          {control('forward.fill', 'Next item', queue.next, queue.queue.next.length === 0 && queue.queue.repeat !== 'all')}
        </View>

        <View style={{ flexDirection: 'row', gap: space.s }}>
          {queue.speed?.slowOffered ? (
            <PlayerToggle
              icon="tortoise"
              label={queue.speed.rate < NORMAL_RATE ? 'Slow' : 'Normal'}
              on={queue.speed.rate < NORMAL_RATE}
              accessibilityLabel={`Speed: ${queue.speed.rate < NORMAL_RATE ? 'slow' : 'normal'}. Changes to ${queue.speed.rate < NORMAL_RATE ? 'normal' : 'slow'}`}
              onPress={() => queue.setRate(queue.speed!.rate < NORMAL_RATE ? NORMAL_RATE : SLOW_RATE)}
            />
          ) : null}
          {episode ? (
            <SpeedMenu rate={queue.podcastRate} onRate={queue.setPodcastRate} style={{ flex: 1 }}>
              <PlayerToggle
                icon="gauge.with.dots.needle.50percent"
                label={rateLabel(queue.podcastRate)}
                on={queue.podcastRate !== 1}
                accessibilityLabel={`Speed: ${rateLabel(queue.podcastRate)}`}
                onPress={() => undefined}
              />
            </SpeedMenu>
          ) : null}
          <PlayerToggle icon="moon.zzz" label={sleepLabel(queue.sleep, clockNow)} on={queue.sleep !== null} accessibilityLabel={`Sleep timer: ${queue.sleep ? sleepLabel(queue.sleep, clockNow) : 'off'}`} onPress={chooseSleep} />
          <PlayerToggle
            icon={queue.queue.repeat === 'one' ? 'repeat.1' : 'repeat'}
            label={repeatLabel(queue.queue.repeat)}
            on={queue.queue.repeat !== 'off'}
            accessibilityLabel={`${repeatLabel(queue.queue.repeat)}${queue.queue.repeat === 'off' ? ': off' : ''}. Changes to ${repeatLabel(nextRepeat(queue.queue.repeat)).toLowerCase()}${nextRepeat(queue.queue.repeat) === 'off' ? ' off' : ''}`}
            onPress={() => queue.setRepeat(nextRepeat(queue.queue.repeat))}
          />
          <PlayerToggle icon="list.bullet" label="Up Next" on={false} accessibilityLabel={`Up Next: ${queue.queue.next.length} after this`} onPress={() => router.push('/up-next')} />
        </View>

        <Button label={lesson ? 'Open the lesson' : episode ? readAlong.label : 'Open in Read'} variant="secondary" disabled={episode ? readAlong.disabled : false} onPress={open} />
        {episode && readAlong.help ? <Help>{readAlong.help}</Help> : null}
        {episode ? (
          <TextButton
            label={placeOf(places, episode.feed, episode.guid)?.finished ? 'Mark as Unplayed' : 'Mark as Played'}
            onPress={() => { haptic.tap(); queue.setPlayed(!placeOf(places, episode.feed, episode.guid)?.finished); }}
          />
        ) : null}
        {now.kind === 'text' && now.from === 'shelf' ? <Help>Play a shelf text to the end and it counts as read.</Help> : null}
      </ScrollView>
    </Screen>
  );
}

function LessonTimes({ player, fallback }: { player: AudioPlayer; fallback: number }) {
  const c = useTheme();
  const status = useAudioPlayerStatus(player);
  const duration = status.duration > 0 ? status.duration : fallback;
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      <Text style={{ ...type.caption, color: c.textSecondary, fontVariant: ['tabular-nums'] }}>{clock(status.currentTime)}</Text>
      <Text style={{ ...type.caption, color: c.textSecondary, fontVariant: ['tabular-nums'] }}>{`-${clock(Math.max(0, duration - status.currentTime))}`}</Text>
    </View>
  );
}

/** A setting under the controls: a symbol over a short label, tinted while it's on. */
function PlayerToggle({ icon, label, on, accessibilityLabel, onPress }: { icon: SFSymbol; label: string; on: boolean; accessibilityLabel: string; onPress: () => void }) {
  const c = useTheme();
  return (
    <Tappable
      onPress={() => { haptic.tap(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      scaleTo={0.94}
      style={{ flex: 1, minHeight: MIN_TAP + space.m, borderRadius: radius.m, ...smooth, paddingVertical: space.s, alignItems: 'center', justifyContent: 'center', gap: space.xs, backgroundColor: on ? c.accentFill : 'transparent' }}
    >
      <Icon name={icon} size={18} color={on ? c.accentInk : c.textSecondary} />
      <Text numberOfLines={1} style={{ ...type.caption, color: on ? c.accentInk : c.textSecondary }}>{label}</Text>
    </Tappable>
  );
}
