import React, { useEffect, useRef } from 'react';
import { View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Reanimated, { Easing, useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';
import { answerLook, Icon, Tappable, Text, type AnswerState } from './kit';
import { useReduceMotion } from './motion';
import { Backing, ledge } from './shapes';
import { buttonShape, LookContext, space, type, useLook, useTheme, type Look } from './theme';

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

/** Between two choices, down or across: wider on the table, where the upper one's thick bottom edge takes some of it. */
export const useChoiceGap = () => (useLook() === 'table' ? space.m : space.s);

/** How much a right pick grows before settling back. */
const POP = 1.04;
const POP_MS = 100;
/** A wrong pick's shake: each step's offset in points, 64 ms apart. */
const SHAKE = [-6, 6, -4, 3, 0];
const SHAKE_MS = 64;
/** The shake, for the shared value of a sideways offset. Also a pile's that a meaning was put on wrongly (tools/SortBoard.tsx). */
export const shaken = () => withSequence(...SHAKE.map((x) => withTiming(x, { duration: SHAKE_MS, easing: Easing.inOut(Easing.quad) })));

/**
 * One answer to pick in a practice quiz, the same in every drill so moving between them doesn't
 * change the buttons' size or type. `row` is a full-width row (at least 56 high, the label first
 * and the mark at its end); `grid` is a tile for one word each (at least 64 high, the label
 * centered, larger), laid out by the caller.
 *
 * Its box is `answerLook`'s, or on the table a card of its own, thick like the buttons under it. Once
 * answered, the right choice turns green with a check, a wrong pick red with an x, and the rest dim. The
 * pick itself moves: a right one grows a little and settles, a wrong one shakes, and with Reduce Motion
 * only the colors change. The haptic is the caller's (`haptic.right` / `haptic.wrong`), since a typed
 * answer gives the same one.
 *
 * `label` is drawn in the layout's type; `children` replaces it for a choice that is more than one
 * line (a word over its romanization) or not text at all (a tone's contour). `lead` sits before
 * it (a colored dot) and `trail` after the mark (a play button). On the table a marked choice is a solid
 * green or red with everything on it in white, so what's in it takes its colors from its own `useTheme`
 * (`ChoiceLine` for a line of text), never from the screen's.
 */
export function AnswerChoice({ state, onPress, layout = 'row', label, labelStyle, lang, accessibilityLabel, lead, children, trail, solid, style }: {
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
  /** Marked in solid green or red on paper too, as on the table: choices that lie on the question's own card (a weekly test). */
  solid?: boolean;
  /** The outer box's place in its row (`flex: 1`, a `flexBasis`). */
  style?: StyleProp<ViewStyle>;
}) {
  const c = useTheme();
  const look = useLook();
  const onTable = look === 'table';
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
      shift.value = shaken();
    }
  }, [state, reduce]); // eslint-disable-line react-hooks/exhaustive-deps
  const moving = useAnimatedStyle(() => ({ transform: [{ translateX: shift.value }, { scale: scale.value }] }));

  const said = accessibilityLabel ?? label ?? '';
  const marked = state === 'right' || state === 'wrong';
  const fill = state === 'right' ? c.good : c.again;
  const box = !onTable ? { ...answerLook(c, state), ...(solid && marked ? { backgroundColor: fill, borderColor: fill } : null) }
    : buttonShape(c);
  const edge = state === 'right' ? c.cards?.goodEdge : state === 'wrong' ? c.cards?.againEdge : c.cards?.edge;
  // What's in it is on paper until it's marked. One provider whatever the state, so marking a choice doesn't mount its contents again.
  const inside: Look = marked && (onTable || solid) ? 'marked' : onTable ? 'paper' : look;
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
          ...box,
        }}
      >
        {onTable ? <Backing round={buttonShape(c).borderRadius} color={marked ? fill : c.surface} edges={ledge(edge)} /> : null}
        <LookContext.Provider value={inside}>
          {lead}
          {grid ? <><Label grid lang={lang} style={labelStyle}>{label}</Label>{children}</> : <View style={{ flex: 1 }}><Label lang={lang} style={labelStyle}>{label}</Label>{children}</View>}
          <Mark state={state} grid={grid} tile={tile} />
          {trail}
        </LookContext.Provider>
      </Tappable>
    </Reanimated.View>
  );
}

/** The choice's label, in its layout's type. */
function Label({ grid = false, lang, style, children }: { grid?: boolean; lang?: string; style?: TextStyle; children?: string }) {
  const c = useTheme();
  if (children === undefined) return null;
  return (
    <Text accessibilityLanguage={lang} style={{ ...(grid ? { ...type.title, fontWeight: '600' } : type.headline), ...style, color: c.text, textAlign: grid ? 'center' : 'left', flexShrink: 1 }}>
      {children}
    </Text>
  );
}

/** The check or the x on a marked choice. On the solid green and red it's a bare white mark, since a filled circle there is a white disc. */
function Mark({ state, grid, tile }: { state: AnswerState; grid: boolean; tile: boolean }) {
  const c = useTheme();
  const solid = useLook() === 'marked';
  if (state !== 'right' && state !== 'wrong') return null;
  const size = tile ? 14 : grid ? 20 : 22;
  const icon = solid
    ? <Icon name={state === 'right' ? 'checkmark' : 'xmark'} size={size - 3} color={c.text} weight="bold" />
    : <Icon name={state === 'right' ? 'checkmark.circle.fill' : 'xmark.circle.fill'} size={size} color={state === 'right' ? c.countDue : c.danger} />;
  return tile ? <View style={{ position: 'absolute', top: space.xs, right: space.xs }}>{icon}</View> : icon;
}

/** A line under a choice's label, or a tile's name: a romanization, a meaning, a hint. `strong` for the one that matters once it's marked. */
export function ChoiceLine({ lang, strong = false, style, children, ...rest }: Omit<React.ComponentProps<typeof Text>, 'style'> & { lang?: string; strong?: boolean; style?: TextStyle }) {
  const c = useTheme();
  return <Text {...rest} accessibilityLanguage={lang} style={{ ...type.footnote, ...style, color: strong ? c.text : c.textSecondary }}>{children}</Text>;
}
