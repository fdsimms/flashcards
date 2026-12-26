import { useAudioPlayer } from 'expo-audio';
import React, { useEffect } from 'react';
import { ScrollView, View } from 'react-native';
import Reanimated, { Easing, useAnimatedProps, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { dayLabel, TALK_DAYS, TALK_SECONDS, type TalkCompared, type TalkNow } from '../../reader/talk';
import { talkSound } from '../../reader/talkStorage';
import { useUnread } from '../Ghost';
import { Button, Card, Help, Meter, Text } from '../kit';
import { startIdleSession } from '../listeningAudio';
import { useReduceMotion } from '../motion';
import { CardSurface } from '../SwipeCard';
import { radius, readable, space, type, useTheme } from '../theme';
import { useOutputWake } from '../useOutputWake';
import { useSoundingButton, useTrackedPlayer, playTracked } from '../useSoundingButton';
import { WorkingMark } from '../WorkingMark';
import { WAVE_BARS } from './useTalkMic';

/** The card a talk is on, before, during and after it: its words scroll on it, in the middle while they fit. */
export function TalkCard({ children }: { children: React.ReactNode }) {
  return (
    <CardSurface>
      <ScrollView contentContainerStyle={{ ...readable, flexGrow: 1, justifyContent: 'center', padding: space.xl, gap: space.xl }}>{children}</ScrollView>
    </CardSurface>
  );
}

/** Which day it is over the topic, with the days as a bar in three parts. */
export function TalkTop({ now }: { now: TalkNow }) {
  const c = useTheme();
  const { day } = now;
  const unread = useUnread();
  return (
    <View style={{ gap: space.m }}>
      <View style={{ alignItems: 'center', gap: space.xs }}>
        <Text style={{ ...type.overline, color: c.textSecondary }}>{dayLabel(day)}</Text>
        <Text accessibilityRole="header" style={{ ...type.largeTitle, color: c.text, textAlign: 'center' }}>{now.topic.title}</Text>
      </View>
      {day === 'again' ? null : (
        <View accessibilityElementsHidden style={{ flexDirection: 'row', gap: space.xs, alignSelf: 'center', width: 132 }}>
          {Array.from({ length: TALK_DAYS }, (_, i) => <View key={i} style={{ flex: 1, height: 6, borderRadius: radius.pill, backgroundColor: i < day && !unread ? c.accent : c.fill }} />)}
        </View>
      )}
    </View>
  );
}

/** Ideas for what to say. */
export function TalkQuestions({ questions }: { questions: readonly string[] }) {
  const c = useTheme();
  return (
    <View style={{ gap: space.xs, alignItems: 'center' }}>
      {questions.map((q) => <Text key={q} style={{ ...type.body, color: c.textSecondary, textAlign: 'center' }}>{q}</Text>)}
    </View>
  );
}

/** A talk the server hasn't been through yet: being checked now, or why it wasn't, with Try again. */
export function TalkChecking({ what, checking, failed, onRetry }: { what: string; checking: boolean; failed: string | null; onRetry: () => void }) {
  const c = useTheme();
  if (checking) {
    return (
      <View accessible accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.s }}>
        <WorkingMark color={c.textSecondary} />
        <Text style={{ ...type.subhead, color: c.textSecondary }}>{what}</Text>
      </View>
    );
  }
  return (
    <View style={{ gap: space.s }}>
      <Help>{failed ?? "This talk hasn't been checked yet."}</Help>
      <Button variant="secondary" label="Try again" onPress={onRetry} />
    </View>
  );
}

const AnimatedCircle = Reanimated.createAnimatedComponent(Circle);
const RING = 168;
const RADIUS = 74;
const AROUND = 2 * Math.PI * RADIUS;

