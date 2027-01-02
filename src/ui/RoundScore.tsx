import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import Reanimated, { Easing, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';
import { haptic } from './haptics';
import { Text } from './kit';
import { useReduceMotion } from './motion';
import { space, type, useTheme } from './theme';

const AnimatedCircle = Reanimated.createAnimatedComponent(Circle);

/** How long the ring takes to fill, and the number to count up with it. */
const FILL_MS = 900;
const FILL_CURVE = [0.2, 0.7, 0.2, 1] as const;
const fillEasing = Easing.bezier(...FILL_CURVE);
const fillAt = Easing.bezierFn(...FILL_CURVE);

/**
 * How a finished round went, the same wherever a round ends (a drill, a quiz, Read & Listen's line
 * drill and text check, a Practice tool, a cram): "Round done", then a ring filled in the accent for
 * the share right with the number in the middle, and `what` under it ("right the first time"),
 * which also finishes the spoken label. `title` is for one that isn't over (Situations, paused for feedback).
 *
 * As it appears the ring fills from empty and the number counts up with it, and a success haptic
 * lands as they stop. With Reduce Motion the ring and the number are drawn full at once, with the
 * haptic.
 */
export function RoundScore({ right, asked, what, title = 'Round done' }: { right: number; asked: number; what: string; title?: string }) {
  const c = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: space.m }}>
      <Text accessibilityRole="header" style={{ ...type.title, color: c.text, textAlign: 'center' }}>{title}</Text>
      <RoundRing right={right} asked={asked} what={what} />
      <Text style={{ ...type.body, color: c.text, textAlign: 'center' }}>{what}</Text>
    </View>
  );
}

function RoundRing({ right, asked, what }: { right: number; asked: number; what: string }) {
  const c = useTheme();
  const reduce = useReduceMotion();
  const size = 150;
  const r = 64;
  const circumference = 2 * Math.PI * r;
  const share = asked ? right / asked : 0;
  // 0 to 1 of the way to the score: the ring's arc on the UI thread, the number from JS as it passes each whole one.
  const progress = useSharedValue(0);
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (reduce) {
      progress.value = 1;
      setShown(right);
      haptic.success();
      return;
    }
    progress.value = 0;
    setShown(0);
    progress.value = withTiming(1, { duration: FILL_MS, easing: fillEasing }, (finished) => {
      if (finished) scheduleOnRN(haptic.success);
    });
    // The count follows the same curve as the ring, set only when the whole number changes.
    const start = Date.now();
    let last = 0;
    let frame = 0;
    const step = () => {
      const t = Math.min(1, (Date.now() - start) / FILL_MS);
      const n = Math.round(right * fillAt(t));
      if (n !== last) { last = n; setShown(n); }
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [right, asked, reduce]); // eslint-disable-line react-hooks/exhaustive-deps
  const arc = useAnimatedProps(() => ({ strokeDashoffset: circumference * (1 - share * progress.value) }));
  return (
    <View accessible accessibilityLabel={`${right} of ${asked} ${what}`} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} viewBox="0 0 150 150" style={{ position: 'absolute' }}>
        <Circle cx={75} cy={75} r={r} stroke={c.fill} strokeWidth={10} fill="none" />
        {share > 0 ? (
          <AnimatedCircle
            cx={75} cy={75} r={r} stroke={c.accent} strokeWidth={10} strokeLinecap="round" fill="none"
            strokeDasharray={`${circumference} ${circumference}`}
            animatedProps={arc}
            transform="rotate(-90 75 75)"
          />
        ) : null}
      </Svg>
      <Text maxFontSizeMultiplier={1.3} style={{ ...type.largeTitle, fontSize: 52, lineHeight: 58, color: c.text, fontVariant: ['tabular-nums'] }}>{shown}</Text>
      <Text maxFontSizeMultiplier={1.3} style={{ ...type.subhead, color: c.textSecondary }}>{`of ${asked}`}</Text>
    </View>
  );
}
