import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, LayoutAnimation, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { useGhost, useStill } from './Ghost';
import { Text } from './kit';
import Reanimated, { Easing as ReEasing, LayoutAnimationConfig, LinearTransition, withTiming, type EntryAnimationsValues, type ExitAnimationsValues, type LayoutAnimation as LayoutAnimationSpec } from 'react-native-reanimated';

/**
 * Motion, kept short and kept off for anyone who asked the system for less of it (Settings,
 * Accessibility, Motion, Reduce Motion): every animation here collapses to an instant change.
 */

export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((on) => { if (alive) setReduce(on); }).catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => { alive = false; sub.remove(); };
  }, []);
  return reduce;
}

/**
 * Call with how many items a list shows. When the count drops, the next layout fades the
 * removed item out and slides what's below up into its place, instead of the list jumping. It
 * runs during render so it is queued before the commit that removes the item; a count that grows
 * is left to the item's own Reveal.
 */
export function useLeaveAnimation(count: number): void {
  const reduce = useReduceMotion();
  const last = useRef(count);
  if (count < last.current && !reduce) {
    LayoutAnimation.configureNext(LayoutAnimation.create(240, LayoutAnimation.Types.easeInEaseOut, LayoutAnimation.Properties.opacity));
  }
  last.current = count;
}

/**
 * A number whose changed digits roll to the new value, as iOS's own counts do: down when it
 * drops (the new digit comes in from above), up when it grows. Only the digits that differ move,
 * so 299 to 298 rolls the last digit and nothing else, and a jump of 24 is one roll rather than
 * 24 ticks. The first value is shown as it is.
 *
 * Reanimated's layout animations run it on the UI thread, so a busy JS thread (just after an
 * answer, while the deck list recounts) can't make it stutter. That was the trouble with the
 * counter this replaced, which redrew the text from JS every frame.
 */
export function RollingNumber({ value, style }: { value: number; style?: StyleProp<TextStyle> }) {
  const reduce = useReduceMotion();
  const target = Math.round(value);
  const [shown, setShown] = useState({ n: target, down: false });
  // A change renders twice: first with the old digits and the new direction, then with the new
  // digits. A view that leaves animates with the `exiting` it last rendered with, so the old
  // digits have to learn which way to roll before they're removed.
  const down = target === shown.n ? shown.down : target < shown.n;
  useEffect(() => {
    if (target !== shown.n) setShown({ n: target, down: target < shown.n });
  }, [target, shown.n]);
  // In a skeleton it's one gray bar, not one a digit.
  const ghost = useGhost();
  if (ghost) return <Text style={style}>{shown.n.toLocaleString()}</Text>;
  const chars = [...shown.n.toLocaleString()];
  return (
    <View accessible accessibilityRole="text" accessibilityLabel={target.toLocaleString()} style={{ flexDirection: 'row', overflow: 'hidden' }}>
      <LayoutAnimationConfig skipEntering>
        {chars.map((ch, i) => (
          // Keyed by place from the right, so the units stay the units when the number gains a digit.
          <Reanimated.View
            key={`${chars.length - 1 - i}:${ch}`}
            entering={reduce ? undefined : down ? IN_FROM_ABOVE : IN_FROM_BELOW}
            exiting={reduce ? undefined : down ? OUT_DOWNWARD : OUT_UPWARD}
            layout={reduce ? undefined : SHIFT}
          >
            <Text style={style}>{ch}</Text>
          </Reanimated.View>
        ))}
      </LayoutAnimationConfig>
    </View>
  );
}

const ROLL_MS = 340;
/** How far a digit travels, as a share of its own height: short of a full line, so it fades rather than slides out of sight. */
const ROLL_TRAVEL = 0.7;
const rollIn = (fromAbove: boolean) => (values: EntryAnimationsValues): LayoutAnimationSpec => {
  'worklet';
  return {
    initialValues: { opacity: 0, transform: [{ translateY: (fromAbove ? -1 : 1) * ROLL_TRAVEL * values.targetHeight }] },
    animations: {
      opacity: withTiming(1, { duration: ROLL_MS * 0.6, easing: ReEasing.out(ReEasing.quad) }),
      transform: [{ translateY: withTiming(0, { duration: ROLL_MS, easing: ReEasing.out(ReEasing.cubic) }) }],
    },
  };
};
const rollOut = (downward: boolean) => (values: ExitAnimationsValues): LayoutAnimationSpec => {
  'worklet';
  return {
    initialValues: { opacity: 1, transform: [{ translateY: 0 }] },
    animations: {
      opacity: withTiming(0, { duration: ROLL_MS * 0.6, easing: ReEasing.in(ReEasing.quad) }),
      transform: [{ translateY: withTiming((downward ? 1 : -1) * ROLL_TRAVEL * values.currentHeight, { duration: ROLL_MS * 0.8, easing: ReEasing.in(ReEasing.quad) }) }],
    },
  };
};
const IN_FROM_ABOVE = rollIn(true);
const IN_FROM_BELOW = rollIn(false);
const OUT_DOWNWARD = rollOut(true);
const OUT_UPWARD = rollOut(false);
/** The digits that stay slide over when the number gains or loses one (99 to 100). */
const SHIFT = LinearTransition.duration(ROLL_MS).easing(ReEasing.out(ReEasing.cubic));

