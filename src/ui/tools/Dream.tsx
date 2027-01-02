import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { CLOUD_SHAPE, CLOUD_SVG, CLOUDS, DREAM_BACK, DREAM_FADE, DREAM_IN, DREAM_VEIL, dreamAt, type Cloud } from '../../reader/picture/dream';
import { useReduceMotion } from '../motion';
import { Layer } from './PictureView';

/**
 * Two pictures in one place, the way from one to the other through a dream (src/reader/picture/dream.ts) when `away` changes. `children` draws
 * the one that's showing, `tall` says how high each is. A tap skips it, and with Reduce Motion on it only fades.
 */
export function Dream({ away, wide, tall, children }: { away: boolean; wide: number; tall: (away: boolean) => number; children: (away: boolean) => React.ReactNode }) {
  const reduce = useReduceMotion();
  const [shown, setShown] = useState(away);
  const [dreaming, setDreaming] = useState(false);
  const t = useSharedValue(1);
  const wanted = useRef(away);
  const over = () => { setShown(wanted.current); setDreaming(false); };
  const swap = () => setShown(wanted.current);
  useEffect(() => {
    if (wanted.current === away) return undefined;
    wanted.current = away;
    setDreaming(true);
    const ms = reduce ? DREAM_FADE : away ? DREAM_IN : DREAM_BACK;
    t.value = 0;
    t.value = withTiming(1, { duration: ms, easing: Easing.linear });
    // However the animation fares, the picture that's wanted ends up showing.
    const timer = setTimeout(over, ms + 60);
    return () => clearTimeout(timer);
  }, [away]); // eslint-disable-line react-hooks/exhaustive-deps
  useAnimatedReaction(() => t.value >= 0.5 && t.value < 1, (past, was) => { if (past && !was) scheduleOnRN(swap); });
  const skip = () => { t.value = 1; over(); };
  const still = tall(shown), from = tall(!away), to = tall(away);
  // The pictures aren't the same height, so the lines under them move up or down along with it.
  const room = useAnimatedStyle(() => ({ height: dreaming ? from + (to - from) * t.value : still }), [dreaming, from, to, still]);
  const picture = useAnimatedStyle(() => {
    const { wave, skew, turn } = dreamAt(dreaming && !reduce ? t.value : 1);
    return { transform: [{ scale: 1 + wave * 0.16 }, { skewX: `${skew}deg` }, { rotate: `${turn}deg` }] };
  }, [dreaming, reduce]);
  const veil = useAnimatedStyle(() => ({ opacity: !dreaming ? 0 : reduce ? 1 - Math.abs(2 * t.value - 1) : dreamAt(t.value).veil }), [dreaming, reduce]);
  return (
    <Animated.View style={[{ overflow: 'hidden' }, room]}>
      <Animated.View style={[{ transformOrigin: '50% 30%' }, picture]}>{children(shown)}</Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: DREAM_VEIL }, veil]} />
      {dreaming && !reduce ? <View pointerEvents="none" style={StyleSheet.absoluteFill}>{CLOUDS.map((c, i) => <Drifting key={i} cloud={c} t={t} wide={wide} from={from} to={to} />)}</View> : null}
      {dreaming ? <Pressable onPress={skip} accessibilityRole="button" accessibilityLabel="Skip" style={StyleSheet.absoluteFill} /> : null}
    </Animated.View>
  );
}

function Drifting({ cloud, t, wide, from, to }: { cloud: Cloud; t: SharedValue<number>; wide: number; from: number; to: number }) {
  const w = wide * cloud.size, [x0, y0] = cloud.from, [x1, y1] = cloud.to;
  const at = useAnimatedStyle(() => {
    const { cover } = dreamAt(t.value), h = from + (to - from) * t.value;
    return { transform: [{ translateX: (x0 + (x1 - x0) * cover) * wide - w / 2 }, { translateY: (y0 + (y1 - y0) * cover) * h - w * (1 / 3 - 0.1) }] };
  }, [wide, w, from, to]);
  return <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: w, height: w * CLOUD_SHAPE }, at]}><Layer xml={CLOUD_SVG} /></Animated.View>;
}
