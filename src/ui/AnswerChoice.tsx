import React, { useEffect, useRef } from 'react';
import { View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Reanimated, { Easing, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { answerLook, Icon, Tappable, Text, type AnswerState } from './kit';
import { useReduceMotion } from './motion';
import { space, type, useTheme } from './theme';

/**
 * Where one choice stands once the question has (or hasn't) been answered: the right one is
 * marked, the learner's wrong pick is marked, and the rest dim. `right` is whether this is the
 * answer, `picked` whether the learner chose it.
 */
export function answerStateOf(answered: boolean, right: boolean, picked: boolean): AnswerState {
  if (!answered) return 'open';
  if (right) return 'right';
  return picked ? 'wrong' : 'other';
}

/** How much a right pick grows before settling back. */
const POP = 1.04;
const POP_MS = 100;
/** A wrong pick's shake: each step's offset in points, 64 ms apart. */
const SHAKE = [-6, 6, -4, 3, 0];
const SHAKE_MS = 64;

/**
 * One answer to pick in a practice quiz, the same in every drill so moving between them doesn't
 * change the buttons' size or type. `row` is a full-width row (at least 56 high, the label first
 * and the mark at its end); `grid` is a tile for one word each (at least 64 high, the label
 * centered, larger), laid out by the caller.
 *
 * Its box is `answerLook`'s. Once answered, the right choice turns green with a check, a wrong
 * pick red with an x, and the rest dim. The pick itself moves: a right one grows a little and
 * settles, a wrong one shakes, and with Reduce Motion only the colors change. The haptic is the
 * caller's (`haptic.right` / `haptic.wrong`), since a typed answer gives the same one.
 *
 * `label` is drawn in the layout's type; `children` replaces it for a choice that is more than one
 * line (a word over its romanization) or not text at all (a tone's contour). `lead` sits before
 * it (a colored dot) and `trail` after the mark (a play button).
 */
export function AnswerChoice({ state, onPress, layout = 'row', label, labelStyle, lang, accessibilityLabel, lead, children, trail, style }: {
  state: AnswerState;
  onPress: () => void;
  layout?: 'row' | 'grid';
  label?: string;
  /** In place of the layout's own type: Thai's taller line, or a smaller grid label for longer words. */
  labelStyle?: TextStyle;
  /** The label's speech tag, so VoiceOver reads it in its language and it draws in that language's font. */
  lang?: string;
  /** What VoiceOver reads before ", right" or ", your pick, wrong". Defaults to `label`. */
  accessibilityLabel?: string;
  /** Before the label: a class's colored dot. */
  lead?: React.ReactNode;
  children?: React.ReactNode;
  trail?: React.ReactNode;
  /** The outer box's place in its row (`flex: 1`, a `flexBasis`). */
  style?: StyleProp<ViewStyle>;
}) {
  const c = useTheme();
  const reduce = useReduceMotion();
  const grid = layout === 'grid';
  // A narrow tile whose face isn't a label (a tone's contour over its name): its content stacks and
  // the mark sits in the corner, so five fit across a phone.
  const tile = grid && label === undefined;
  // Only the choice tapped moves: the right answer shown after a wrong pick just turns green.
  const tapped = useRef(false);
  const scale = useSharedValue(1);
  const shift = useSharedValue(0);
  const last = useRef(state);
  useEffect(() => {
    const was = last.current;
    last.current = state;
    if (state === 'open') { tapped.current = false; return; }
    if (was !== 'open' || !tapped.current) return;
    tapped.current = false;
    if (reduce) return;
    if (state === 'right') {
      scale.value = withSequence(
        withTiming(POP, { duration: POP_MS, easing: Easing.out(Easing.quad) }),
        withTiming(1, { duration: POP_MS, easing: Easing.inOut(Easing.quad) }),
      );
    } else if (state === 'wrong') {
      shift.value = withSequence(...SHAKE.map((x) => withTiming(x, { duration: SHAKE_MS, easing: Easing.inOut(Easing.quad) })));
    }
  }, [state, reduce]); // eslint-disable-line react-hooks/exhaustive-deps
  const moving = useAnimatedStyle(() => ({ transform: [{ translateX: shift.value }, { scale: scale.value }] }));

  const markSize = tile ? 14 : grid ? 20 : 22;
  const icon = state === 'right'
    ? <Icon name="checkmark.circle.fill" size={markSize} color={c.countDue} />
    : state === 'wrong'
      ? <Icon name="xmark.circle.fill" size={markSize} color={c.danger} />
      : null;
  const mark = icon && tile ? <View style={{ position: 'absolute', top: space.xs, right: space.xs }}>{icon}</View> : icon;
  const said = accessibilityLabel ?? label ?? '';
  const text = label !== undefined
    ? (
      <Text
        accessibilityLanguage={lang}
        style={{ ...(grid ? { ...type.title, fontWeight: '600' } : type.headline), ...labelStyle, color: c.text, textAlign: grid ? 'center' : 'left', flexShrink: 1 }}
      >
        {label}
      </Text>
    )
    : null;
  return (
    <Reanimated.View style={[style, moving]}>
      <Tappable
        onPress={() => { tapped.current = true; onPress(); }}
        disabled={state !== 'open'}
        accessibilityRole="button"
        accessibilityLabel={`${said}${state === 'right' ? ', right' : state === 'wrong' ? ', your pick, wrong' : ''}`}
        accessibilityState={{ disabled: state !== 'open' }}
        scaleTo={0.98}
        restOpacity={state === 'other' ? 0.6 : 1}
        style={{
          flexGrow: 1, flexDirection: tile ? 'column' : 'row', alignItems: 'center', gap: tile ? 2 : grid ? space.s : space.m,
          justifyContent: grid ? 'center' : 'flex-start',
          minHeight: grid ? 64 : 56,
          paddingHorizontal: tile ? space.xs : grid ? space.s : space.l, paddingVertical: grid ? space.m : space.s,
          ...answerLook(c, state),
        }}
      >
        {lead}
        {grid ? <>{text}{children}</> : <View style={{ flex: 1 }}>{text}{children}</View>}
        {mark}
        {trail}
      </Tappable>
    </Reanimated.View>
  );
}
