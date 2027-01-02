import { useAudioPlayerStatus, type AudioPlayer } from 'expo-audio';
import { useIsFocused, useRouter } from 'expo-router';
import type { SFSymbol } from 'expo-symbols';
import React, { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import type { GlossLanguage } from '../../reader/api';
import { itemDetail, keyOf, languageOf, titleOf } from '../../reader/audioQueue';
import { glossInfo } from '../../reader/languages';
import { clock, SKIP_SECONDS } from '../../reader/lessons';
import { NORMAL_RATE, SLOW_RATE } from '../../reader/playbackRate';
import { rateLabel } from '../../reader/prefs';
import { haptic } from '../haptics';
import { Button, ErrorNote, Help, Icon, Screen, Tappable, Text } from '../kit';
import { OnPaper } from '../look';
import { footerGap, hairline, LEDGE, MIN_TAP, radius, readable, smooth, space, type, useTheme } from '../theme';
import { useAudioQueue } from '../useAudioQueue';
import { useReaderPlayerHost } from '../useReaderPlayer';
import { EPISODE_BACK_SECONDS, EPISODE_FORWARD_SECONDS } from '../../reader/podcasts';
import { LessonScrubber } from './LessonScrubber';
import { useEpisodeReadAlong } from './useEpisodeReadAlong';
import { LineScrubber } from './LineScrubber';
import type { ReaderSource } from './Reader';
import { PlayCircle } from '../PlayCircle';
import { placeOf } from '../../reader/episodePlaces';
import { useEpisodePlaces } from './useEpisodePlaces';
import { NowPlayingCover } from './NowPlayingCover';
import { PlayerExtras, PlayerToggle } from './PlayerExtras';
import { RoundButton } from './RoundButton';
import { SpeedMenu } from './SpeedMenu';
import { PODCAST_RATES } from '../../reader/playbackRate';

/**
 * Now Playing, opened from the tab bar's player: what Up Next is playing (useAudioQueue.ts), as a book on the table
 * (NowPlayingCover) with the line playing on a card under it, then the controls, with
 * the previous and next item on the outside, the previous and next line (or 15 seconds back and
 * forward in a lesson) on the inside, and Play in the middle. Under them: the speed (Normal or Slow,
 * for a text in a language that offers Slow), a sleep timer, repeat (off, the whole queue, this
 * one), and Up Next, where items are removed (swipe, or Clear), as in other players. A text opens in the reader and a
 * lesson on its own screen from here, which take the player over as they always have.
 *
 * A podcast episode ("Playing an episode") shows its show's artwork and name, skips back 15 and forward
 * 30 seconds, and has a speed button opening a menu of speeds (SpeedMenu). An episode with its transcript opens Watch in this sheet's place (useOpenPlayer goes there
 * straight); for any other, Read along opens its show's list at that episode, with its check. Its label and the line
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
  // The same on a lesson's or an episode's, in seconds.
  const [scrubAt, setScrubAt] = useState<number | null>(null);
  const readAlong = useEpisodeReadAlong(now?.kind === 'episode' ? now : null);
  // Emptied (a removal elsewhere, or Clear): nothing to show, so the sheet closes.
  useEffect(() => { if (!now && router.canGoBack()) router.back(); }, [now]); // eslint-disable-line react-hooks/exhaustive-deps
  // An episode that has its transcript plays on Watch, so this sheet gives way to it, however it was reached.
  const watch = readAlong.watch;
  const focused = useIsFocused();
  useEffect(() => {
    // Waits while Up Next is over this sheet, which `back` would close instead.
    if (watch === null || !focused) return;
    router.back();
    router.push({ pathname: '/watch', params: { text: String(watch) } });
  }, [watch, focused]); // eslint-disable-line react-hooks/exhaustive-deps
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
      // The show at this episode, where the check or the price is (a prepared one is on Watch already).
      router.push({ pathname: '/show', params: { feed: now.feed, guid: now.guid, language: now.language, at: String(Math.round(from)) } });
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

  const control = (icon: SFSymbol, label: string, onPress: () => void, disabled = false) => (
    <RoundButton icon={icon} iconSize={icon.startsWith('go') ? 24 : 18} label={label} disabled={disabled} onPress={tap(onPress)} />
  );
  const time = { ...type.footnote, fontWeight: '600', color: c.text, fontVariant: ['tabular-nums'] } as const;
  const hint = lesson ? 'Opens the lesson' : episode ? 'Opens Read along' : 'Opens the text in Read';

  return (
    <Screen title="Now Playing" largeTitle={false}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: space.xl, paddingTop: space.l, paddingBottom: space.xxl, gap: space.l }}>
        {now.kind === 'text' ? (
          // The title is on the cover, so the cover is what opens it.
          <Tappable onPress={tap(open)} accessibilityRole="button" accessibilityLabel={[now.title, now.series ? `Episode ${now.series.episode}` : null, now.series?.name ?? glossInfo(language).name].filter(Boolean).join('. ')} accessibilityHint={hint} scaleTo={0.98} style={{ alignSelf: 'center' }}>
            <NowPlayingCover item={now} />
          </Tappable>
        ) : (
          <>
            <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ alignSelf: 'center' }}><NowPlayingCover item={now} /></View>
            <Tappable onPress={tap(open)} accessibilityRole="button" accessibilityHint={hint} scaleTo={0.98} style={{ gap: space.xs, alignItems: 'center' }}>
              <Text style={{ ...type.title, color: c.text, textAlign: 'center' }}>{titleOf(now)}</Text>
              {episode ? null : <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{`${glossInfo(language).name}\nAudio lesson`}</Text>}
            </Tappable>
          </>
        )}
        {episode ? (
          // The show's own page, as a tap on it in Listen opens: its episodes, this one among them.
          <Tappable onPress={tap(openShow)} accessibilityRole="link" accessibilityLabel={`${episode.show}, all episodes`} accessibilityHint="Opens the show's episodes" scaleTo={0.98} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', alignSelf: 'center', gap: space.xs, minHeight: MIN_TAP, marginTop: -space.m }}>
            <Text style={{ ...type.subhead, color: c.accentInk, textAlign: 'center', flexShrink: 1 }}>{episode.show}</Text>
            <Icon name="chevron.right" size={12} color={c.accentInk} weight="semibold" />
          </Tappable>
        ) : null}

        {queue.shown ? <OnPaper><ShownLine line={queue.shown} language={language} /></OnPaper> : null}

        {queue.problem ? <ErrorNote message={queue.problem} onRetry={queue.toggle} /> : null}

        <View>
          {queue.live && seconds !== null ? (
            <>
              <LessonScrubber player={host.player} fallbackDuration={seconds} onScrub={setScrubAt} onSeek={host.waits.moved} />
              <LessonTimes player={host.player} fallback={seconds} at={scrubAt} />
            </>
          ) : queue.line ? (
            <>
              <LineScrubber current={queue.line.n - 1} total={queue.line.of} onDrag={setScrubbing} onSeek={host.seekLine} />
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={time}>{`Line ${(scrubbing ?? queue.line.n - 1) + 1}`}</Text>
                <Text style={time}>{`of ${queue.line.of}`}</Text>
              </View>
            </>
          ) : (
            <Text style={{ ...type.footnote, color: c.textSecondary, textAlign: 'center' }}>{itemDetail(now)}</Text>
          )}
          {yourTurn ? <Text style={{ ...type.subhead, fontWeight: '600', color: c.accentInk, textAlign: 'center', paddingTop: space.s }}>Your turn</Text> : null}
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: LEDGE }}>
          {control('backward.end.fill', 'Previous item', queue.previous)}
          {episode
            ? control('gobackward.15', `Back ${EPISODE_BACK_SECONDS} seconds`, () => host.skip(-1), !queue.live)
            : lesson
            ? control('gobackward.15', `Back ${SKIP_SECONDS} seconds`, () => host.skip(-1), !queue.live)
            : control('chevron.left', 'Previous line', () => host.skip(-1), !queue.live)}
          <PlayCircle playing={queue.playing && !yourTurn} loading={queue.loading && !yourTurn} onPress={tap(queue.toggle)} accessibilityLabel={yourTurn ? 'Continue' : queue.playing || queue.loading ? 'Pause' : 'Play'} />
          {episode
            ? control('goforward.30', `Forward ${EPISODE_FORWARD_SECONDS} seconds`, () => host.skip(1), !queue.live)
            : lesson
            ? control('goforward.15', `Forward ${SKIP_SECONDS} seconds`, () => host.skip(1), !queue.live)
            : control('chevron.right', 'Next line', () => host.skip(1), !queue.live)}
          {control('forward.end.fill', 'Next item', queue.next, queue.queue.next.length === 0 && queue.queue.repeat !== 'all')}
        </View>

        <PlayerExtras>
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
            <SpeedMenu rate={queue.podcastRate} rates={PODCAST_RATES} onRate={queue.setPodcastRate} style={{ flex: 1 }}>
              <PlayerToggle
                icon="gauge.with.dots.needle.50percent"
                label={rateLabel(queue.podcastRate)}
                on={queue.podcastRate !== 1}
                accessibilityLabel={`Speed: ${rateLabel(queue.podcastRate)}`}
                onPress={() => undefined}
              />
            </SpeedMenu>
          ) : null}
        </PlayerExtras>

        <OnPaper><View style={{ gap: footerGap(c) }}>
          <Button label={lesson ? 'Open the lesson' : episode ? readAlong.label : 'Open in Read'} variant="secondary" disabled={episode ? readAlong.disabled : false} onPress={open} />
          {episode ? (
            <Button
              label={placeOf(places, episode.feed, episode.guid)?.finished ? 'Mark as Unplayed' : 'Mark as Played'}
              variant="secondary"
              onPress={() => queue.setPlayed(!placeOf(places, episode.feed, episode.guid)?.finished)}
            />
          ) : null}
        </View></OnPaper>
        {episode && readAlong.help ? <Help>{readAlong.help}</Help> : null}
        {now.kind === 'text' && now.from === 'shelf' ? <Help>Play a shelf text to the end and it counts as read.</Help> : null}
      </ScrollView>
    </Screen>
  );
}

/** The line playing, on a card, with its English. */
function ShownLine({ line, language }: { line: { text: string; english: string }; language: GlossLanguage }) {
  const c = useTheme();
  const { fontSize, lineHeight } = glossInfo(language);
  return (
    <View style={{ backgroundColor: c.bg, borderRadius: radius.xl, ...smooth, borderWidth: hairline, borderColor: c.cards?.edge ?? c.border, paddingVertical: space.m, paddingHorizontal: space.l, gap: space.xs }}>
      <Text style={{ fontSize, lineHeight: fontSize * lineHeight, color: c.text, textAlign: 'center' }}>{line.text}</Text>
      {line.english ? <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{line.english}</Text> : null}
    </View>
  );
}

/** Where a lesson or an episode is, and how much of it is left; `at` is the time under a finger on the scrubber. */
function LessonTimes({ player, fallback, at }: { player: AudioPlayer; fallback: number; at: number | null }) {
  const c = useTheme();
  const status = useAudioPlayerStatus(player);
  const duration = status.duration > 0 ? status.duration : fallback;
  const seconds = at ?? status.currentTime;
  const time = { ...type.footnote, fontWeight: '600', color: c.text, fontVariant: ['tabular-nums'] } as const;
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
      <Text style={time}>{clock(seconds)}</Text>
      <Text style={time}>{`-${clock(Math.max(0, duration - seconds))}`}</Text>
    </View>
  );
}
