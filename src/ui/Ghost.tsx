import React, { createContext, useContext, useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, PixelRatio, StyleSheet, Text as RNText, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import { ghostBars, plainWords, splitTextStyle } from '../core/ghost';
import { useReduceMotion } from './motion';
import { smooth, useTheme } from './theme';

/**
 * A screen's loading skeleton is the screen's own rows and cards, given a few sample words, inside a `Ghost`: there kit's
 * `Text` draws its words as gray bars that take exactly the room the words would, artwork and chips become gray blocks,
 * and a button is drawn faint in its place. So nothing moves when the content arrives, and a row that changes changes
 * its skeleton with it. The sample words are never shown or spoken: they only say how long each bar is.
 */
interface Shapes {
  /** What everything gray fades with, all of it together. */
  pulse: Animated.AnimatedInterpolation<number>;
  /** In a `Block`: words and icons only keep their room, since the block over them is what's drawn. */
  unseen?: boolean;
}

const GhostContext = createContext<Shapes | null>(null);
/** What a `Form` that's still loading draws its values with. Its words aren't gray, so `GhostContext` is empty in one. */
const FormContext = createContext<Shapes | null>(null);

/** Set inside a `Ghost`, null everywhere else: what a component with something other than words to draw gray asks. */
export const useGhost = (): Shapes | null => useContext(GhostContext);

/** Whether a value given here is only a sample (in a `Ghost`, or a `Form` still loading): a switch then shows neither on nor off, and a button is drawn faint. */
export function useUnread(): boolean {
  const ghost = useContext(GhostContext);
  const form = useContext(FormContext);
  return !!(ghost || form);
}

/** How many skeletons are on screen. */
let shown = 0;

/**
 * Whether what's being drawn for the first time is in a skeleton or takes one's place: it's there at once then, with no
 * fade or rise (`Reveal`), so the only thing that changes is the gray filling in.
 */
export function useStill(): boolean {
  const inside = !!useGhost();
  return useRef(inside || shown > 0).current;
}

/** How faint a button or an icon is while it can't work yet. */
export const WAITING = 0.4;

/** Goes gently between full and faint while content loads. With Reduce Motion it stays full. */
export function usePulse(): Animated.AnimatedInterpolation<number> {
  const reduce = useReduceMotion();
  const faint = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(faint, { toValue: 1, duration: 800, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(faint, { toValue: 0, duration: 800, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]));
    loop.start();
    return () => { loop.stop(); faint.setValue(0); };
  }, [reduce]); // eslint-disable-line react-hooks/exhaustive-deps
  return useMemo(() => faint.interpolate({ inputRange: [0, 1], outputRange: [1, 0.5] }), [faint]);
}

/**
 * Draws what's in it gray, for a screen that is still loading: only what is still loading goes gray, so wrap what never
 * changes in `Real` (a heading) or `Waiting` (a button). None of it can be pressed, and VoiceOver reads the whole as
 * "Loading". `quiet` is for a second one on the same screen, so it's said once.
 */
export function Ghost({ children, quiet, form, style }: { children: React.ReactNode; quiet?: boolean; /** Only the values go gray (`Form`). */ form?: boolean; style?: StyleProp<ViewStyle> }) {
  const pulse = usePulse();
  useEffect(() => { shown++; return () => { shown--; }; }, []);
  const shapes = useMemo(() => ({ pulse }), [pulse]);
  return (
    <GhostContext.Provider value={form ? null : shapes}>
    <FormContext.Provider value={form ? shapes : null}>
      <View
        pointerEvents="none"
        // One element for VoiceOver, which then doesn't look inside it.
        accessible={!quiet}
        accessibilityLabel={quiet ? undefined : 'Loading'}
        accessibilityState={quiet ? undefined : { busy: true }}
        accessibilityElementsHidden={quiet}
        importantForAccessibility={quiet ? 'no-hide-descendants' : 'yes'}
        style={style}
      >
        {children}
      </View>
    </FormContext.Provider>
    </GhostContext.Provider>
  );
}

/**
 * A page of settings: what they're called and what they do never changes, so while they're read it's the same form with
 * nothing chosen. Give the rows defaults to be drawn from meanwhile. `gap` is the page's, and `quiet` as `Ghost`'s.
 */
export function Form({ loading, gap, quiet, children }: { loading: boolean; gap: number; quiet?: boolean; children: React.ReactNode }) {
  return loading ? <Ghost form quiet={quiet} style={{ gap }}>{children}</Ghost> : <>{children}</>;
}

/** Part of a `Form` that goes gray while it loads: a setting's value, a list of what the learner has. */
export function Unread({ children }: { children: React.ReactNode }) {
  const form = useContext(FormContext);
  return form ? <GhostContext.Provider value={form}>{children}</GhostContext.Provider> : <>{children}</>;
}