/**
 * Fades `v` from 0 to 1 on the native driver and then pins it at 1. A native-driven fade that is
 * interrupted (the keyboard's layout animation landing as a field remounts for the next drill
 * question) can stay at its first frame, which left a card's whole face invisible. The timer sets
 * the end state whether or not the animation reported finishing.
 */
function fadeInTo(v: Animated.Value, config: { duration: number; delay: number; easing?: (t: number) => number }): () => void {
  Animated.timing(v, { toValue: 1, useNativeDriver: true, ...config }).start();
  const timer = setTimeout(() => v.setValue(1), config.delay + config.duration + 400);
  return () => clearTimeout(timer);
}

/** Fades its content in, rising a few points (or falling, with a `rise` below 0), when it first appears. Key it to replay. */
export function Reveal({ children, style, rise = 8, delay = 0, duration = 240, easing = Easing.out(Easing.cubic) }: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  rise?: number;
  delay?: number;
  /** How long the fade takes (ms). */
  duration?: number;
  easing?: (t: number) => number;
}) {
  const reduce = useReduceMotion();
  const still = useStill();
  const v = useRef(new Animated.Value(still ? 1 : 0)).current;
  useEffect(() => (still ? undefined : fadeInTo(v, { duration: reduce ? 0 : duration, delay: reduce ? 0 : delay, easing })), [reduce]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [rise, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

/** Springs in from smaller (`from`, a share of full size), once `ready`: a popover drawn where the finger was, or a check mark landing. */
export function Pop({ ready = true, children, style, from = 0.92, bounciness = 4, delay = 0 }: {
  ready?: boolean; children: React.ReactNode; style?: StyleProp<ViewStyle>; from?: number; bounciness?: number; delay?: number;
}) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!ready) return;
    if (reduce) { v.setValue(1); return; }
    Animated.spring(v, { toValue: 1, speed: 22, bounciness, delay, useNativeDriver: true }).start();
  }, [ready, reduce]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Animated.View style={[style, { opacity: v.interpolate({ inputRange: [0, 0.6], outputRange: [0, 1], extrapolate: 'clamp' }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [from, 1] }) }] }]}>
      {children}
    </Animated.View>
  );
}

/** Fades in when it first appears, in place (no rise). For a highlight that comes and goes. */
export function FadeIn({ children, style, duration = 140, delay = 0 }: { children?: React.ReactNode; style?: StyleProp<ViewStyle>; duration?: number; delay?: number }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => fadeInTo(v, { duration: reduce ? 0 : duration, delay: reduce ? 0 : delay }), [reduce]); // eslint-disable-line react-hooks/exhaustive-deps
  return <Animated.View pointerEvents="none" style={[style, { opacity: v }]}>{children}</Animated.View>;
}

/**
 * Fades its content out and shrinks it to nothing after `delay`, so what's below moves up into the
 * space (a row that has served its purpose). The height is animated, not just the opacity, so the
 * box around it shrinks with it; that needs the JS driver. Draws nothing once finished. Give the
 * content its own bottom padding rather than a parent gap, so no space is left behind.
 */
export function Collapse({ children, delay = 0, duration = 220 }: { children: React.ReactNode; delay?: number; duration?: number }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(1)).current;
  const [h, setH] = useState<number | null>(null);
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (reduce) { setGone(true); return undefined; }
    if (h === null) return undefined;
    const run = Animated.timing(v, { toValue: 0, duration, delay, easing: Easing.out(Easing.cubic), useNativeDriver: false });
    run.start(({ finished }) => { if (finished) setGone(true); });
    return () => run.stop();
  }, [h === null, reduce]); // eslint-disable-line react-hooks/exhaustive-deps
  if (gone) return null;
  return (
    <Animated.View
      // The natural height is measured once, before anything shrinks.
      onLayout={h === null ? (e) => setH(e.nativeEvent.layout.height) : undefined}
      style={h === null ? undefined : { height: v.interpolate({ inputRange: [0, 1], outputRange: [0, h] }), opacity: v, overflow: 'hidden' }}
    >
      {children}
    </Animated.View>
  );
}

/** A bar or block that grows from its baseline (scaleY) when it first appears; `delay` staggers a row of them. */
export function Grow({ children, style, delay = 0 }: { children?: React.ReactNode; style?: StyleProp<ViewStyle>; delay?: number }) {
  const reduce = useReduceMotion();
  const still = useStill();
  const v = useRef(new Animated.Value(reduce || still ? 1 : 0)).current;
  useEffect(() => {
    if (reduce || still) return;
    Animated.timing(v, { toValue: 1, duration: 380, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [reduce]); // eslint-disable-line react-hooks/exhaustive-deps
  // Anchored at the bottom with transformOrigin, not a translateY worked out from a measured height:
  // setting that height re-rendered the view with a new interpolation, which detached the animated
  // value and stopped the native animation partway, leaving the bar floating above its baseline.
  return (
    <Animated.View
      style={[style, { transformOrigin: 'bottom', transform: [{ scaleY: v }] }]}
    >
      {children}
    </Animated.View>
  );
}