/** The minute as a ring that empties, with the time left in the middle. With Reduce Motion it steps down with each second. */
export function TalkClock({ left, running }: { left: number; running: boolean }) {
  const c = useTheme();
  const reduce = useReduceMotion();
  const share = useSharedValue(1);
  useEffect(() => {
    if (running && !reduce) share.value = withTiming(0, { duration: TALK_SECONDS * 1000, easing: Easing.linear });
  }, [running, reduce, share]);
  useEffect(() => { if (reduce) share.value = left / TALK_SECONDS; }, [reduce, left, share]);
  const arc = useAnimatedProps(() => ({ strokeDashoffset: AROUND * (1 - share.value) }));
  return (
    <View accessible accessibilityRole="timer" accessibilityLabel={`${left} seconds left`} style={{ width: RING, height: RING, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={RING} height={RING} style={{ position: 'absolute' }}>
        <Circle cx={RING / 2} cy={RING / 2} r={RADIUS} stroke={c.fill} strokeWidth={10} fill="none" />
        <AnimatedCircle
          cx={RING / 2} cy={RING / 2} r={RADIUS} stroke={c.accent} strokeWidth={10} strokeLinecap="round" fill="none"
          strokeDasharray={`${AROUND} ${AROUND}`}
          animatedProps={arc}
          transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
        />
      </Svg>
      <Text maxFontSizeMultiplier={1.3} style={{ ...type.largeTitle, color: c.text, fontVariant: ['tabular-nums'] }}>{`${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}</Text>
      <Text maxFontSizeMultiplier={1.3} style={{ ...type.subhead, color: c.textSecondary }}>left</Text>
    </View>
  );
}

const WAVE_HEIGHT = 40;
const BAR_LEAST = 5;

/** The last second and a half of sound, so it's plain the microphone hears them. */
export function TalkWave({ levels }: { levels: SharedValue<number[]> }) {
  return (
    <View accessibilityElementsHidden style={{ height: WAVE_HEIGHT, flexDirection: 'row', gap: 5, alignItems: 'center', justifyContent: 'center' }}>
      {Array.from({ length: WAVE_BARS }, (_, i) => <WaveBar key={i} levels={levels} at={i} />)}
    </View>
  );
}

function WaveBar({ levels, at }: { levels: SharedValue<number[]>; at: number }) {
  const c = useTheme();
  const height = useAnimatedStyle(() => ({ height: BAR_LEAST + (levels.value[at] ?? 0) * (WAVE_HEIGHT - BAR_LEAST) }));
  return <Reanimated.View style={[{ width: 5, borderRadius: radius.pill, backgroundColor: c.accent }, height]} />;
}

/** A topic's days side by side: how fast, how many long pauses, and the first and last to hear. */
export function TalkComparison({ compared }: { compared: TalkCompared }) {
  const { rows, play } = compared;
  return (
    <Card style={{ gap: space.l }}>
      <TalkBars title="Words a minute" rows={rows.map((r) => ({ label: r.label, value: r.speed }))} />
      <TalkBars title="Pauses over 2 seconds" rows={rows.map((r) => ({ label: r.label, value: r.pauses }))} />
      {play.length ? <TalkPlays play={play} /> : null}
    </Card>
  );
}

function TalkBars({ title, rows }: { title: string; rows: { label: string; value?: number }[] }) {
  const c = useTheme();
  const most = Math.max(1, ...rows.map((r) => r.value ?? 0));
  return (
    <View style={{ gap: space.s + 2 }}>
      <Text accessibilityRole="header" style={{ ...type.headline, color: c.text }}>{title}</Text>
      {rows.map(({ label, value }) => (
        <View key={label} accessible accessibilityLabel={`${label}: ${value ?? 'not counted yet'}`} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
          <Text style={{ ...type.footnote, color: c.text, minWidth: 44 }}>{label}</Text>
          <Meter value={(value ?? 0) / most} color={c.accent} style={{ flex: 1, height: 10 }} />
          {/* A figure still being worked out keeps its place, so nothing moves when it comes. */}
          <Text style={{ ...type.subhead, fontWeight: '600', color: c.text, minWidth: 32, textAlign: 'right', fontVariant: ['tabular-nums'] }}>{value ?? ' '}</Text>
        </View>
      ))}
    </View>
  );
}

function TalkPlays({ play }: { play: TalkCompared['play'] }) {
  // One player, so the second recording takes over from the first.
  const player = useAudioPlayer(null, { keepAudioSessionActive: true });
  useTrackedPlayer(player);
  const wake = useOutputWake();
  const start = async (file: string) => {
    player.pause();
    // Bluetooth headphones that have been quiet lose the start of the next sound (useOutputWake).
    await wake();
    await startIdleSession();
    player.replace({ uri: talkSound(file).uri });
    playTracked(player);
  };
  return (
    <View style={{ flexDirection: 'row', gap: space.s }}>
      {play.map((p) => <PlayTalk key={p.file} label={p.label} onPlay={() => void start(p.file)} />)}
    </View>
  );
}

function PlayTalk({ label, onPlay }: { label: string; onPlay: () => void }) {
  const { playing, tap } = useSoundingButton();
  return <Button variant="secondary" size="small" style={{ flex: 1 }} icon={playing ? 'pause.fill' : 'play.fill'} label={label} accessibilityLabel={playing ? 'Pause' : `Play ${label}`} onPress={() => tap(onPlay)} />;
}