/** Part of a `Ghost` that is drawn as it is: a title, a section's heading, a field's label, what the app already knows. */
export function Real({ children }: { children: React.ReactNode }) {
  return <GhostContext.Provider value={null}><FormContext.Provider value={null}>{children}</FormContext.Provider></GhostContext.Provider>;
}

/** A button or a row of them that is always there, drawn faint since it can't work yet. `style` is for what places it (`flex`, `alignSelf`). */
export function Waiting({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <Real><View style={[style, { opacity: WAITING }]}>{children}</View></Real>;
}

/** Fades what's in it with the rest of the skeleton, for a shape that isn't a plain block (a book's cover). */
export function Faded({ children, style, ...rest }: ViewProps) {
  const pulse = useGhost()?.pulse;
  return <Animated.View {...rest} style={[style, { opacity: pulse }]}>{children}</Animated.View>;
}

/** Keeps the room its words and icons take without drawing them. */
export function Unseen({ children }: { children: React.ReactNode }) {
  const ghost = useGhost();
  const unseen = useMemo(() => (ghost ? { ...ghost, unseen: true } : null), [ghost]);
  return <GhostContext.Provider value={unseen}>{children}</GhostContext.Provider>;
}

/**
 * A box with a color of its own, a picture, a chip or a pill: a plain `View`, and in a `Ghost` one gray block. What's in
 * it still gives it its size there, so a chip's block is as wide as its label.
 */
export function Block({ children, style, ...rest }: ViewProps) {
  const c = useTheme();
  const ghost = useGhost();
  if (!ghost) return <View {...rest} style={style}>{children}</View>;
  return <Unseen><Animated.View style={[style, { backgroundColor: c.ghost, borderColor: 'transparent', opacity: ghost.unseen ? 0 : ghost.pulse }]}>{children}</Animated.View></Unseen>;
}

/** Which side a text's lines start from, as its box's `alignSelf`. */
const SIDES = { center: 'center', right: 'flex-end' } as const;
/** The last line's width, as a share of the widest. */
const LAST_LINE = '58%';

/**
 * kit's `Text` inside a `Ghost`. The words are laid out unseen in a box only as wide as they are, and the bars are placed
 * over it by layout alone, with nothing measured, so they're right in the first frame. How many lines there are isn't
 * known here: the first bar is at the top and the last at the foot, and the views they're in cut off what one line
 * alone has no room for.
 */
export function GhostText({ style, children, numberOfLines, allowFontScaling, maxFontSizeMultiplier }: React.ComponentProps<typeof RNText>) {
  const c = useTheme();
  const ghost = useGhost();
  const { box, words } = splitTextStyle(StyleSheet.flatten(style) ?? {});
  const scale = allowFontScaling === false ? 1 : Math.min(PixelRatio.getFontScale(), maxFontSizeMultiplier || Infinity);
  const bars = ghost?.unseen ? null : ghostBars(plainWords(children), { fontSize: words.fontSize, lineHeight: words.lineHeight, numberOfLines, scale });
  const bar = bars && { position: 'absolute', left: 0, height: bars.height, borderRadius: bars.round, ...smooth, backgroundColor: c.ghost } as const;
  const side = SIDES[words.textAlign as keyof typeof SIDES] ?? 'flex-start';
  // A shorter line starts where the text's side is.
  const short = side === 'center' ? { alignItems: 'center' } as const : side === 'flex-end' ? { alignItems: 'flex-end' } as const : null;
  return (
    <View style={box}>
      <View style={{ alignSelf: side, maxWidth: '100%' }}>
        <RNText numberOfLines={numberOfLines} allowFontScaling={allowFontScaling} maxFontSizeMultiplier={maxFontSizeMultiplier} style={[words, { opacity: 0 }]}>{children}</RNText>
        {bars && bar ? (
          <Animated.View style={{ ...StyleSheet.absoluteFill, opacity: ghost?.pulse }}>
            <View style={{ ...bar, top: bars.inset, width: '100%' }} />
            {bars.wraps ? (
              <View style={{ position: 'absolute', top: bars.line, bottom: 0, left: 0, right: 0, overflow: 'hidden', ...short }}>
                <View style={{ ...bar, ...(short ? { left: undefined } : null), bottom: bars.inset, width: LAST_LINE }} />
                {bars.between.length ? (
                  <View style={{ position: 'absolute', top: 0, bottom: bars.line, left: 0, right: 0, overflow: 'hidden', ...short }}>
                    {bars.between.map((width, i) => <View key={i} style={{ ...bar, ...(short ? { left: undefined } : null), top: bars.line * i + bars.inset, width: `${width * 100}%` }} />)}
                  </View>
                ) : null}
              </View>
            ) : null}
          </Animated.View>
        ) : null}
      </View>
    </View>
  );
}
