import { Stack, useNavigation, useRouter } from 'expo-router';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Animated, Image, LayoutAnimation, Pressable, StyleSheet, Switch, Text as RNText, TextInput as RNTextInput, useColorScheme, useWindowDimensions, View,
  type AccessibilityState, type PressableProps, type StyleProp, type TextInputInstance, type TextInputProps, type TextStyle, type ViewStyle, type GestureResponderEvent,
} from 'react-native';
import { Host, Picker, Text as SwiftText } from '@expo/ui/swift-ui';
import { accessibilityLabel, pickerStyle, tag } from '@expo/ui/swift-ui/modifiers';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Reanimated, { Easing, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { useConnectionProblem } from './connection';
import { useAccentBar } from './AccentBar';
import { splitFailure } from '../core/failure';
import { inputShowsThai, showsThai, sizedForNestedThai, thaiInputRoomOver, thaiRoomOver } from '../core/script';
import { haptic } from './haptics';
import { MarkBox } from './MarkBox';
import { showsHomeButton } from './homeButton';
import { useHeaderTitles } from './stackOptions';
import { useHeaderInset } from './useHeaderInset';
import { useKeyboardLanguage } from './useKeyboardLanguage';
import { useMissingKeyboard } from './useMissingKeyboard';
import { useReduceMotion } from './motion';
import { makingSpoken, type StageStep } from '../reader/making';
import { MakingProgress } from './MakingProgress';
import { WorkingMark } from './WorkingMark';
import { Block, GhostText, Real, Unread, useGhost, useUnread, Waiting, WAITING } from './Ghost';
import { Hoverable, HoverPressable } from './hover';
import { backed, Backing, ledge, pileEdges } from './shapes';
import { buttonShape, footerGap, hairline, lift, MIN_TAP, radius, smooth, space, type, useLook, useTheme, type Colors, controlFill } from './theme';

/**
 * The shared pieces every screen is built from, so a header, a button or a card looks the same
 * everywhere. Reach for these before styling a Pressable or a box by hand.
 */

/** True inside a `Text`, so a `Text` nested in it passes its style through. */
const InText = createContext(false);
const opensForThai = (t: unknown) => t === React.Fragment || t === Text || t === RNText;
const flattenText = (style: unknown) => StyleSheet.flatten(style as StyleProp<TextStyle>) ?? undefined;

/**
 * react-native's `Text`, with the same props, which every screen uses instead
 * (`tests/noBareText.test.ts`). When what it shows has Thai, its line height and padding grow to
 * `withThaiLineHeight`'s (`thaiRoomOver`), since a `type.*` style alone clips Thai's tone marks,
 * lower vowels and ฎ/ฏ tails, and sizes that room for the largest Thai nested in it. It reads its children: strings, arrays, fragments and nested `Text`,
 * not what another component draws (`CardSentence` given a sentence), which spreads
 * `withThaiLineHeight` itself. Only the outermost `Text` adds room: a nested one is inline, where iOS
 * ignores padding and line height. The padding sits outside the lines, so `numberOfLines` still
 * counts lines and the ellipsis is unchanged; each line is just taller.
 */
export function Text(props: React.ComponentProps<typeof RNText>) {
  const nested = useContext(InText);
  const ghost = useGhost();
  if (nested) return <RNText {...props} />;
  const room = showsThai(props.children, opensForThai) ? thaiRoomOver(sizedForNestedThai(StyleSheet.flatten(props.style) ?? {}, props.children, opensForThai, flattenText)) : null;
  const Words = ghost ? GhostText : RNText;
  return (
    <InText.Provider value>
      <Words {...props} style={room ? [props.style, room] : props.style} />
    </InText.Provider>
  );
}

/**
 * react-native's `TextInput`, with the same props and `ref`, which every screen uses instead
 * (`tests/noBareText.test.ts`). It gives Thai the room kit's `Text` does, adapted to a field
 * (`thaiInputRoomOver`): a multiline field takes the taller line and padding, a single-line one a
 * taller `minHeight`, since iOS puts a single-line field's text off centre under a line height.
 *
 * `keyboardLanguage` is the language the field is typed in (a speech tag, th-TH): it opens on that
 * language's keyboard when the person has it (useKeyboardLanguage), with the language's marked letters
 * in a bar over it (useAccentBar), and a Thai field has its room from
 * the start, so the box doesn't grow at the first letter typed. A field with no language takes the
 * room once its text (or its placeholder, while empty) has Thai, and keeps it while it's on screen, so
 * clearing the text doesn't shrink the box only for it to grow again.
 */
export function TextInput({ ref, keyboardLanguage, onFocus, onBlur, ...props }: TextInputProps & { keyboardLanguage?: string | null; ref?: React.Ref<TextInputInstance> }) {
  const keyboard = useKeyboardLanguage(keyboardLanguage);
  const accents = useAccentBar(keyboardLanguage, props);
  const thaiSeen = useRef(false);
  const ghost = useGhost();
  if (inputShowsThai({ language: keyboardLanguage, value: props.value, defaultValue: props.defaultValue, placeholder: props.placeholder })) thaiSeen.current = true;
  const room = thaiSeen.current ? thaiInputRoomOver(StyleSheet.flatten(props.style) ?? {}, !!props.multiline) : null;
  if (ghost) return <GhostText style={[props.style, room, props.multiline ? null : { justifyContent: 'center' } as TextStyle]}>{props.value || props.placeholder}</GhostText>;
  return (
    <>
      <RNTextInput
        ref={ref}
        {...props}
        {...accents.input}
        onFocus={(e) => { keyboard.onFocus(); onFocus?.(e); }}
        onBlur={(e) => { keyboard.onBlur(); onBlur?.(e); }}
        style={room ? [props.style, room] : props.style}
      />
      {accents.bar}
    </>
  );
}
/** react-native's, for code that asks which field has focus (`useKeyboardScroll`). */
TextInput.State = RNTextInput.State;

/**
 * An SF Symbol, the icon set iOS itself uses. Decorative: whatever holds it carries the label.
 * `effect` plays the system's symbol animation once when it appears (a bounce for something
 * landing, a pulse for something waiting), and not at all with Reduce Motion.
 */
export function Icon({ name, size = 20, color, weight = 'medium', effect }: { name: SFSymbol; size?: number; color: string; weight?: 'regular' | 'medium' | 'semibold' | 'bold'; effect?: 'bounce' | 'pulse' }) {
  const reduce = useReduceMotion();
  const ghost = useGhost();
  return (
    <SymbolView
      name={name}
      size={size}
      tintColor={color}
      weight={weight}
      resizeMode="scaleAspectFit"
      animationSpec={effect && !reduce ? { effect: { type: effect, wholeSymbol: true } } : undefined}
      style={{ width: size, height: size, opacity: ghost ? ghost.unseen ? 0 : WAITING : undefined }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}

/**
 * A Pressable that gives under the finger: it shrinks a touch and dims while held, springing back
 * on release, as a native control does. For buttons, chips and tiles. A list row highlights
 * instead (it's a plain Pressable with a pressed background).
 */
export function Tappable({ style, scaleTo = 0.97, dimTo = 1, restOpacity = 1, inGhost, onPressIn, onPressOut, ...rest }: Omit<PressableProps, 'style'> & {
  style?: StyleProp<ViewStyle>;
  /** While the screen loads (`Ghost`): `waits` for a control that is always there, drawn faint; `block` for a gray block of its size. Left out, what's in it goes gray by itself. */
  inGhost?: 'waits' | 'block';
  /** The scale while held. */
  scaleTo?: number;
  /** What the opacity is multiplied by while held. */
  dimTo?: number;
  /** The opacity when not held, e.g. a disabled button's. */
  restOpacity?: number;
}) {
  const down = useRef(new Animated.Value(0)).current;
  const to = (toValue: number) => Animated.spring(down, { toValue, useNativeDriver: true, speed: 60, bounciness: 0 }).start();
  // restOpacity changes (a button enabling as its field fills) but a native-driven interpolation
  // is built once, so a range that depends on it kept the first value: a button mounted disabled
  // stayed dimmed. It's its own Value, set on change, and multiplied in.
  const restValue = useRef(new Animated.Value(restOpacity)).current;
  useEffect(() => { restValue.setValue(restOpacity); }, [restValue, restOpacity]);
  const dim = down.interpolate({ inputRange: [0, 1], outputRange: [1, dimTo] });
  const ghost = useGhost();
  const unread = useUnread();
  const inside = rest.children as React.ReactNode;
  if (unread && inGhost === 'waits') return <Waiting style={style}>{inside}</Waiting>;
  if (ghost && inGhost === 'block') return <Block style={style}>{inside}</Block>;
  return (
    <Hoverable effect={rest.disabled ? 'none' : 'lift'}>
    <AnimatedPressable
      {...rest}
      onPressIn={(e) => { to(1); onPressIn?.(e); }}
      onPressOut={(e) => { to(0); onPressOut?.(e); }}
      style={[
        style,
        {
          opacity: Animated.multiply(dim, restValue),
          transform: [{ scale: down.interpolate({ inputRange: [0, 1], outputRange: [1, scaleTo] }) }],
        },
      ]}
    />
    </Hoverable>
  );
}
const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** How wide the header's title may be before it runs into the buttons at either side. */
const titleRoom = (windowWidth: number) => windowWidth * 0.4;
const TITLE_CHEVRON = 15;

/**
 * Measures whether the header would cut `title` short: the same text with no line limit, drawn unseen
 * in the room the visible title has beside its chevron, wrapping to a second line when it doesn't fit.
 */
function TitleProbe({ title, onCut }: { title: string; onCut: (cut: boolean) => void }) {
  const { width } = useWindowDimensions();
  return (
    <Text
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onTextLayout={(e) => onCut(e.nativeEvent.lines.length > 1)}
      style={{ ...type.headline, position: 'absolute', opacity: 0, width: titleRoom(width) - TITLE_CHEVRON }}
    >
      {title}
    </Text>
  );
}

/** The header's title as a button (a title `TitleProbe` found cut short), drawn like the native one: one line, the same weight. */
function TitleButton({ title, onPress }: { title: string; onPress: () => void }) {
  const c = useTheme();
  const { width } = useWindowDimensions();
  return (
    <Tappable
      onPress={() => { haptic.select(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint="Shows the full title"
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs, maxWidth: titleRoom(width) }}
    >
      <Text numberOfLines={1} style={{ ...type.headline, color: c.text, flexShrink: 1 }}>{title}</Text>
      <Icon name="chevron.down" size={11} color={c.textSecondary} />
    </Tappable>
  );
}

/**
 * Screen's `floating`, held over the content's bottom edge. When the screen stops passing it (an Undo
 * strip's few seconds are up), the last one drawn fades and drops away rather than vanishing; a new one
 * takes its place at once.
 */
function FloatingSlot({ children, bottom }: { children: React.ReactNode; bottom: number }) {
  const reduce = useReduceMotion();
  const last = useRef<React.ReactNode>(null);
  const [, setGone] = useState(0);
  const shown = useSharedValue(1);
  const present = !!children;
  if (present) last.current = children;
  const forget = useCallback(() => { last.current = null; setGone((n) => n + 1); }, []);
  useEffect(() => {
    if (present) { shown.value = 1; return; }
    if (!last.current) return;
    shown.value = withTiming(0, { duration: reduce ? 0 : 180, easing: Easing.in(Easing.cubic) }, (done) => { if (done) scheduleOnRN(forget); });
  }, [present]); // eslint-disable-line react-hooks/exhaustive-deps
  const style = useAnimatedStyle(() => ({ opacity: shown.value, transform: [{ translateY: (1 - shown.value) * 8 }] }));
  const node = present ? children : last.current;
  if (!node) return null;
  return (
    <Reanimated.View pointerEvents={present ? 'box-none' : 'none'} style={[{ position: 'absolute', left: 0, right: 0, bottom }, style]}>
      {node}
    </Reanimated.View>
  );
}

/** The full title in a card over the screen, just under the header, with a tap anywhere to close it. */
function TitleCard({ title, detail, onClose }: { title: string; detail?: string; onClose: () => void }) {
  const c = useTheme();
  const header = useHeaderInset();
  return (
    <Pressable ref={header.ref} onLayout={header.onLayout} accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={StyleSheet.absoluteFill}>
      <View style={{ position: 'absolute', left: space.l, right: space.l, top: header.top + space.s, ...header.hold, backgroundColor: c.raised, borderColor: c.raisedEdge, borderWidth: hairline, borderRadius: radius.l, ...smooth, padding: space.l, gap: space.xs, ...lift(c, 'high') }}>
        <Text selectable style={{ ...type.headline, color: c.text }}>{title}</Text>
        {detail ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{detail}</Text> : null}
      </View>
    </Pressable>
  );
}

/**
 * A screen's content, with its native header: the title (large by default, collapsing as the list
 * under it scrolls), `toolbar` for the buttons (a `Stack.Toolbar`, or several), and `footer`
 * pinned to the bottom above the home indicator. The back button and its label come from the
 * stack, so a screen never draws its own. Without a footer the content is returned as is, so a
 * ScrollView in it is the screen's direct child, which is what the large title needs to collapse.
 * Give that ScrollView `contentInsetAdjustmentBehavior="automatic"`.
 */
export function Screen(props: {
  title?: string;
  /** False for an inline title: a sheet's, or a screen that's mostly its own content. */
  largeTitle?: boolean;
  /**
   * A tab's title drawn at the left of the button row, in place of the large title, which iOS puts on
   * its own row under the buttons. Fixed rather than collapsing, so the scroll content needs no
   * `contentInsetAdjustmentBehavior`. For a screen with no left-hand toolbar of its own: it takes that side.
   */
  leadingTitle?: boolean;
  /** `Stack.Toolbar` elements, e.g. `<Stack.Toolbar placement="right">` holding buttons. */
  toolbar?: React.ReactNode;
  /** Pinned to the bottom, above the home indicator: the screen's main buttons. */
  footer?: React.ReactNode;
  /** Extra style for the footer's box, to set it apart from the content (a surface fill, an edge). */
  footerStyle?: StyleProp<ViewStyle>;
  /** The footer's height once laid out, for a screen whose content must clear it (pad the scroll content by this). */
  onFooterLayout?: (height: number) => void;
  /**
   * Floats over the content's bottom edge, just above the footer (or above the home indicator and a
   * tab's bar, on a screen without one), without moving anything. Fades out when it's taken away.
   */
  floating?: React.ReactNode;
  /** Turns off swiping the screen away: a sheet with changes that would be lost, or a screen with its own sideways swipe. */
  lockGesture?: boolean;
  /** Hides the native header, for a screen that takes over the whole display (Watch's theater mode). */
  hideHeader?: boolean;
  /** A line shown under the full title when it is opened (a podcast episode's show). Only used for a title the header cuts short. */
  titleDetail?: string;
  /** False to leave out the header's Offline button, shown while the user's server can't be reached (the Offline sheet itself). */
  offlineButton?: boolean;
  children: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();
  const c = useTheme();
  const router = useRouter();
  const problem = useConnectionProblem();
  // Read once, while this screen is the one just pushed: its place in the stack and its name.
  const navigation = useNavigation();
  const [home] = useState(() => {
    const routes = navigation.getState()?.routes ?? [];
    return showsHomeButton(routes.length, routes[routes.length - 1]?.name ?? '');
  });
  // The header is handed to the navigator again whenever these are new objects, and the navigator then
  // re-renders the stack and rebuilds the native header before the frame is drawn: each is kept while
  // what it holds is the same, so a screen's render doesn't redo its header. A screen keeps its own
  // `toolbar` the same across renders for the same reason (Review's, src/core/steady.ts).
  // On a screen several pushes deep, a house to go back to the tab in one tap (dismissAll closes every pushed screen).
  const toolbar = useMemo(() => {
    const withHome = home
      ? withRightButton(props.toolbar, (
        <Stack.Toolbar.Button
          key="home"
          icon="house"
          accessibilityLabel="Home"
          accessibilityHint="Goes back to the main screen"
          onPress={() => { haptic.tap(); router.dismissAll(); }}
        />
      ))
      : props.toolbar;
    // No Wi-Fi for offline; a cloud with a warning when the internet works but the user's server doesn't answer.
    return problem && props.offlineButton !== false
      ? withRightButton(withHome, (
        <Stack.Toolbar.Button
          key="offline"
          icon={problem === 'offline' ? 'wifi.slash' : 'exclamationmark.icloud'}
          separateBackground
          accessibilityLabel={problem === 'offline' ? 'Offline' : "Can't reach your server"}
          accessibilityHint="Shows what's waiting to be sent"
          onPress={() => { haptic.tap(); router.push('/offline'); }}
        />
      ))
      : withHome;
  }, [props.toolbar, home, problem, props.offlineButton]); // eslint-disable-line react-hooks/exhaustive-deps
  const largeTitle = !!props.title && props.largeTitle !== false && !props.leadingTitle;
  // An inline title the header cuts short becomes a button that opens it in full (`TitleCard`). `cutTitle` comes from
  // measuring the title against the header's room (`TitleProbe`); a title that fits keeps the native one.
  const [cutTitle, setCutTitle] = useState<string | null>(null);
  const [titleOpen, setTitleOpen] = useState(false);
  const watchTitle = !!props.title && !largeTitle && !props.leadingTitle && !props.hideHeader;
  const titleTappable = watchTitle && cutTitle === props.title;
  useEffect(() => { if (!titleTappable) setTitleOpen(false); }, [titleTappable]);
  const openTitle = useCallback(() => setTitleOpen(true), []);
  const titles = useHeaderTitles(c);
  const options = useMemo(
    () => ({
      title: props.title ?? '',
      ...(titleTappable ? { headerTitle: (p: { children: string }) => <TitleButton title={p.children} onPress={openTitle} /> } : {}),
      // A leading title is drawn at the left (below), so the centered one is blanked or the name shows twice.
      // `title` stays set for the back button's label.
      ...(props.leadingTitle && props.title ? { headerTitle: '' } : {}),
      headerLargeTitleEnabled: largeTitle,
      gestureEnabled: !props.lockGesture,
      headerShown: !props.hideHeader,
      // On the card table, or all paper, the header's title and buttons and the space behind the content take those colors, not the navigator's own.
      ...(c.cards ? { headerTintColor: c.text, ...titles, contentStyle: { backgroundColor: c.bg } } : {}),
    }),
    [props.title, props.leadingTitle, titleTappable, openTitle, largeTitle, props.lockGesture, props.hideHeader, c, titles],
  );
  const leading = useMemo(() => (props.leadingTitle && props.title ? (
    <Stack.Toolbar placement="left">
      <Stack.Toolbar.View hidesSharedBackground>
        <Text accessibilityRole="header" numberOfLines={1} style={{ ...type.largeTitle, fontSize: 28, color: c.text }}>{props.title}</Text>
      </Stack.Toolbar.View>
    </Stack.Toolbar>
  ) : null), [props.leadingTitle, props.title, c.text]);
  const head = (
    <>
      <Stack.Screen options={options} />
      {watchTitle ? <TitleProbe key={props.title} title={props.title ?? ''} onCut={(cut) => setCutTitle(cut ? props.title ?? null : null)} /> : null}
      {leading}
      {toolbar}
    </>
  );
  // Drawn after the content so it sits on top of it: a card placed before the content is covered by it.
  const titleCard = titleOpen && titleTappable ? <TitleCard title={props.title ?? ''} detail={props.titleDetail} onClose={() => setTitleOpen(false)} /> : null;
  // Without a footer the content stays the screen's direct child (the large title needs it), so the floating
  // slot is drawn beside it, over the safe area's bottom edge. A tab's own SafeAreaProvider (expo-router's
  // NativeTabs) counts its tab bar in that edge, so the strip clears the bar on Decks as well.
  if (!props.footer) return <>{head}{props.children}<FloatingSlot bottom={insets.bottom}>{props.floating}</FloatingSlot>{titleCard}</>;
  return (
    <View style={{ flex: 1 }}>
      {head}
      <View style={{ flex: 1 }}>
        {props.children}
        <FloatingSlot bottom={0}>{props.floating}</FloatingSlot>
      </View>
      <View onLayout={props.onFooterLayout ? (e) => props.onFooterLayout?.(e.nativeEvent.layout.height) : undefined} style={[{ paddingHorizontal: space.l, paddingTop: space.m, paddingBottom: Math.max(insets.bottom, space.l), gap: footerGap(c) }, props.footerStyle]}>
        {props.footer}
      </View>
      {titleCard}
    </View>
  );
}

/**
 * The screen's toolbar with `button` added to its right-hand items, or a right-hand toolbar holding
 * just it when the screen has none. A screen gets one toolbar per side (the last one drawn wins),
 * so the button goes inside the screen's own rather than beside it.
 */
function withRightButton(toolbar: React.ReactNode, button: React.ReactElement): React.ReactNode {
  let placed = false;
  const visit = (node: React.ReactNode): React.ReactNode => React.Children.map(node, (child) => {
    if (!React.isValidElement<{ children?: React.ReactNode; placement?: string }>(child)) return child;
    if (child.type === React.Fragment) return React.cloneElement(child, undefined, visit(child.props.children));
    if (child.type === Stack.Toolbar && child.props.placement === 'right') {
      placed = true;
      return React.cloneElement(child, undefined, ...React.Children.toArray(child.props.children), button);
    }
    return child;
  });
  const out = visit(toolbar);
  return placed ? out : <>{out}<Stack.Toolbar placement="right">{button}</Stack.Toolbar></>;
}

/** A row's own padding at each side. On paper a `Group` is wider than what's around it by this much, so its rows' text lines up with that. */
const ROW_SIDE = space.l;

/**
 * A grouped block of rows, the way iOS Settings groups them: one rounded surface with the rows
 * inside it, divided by hairlines. Rows (`NavRow`, `CheckRow`) draw their own divider; pass
 * `first` on the first. On paper (`OnPaper`) there is no box: the rows lie on the paper itself, in line
 * with the words around them.
 */
export function Group({ children, style, accessibilityRole }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; accessibilityRole?: 'radiogroup' | 'list' }) {
  const c = useTheme();
  const onPaper = useLook() === 'paper';
  return (
    <View
      accessibilityRole={accessibilityRole}
      style={[
        onPaper
          ? { marginHorizontal: -ROW_SIDE, borderRadius: radius.m, overflow: 'hidden', ...smooth }
          : { backgroundColor: c.surface, borderColor: c.border, borderWidth: hairline, borderRadius: radius.l, overflow: 'hidden', ...smooth },
        style,
      ]}
    >
      {children}
    </View>
  );
}

/** Words between groups of rows (a caption, a `Help` line), lined up with the rows' text. */
export function InLine({ children }: { children: React.ReactNode }) {
  const onPaper = useLook() === 'paper';
  return <View style={{ paddingHorizontal: onPaper ? 0 : ROW_SIDE, gap: space.s }}>{children}</View>;
}

/** The hairline between two rows in a `Group`, starting `inset` in from the left like iOS's. On paper, where no box ends it, it stops with the rows' text; `end` says where instead. */
export function Divider({ inset, end }: { inset: number; end?: number }) {
  const c = useTheme();
  const onPaper = useLook() === 'paper';
  return <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: inset, right: end ?? (onPaper ? ROW_SIDE : 0), height: hairline, backgroundColor: c.border }} />;
}

/**
 * A row in a `Group` that opens another screen: its name, a line about it, and a chevron. With
 * `icon`, a colored tile holds the symbol, as in iOS Settings; `icon.color` should be a theme
 * color that white reads on (the rating colors are).
 */
/** The side of a row's artwork (NavRow's `artwork`), the same 56 as an episode's row in a show's list. */
const ARTWORK_TILE = 56;

export function NavRow({ label, value, detail, badge, facts, loading, making, working, onPress, onLongPress, first, icon, artwork, leading, disabled, action, indent = 0 }: {
  label: string;
  /** The setting's current value ("Off", "30 min"), short, at the right before the chevron, as iOS Settings shows one. */
  value?: string;
  detail?: string;
  /** A colored `Tag` at the start of the line under the name, before `detail` (a grammar point's state), or several in a row (an episode's % known and its place). */
  badge?: TagProps | readonly TagProps[];
  /** Captioned lines under the name, in place of `detail`, for a row that says several things (Voices: Azure, iPhone). Each value wraps on its own. */
  facts?: { label: string; value: string }[];
  /** The detail is still being read: its line is held open (blank), so the row doesn't grow when the value arrives. */
  loading?: boolean;
  /** Something is being made in the background: the step under way and a bar of its steps stand in for `detail`, and a turning mark for the chevron. The row should be `disabled`. */
  making?: StageStep[];
  /** Something is being made for it in the background, with no steps to show (a series' next episode): a turning mark for the chevron, `detail` saying what. The row stays tappable. */
  working?: boolean;
  /** Gets the press's event, which a row inside a link (HoldMenu) hands on to it. */
  onPress: (e: GestureResponderEvent) => void;
  /** A menu of more things to do with it (Up Next's Play Next and Play Later). */
  onLongPress?: () => void;
  first?: boolean;
  /** A symbol before the name, on a tile of `color`; with no color it's in ink on a small card, as a page of the card table draws its own rows. */
  icon?: { name: SFSymbol; color?: string };
  /** A picture before the name (a podcast's artwork), square: its address, or '' for the show with none, which gets a microphone. Wins over `icon`. */
  artwork?: string;
  /** Something small drawn before the name, no wider than a symbol's card (a series' book). Wins over `icon`. */
  leading?: React.ReactNode;
  /** Dimmed and not tappable; the detail should say why. */
  disabled?: boolean;
  /** A round button before the chevron, for a second thing the row can do (Past texts' listen). */
  action?: { icon: SFSymbol; label: string; onPress: () => void };
  /** How many steps in from the group's edge the row starts: a subdeck under its parent deck. */
  indent?: number;
}) {
  const c = useTheme();
  const ghost = useGhost();
  const tags: readonly TagProps[] = !badge ? [] : 'text' in badge ? [badge] : badge;
  const tile = artwork !== undefined ? ARTWORK_TILE : leading || (icon && !icon.color) ? SYMBOL_CARD.width : 30;
  const start = space.l + indent * space.xl;
  return (
    <Hoverable effect={disabled ? 'none' : 'highlight'}>
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, busy: !!working }}
      accessibilityLabel={[label, ...(value ? [value] : []), ...tags.map((t) => t.accessibilityLabel ?? t.text), ...(facts ? facts.map((f) => `${f.label}: ${f.value}`) : making ? [makingSpoken(making)] : detail ? [detail] : [])].join('. ')}
      style={({ pressed }) => ({
        minHeight: MIN_TAP + space.m, flexDirection: 'row', alignItems: 'center', gap: space.m,
        paddingVertical: space.m, paddingLeft: start, paddingRight: space.l, backgroundColor: pressed ? c.fill : 'transparent',
      })}
    >
      {first ? null : <Divider inset={start + (icon || leading || artwork !== undefined ? tile + space.m : 0)} />}
      {ghost && (artwork !== undefined || (icon?.color && !leading)) ? <Block style={{ width: tile, height: tile, borderRadius: artwork === undefined ? 7 : radius.s, ...smooth }} /> : artwork !== undefined ? (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ opacity: disabled ? 0.45 : 1, width: tile, height: tile, borderRadius: radius.s, ...smooth, overflow: 'hidden', backgroundColor: c.accentFill, alignItems: 'center', justifyContent: 'center' }}>
          {artwork ? <Image source={{ uri: artwork }} accessibilityIgnoresInvertColors style={{ width: tile, height: tile }} /> : <Icon name="mic.fill" size={22} color={c.accentInk} />}
        </View>
      ) : leading ? (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ opacity: disabled ? 0.45 : 1, width: tile }}>{leading}</View>
      ) : icon && !icon.color ? (
        <View style={{ opacity: disabled ? 0.45 : 1 }}><SymbolCard icon={icon.name} color={c.text} /></View>
      ) : icon ? (
        <View style={{ opacity: disabled ? 0.45 : 1, width: tile, height: tile, borderRadius: 7, ...smooth, backgroundColor: icon.color, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={icon.name} size={17} color={c.onRating} />
        </View>
      ) : null}
      <View style={{ flex: 1, gap: space.xs }}>
        {/* Only the name dims when disabled: the detail says why, so it stays readable. */}
        <Text style={{ ...type.body, color: disabled ? c.textTertiary : c.text }}>{label}</Text>
        {facts ? facts.map((f) => (
          <View key={f.label} style={{ flexDirection: 'row', gap: space.s }}>
            <Text style={{ ...type.footnote, color: c.textSecondary, width: 56 }}>{f.label}</Text>
            <Unread><Text style={{ ...type.footnote, color: c.text, flex: 1 }}>{f.value}</Text></Unread>
          </View>
        )) : tags.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s, marginTop: 3 }}>
            {tags.map((t) => <Unread key={t.text}><Tag {...t} /></Unread>)}
            {detail ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{detail}</Text> : null}
          </View>
        ) : making ? <MakingProgress steps={making} /> : detail ? <Unread><Text style={{ ...type.footnote, color: c.textSecondary }}>{detail}</Text></Unread> : loading ? <Text style={type.footnote}>{'\u00a0'}</Text> : null}
      </View>
      {value ? <Unread><Text numberOfLines={1} style={{ ...type.body, color: c.textSecondary, flexShrink: 1, maxWidth: '55%', textAlign: 'right' }}>{value}</Text></Unread> : null}
      {action ? (
        <Tappable
          onPress={() => { haptic.tap(); action.onPress(); }}
          accessibilityRole="button"
          accessibilityLabel={action.label}
          scaleTo={0.92}
          style={{ width: MIN_TAP, height: MIN_TAP, borderRadius: radius.pill, backgroundColor: c.accentFill, alignItems: 'center', justifyContent: 'center' }}
        >
          {/* The same mark as PlayDot (PlayCircle.tsx), which kit can't import. */}
          <Icon name={action.icon} size={16} color={c.accent} weight="semibold" />
        </Tappable>
      ) : null}
      {making || working ? <WorkingMark /> : <Icon name="chevron.right" size={14} color={c.textTertiary} weight="semibold" />}
    </Pressable>
    </Hoverable>
  );
}

const SYMBOL_CARD = { width: 38, height: 44 };
/** How far the card under a symbol's sticks out below it. */
const SYMBOL_CARD_STEP = 3;

/** A row's symbol on a small card with another under it (a Practice tool, a cram's plan). */
export function SymbolCard({ icon, color }: { icon: SFSymbol; color: string }) {
  const c = useTheme();
  return (
    <View style={{ paddingBottom: SYMBOL_CARD_STEP }}>
      <View style={{ ...SYMBOL_CARD, ...backed(radius.s, 1), alignItems: 'center', justifyContent: 'center' }}>
        <Backing round={radius.s} color={c.surface} border={1} borderColor={c.cards?.edge ?? c.border} edges={pileEdges(c.cards, 1, 0, SYMBOL_CARD_STEP)} />
        <Icon name={icon} size={20} color={color} />
      </View>
    </View>
  );
}

type TagProps = {
  text: string;
  color: string;
  fill: string;
  /** What VoiceOver says when the text alone is cryptic ("AI", "N5"). */
  accessibilityLabel?: string;
  /** A symbol before the text (a card's state, a verdict). */
  icon?: SFSymbol;
  /** The symbol's color, when it isn't the text's (an amber mark beside amber ink). */
  iconColor?: string;
  /** Drawn before the text in place of a symbol (a learning card's step dots). */
  leading?: React.ReactNode;
  /** Drawn after the text, e.g. a chevron on a tag that opens something. */
  trailingIcon?: React.ComponentProps<typeof Icon>['name'];
};

/**
 * A short colored label (a grammar point's state, a count beside a heading): its text in a color
 * on a faint fill of the same color, which the theme pairs to pass 4.5:1 (`violetInk` on
 * `violetFill`, `goodInk` on `goodFill`).
 */
export function Tag({ text, color, fill, accessibilityLabel, icon, iconColor, leading, trailingIcon }: TagProps) {
  return (
    <Block accessible={!!accessibilityLabel} accessibilityLabel={accessibilityLabel} style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs, borderRadius: radius.pill, ...smooth, backgroundColor: fill, paddingHorizontal: space.s, paddingVertical: 2 }}>
      {leading ?? (icon ? <Icon name={icon} size={12} color={iconColor ?? color} weight="semibold" /> : null)}
      <Text style={{ ...type.footnote, fontWeight: '600', color, fontVariant: ['tabular-nums'], flexShrink: 1 }}>{text}</Text>
      {trailingIcon ? <Icon name={trailingIcon} size={10} color={color} weight="semibold" /> : null}
    </Block>
  );
}

/** A row in a `Group` choosing one of several: a checkmark on the chosen one, as in an iOS picker. */
export function CheckRow({ label, hint, selected, onPress, first, working, number }: { label: string; hint?: string; selected: boolean; onPress: () => void; first?: boolean; /** Its place in a list whose order matters, at the left. */ number?: number; /** What choosing it started is under way (a voice's sample being recorded): a turning mark for the checkmark. */ working?: boolean }) {
  const c = useTheme();
  return (
    <Hoverable effect="highlight">
    <Pressable
      onPress={() => { if (!selected) haptic.select(); onPress(); }}
      accessibilityRole="radio"
      accessibilityState={{ selected, busy: !!working }}
      accessibilityLabel={`${number === undefined ? '' : `${number}: `}${label}${hint ? `. ${hint}` : ''}`}
      style={({ pressed }) => ({
        minHeight: MIN_TAP + space.m, flexDirection: 'row', alignItems: 'center', gap: space.m,
        paddingVertical: space.m, paddingHorizontal: space.l, backgroundColor: pressed ? c.fill : 'transparent',
      })}
    >
      {first ? null : <Divider inset={space.l} />}
      {number === undefined ? null : <Text style={{ ...type.body, minWidth: space.xl, color: c.textSecondary, fontVariant: ['tabular-nums'] }}>{number}</Text>}
      <View style={{ flex: 1, gap: space.xs }}>
        <Text style={{ ...type.body, color: c.text }}>{label}</Text>
        {hint ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{hint}</Text> : null}
      </View>
      {/* The mark is given the checkmark's room, so the words beside it don't wrap differently. */}
      {working ? <View style={{ width: 17, height: 17, alignItems: 'center', justifyContent: 'center' }}><WorkingMark /></View> : selected ? <Icon name="checkmark" size={17} color={c.accent} weight="semibold" /> : null}
    </Pressable>
    </Hoverable>
  );
}

/** A row in a `Group` with an on/off switch. The whole row is labelled for VoiceOver, which flips it. */
export function SwitchRow({ label, hint, value: set, onValueChange, first, style }: { label: string; hint?: string; /** Left out while the setting is still being read: the switch's room is kept, and it shows neither on nor off. */ value: boolean | undefined; onValueChange: (on: boolean) => void; first?: boolean; /** For a switch inside a `Card` rather than a `Group`: `{ paddingVertical: 0, paddingHorizontal: 0, minHeight: 0 }` keeps the card's own padding. */ style?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  const value = useUnread() ? undefined : set;
  return (
    <View
      accessible
      accessibilityRole="switch"
      accessibilityLabel={hint ? `${label}. ${hint}` : label}
      accessibilityState={{ checked: value, disabled: value === undefined, busy: value === undefined }}
      accessibilityActions={value === undefined ? undefined : [{ name: 'activate' }]}
      onAccessibilityAction={() => { if (value === undefined) return; haptic.select(); onValueChange(!value); }}
      style={[{ minHeight: MIN_TAP + space.m, flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.m, paddingHorizontal: space.l }, style]}
    >
      {first ? null : <Divider inset={space.l} />}
      <View style={{ flex: 1, gap: space.xs }}>
        <Text style={{ ...type.body, color: c.text }}>{label}</Text>
        {hint ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{hint}</Text> : null}
      </View>
      {/* A key of its own once it's known, so it appears as it is set rather than sliding there from off. */}
      <Switch key={value === undefined ? 'unread' : 'read'} value={!!value} disabled={value === undefined} style={value === undefined ? { opacity: 0 } : undefined} onValueChange={(on) => { haptic.select(); onValueChange(on); }} trackColor={{ true: c.cards ? c.good : c.accent, false: c.controlEdge }} ios_backgroundColor={c.controlEdge} />
    </View>
  );
}

/**
 * A row that slides left under the finger to show an action behind it, as a table row does in
 * iOS: dragged past halfway (or flicked) it stays open on `action`, which fills `width`. Dragged
 * twice that far (or flicked hard) it runs `onFullSwipe` instead, as a full swipe does in
 * Mail, and settles shut. Whether it's open is the parent's (`open`), so only one row in a list is
 * open at a time. The action must also be reachable another way (a visible button), since a swipe
 * can't be found by VoiceOver or by someone who never tries it.
 *
 * The drag runs on the UI thread (Reanimated); only the decision hops back to JS.
 */
export function SwipeToReveal({ open, onOpenChange, action, onFullSwipe, width = 92, children }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  action: React.ReactNode;
  /** What a full swipe does. Without it the row stops at `width`. */
  onFullSwipe?: () => void;
  width?: number;
  children: React.ReactNode;
}) {
  const c = useTheme();
  const onPaper = useLook() === 'paper';
  const x = useSharedValue(0);
  const rowWidth = useSharedValue(0);
  const full = useSharedValue(!!onFullSwipe);
  const crossedFull = useSharedValue(false);
  const isOpen = useSharedValue(open);
  const wide = useSharedValue(width);
  const settle = (to: boolean) => { x.value = withSpring(to ? -width : 0, { damping: 20, stiffness: 260, mass: 1 }); };
  useEffect(() => { isOpen.value = open; settle(open); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { wide.value = width; }, [width]); // eslint-disable-line react-hooks/exhaustive-deps
  // The gesture's callbacks reach JS through this, so it reads the latest props.
  const latest = useRef({ open, onOpenChange, onFullSwipe });
  latest.current = { open, onOpenChange, onFullSwipe };
  const finish = (result: 'full' | 'open' | 'close') => {
    const { open: was, onOpenChange: change, onFullSwipe: runFull } = latest.current;
    if (result === 'full') { haptic.tap(); settle(false); if (was) change(false); runFull?.(); return; }
    const next = result === 'open';
    if (next !== was) change(next);
    else settle(was);
  };
  const tick = () => haptic.select();
  const pan = usePanGesture({
    // Claim only a clearly horizontal drag, so the list still scrolls vertically.
    activeOffsetX: [-10, 10],
    failOffsetY: [-14, 14],
    // Not enableTrackpadTwoFingerGesture: on an iPad a two-finger trackpad or wheel scroll is also how
    // a list scrolls, and a row claiming it stopped the list scrolling.
    onUpdate: (e) => {
      const base = isOpen.value ? -wide.value : 0;
      const canFull = full.value;
      // A full swipe is reached at twice the panel's width at most (less on a narrow row), and the
      // row stops just past it, so the panel never stretches across the screen.
      const fullAt = Math.min(rowWidth.value * 0.55, wide.value * 2);
      const min = canFull ? -fullAt * 1.1 : -wide.value * 1.15;
      const next = Math.max(min, Math.min(0, base + e.translationX));
      x.value = next;
      const past = canFull && -next > fullAt;
      if (past !== crossedFull.value) { crossedFull.value = past; if (past) scheduleOnRN(tick); }
    },
    onDeactivate: (e) => {
      crossedFull.value = false;
      const base = isOpen.value ? -wide.value : 0;
      const fullAt = Math.min(rowWidth.value * 0.55, wide.value * 2);
      const end = Math.max(-fullAt * 1.1, Math.min(0, base + e.translationX));
      if (e.canceled) { scheduleOnRN(finish, isOpen.value ? 'open' : 'close'); return; }
      if (full.value && (-end > fullAt || (e.velocityX < -1600 && -end > Math.min(wide.value * 1.3, fullAt)))) { scheduleOnRN(finish, 'full'); return; }
      const next = e.velocityX < -500 ? 'open' : e.velocityX > 500 ? 'close' : end < -wide.value / 2 ? 'open' : 'close';
      scheduleOnRN(finish, next);
    },
  });
  useEffect(() => { full.value = !!onFullSwipe; }, [onFullSwipe]); // eslint-disable-line react-hooks/exhaustive-deps
  const rowStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  // The action grows with the drag past its own width, so a full swipe reads as pulling it across.
  // It's invisible while the row is shut: the row covers it, but a row fading during a layout
  // animation (collapsing a deck) goes translucent and would show it through.
  const actionStyle = useAnimatedStyle(() => ({ width: Math.max(wide.value, -x.value), opacity: x.value < -1 ? 1 : 0 }));
  return (
    <View style={{ overflow: 'hidden' }} onLayout={(e) => { rowWidth.value = e.nativeEvent.layout.width; }}>
      <Reanimated.View
        style={[{ position: 'absolute', top: 0, right: 0, bottom: 0 }, actionStyle]}
        accessibilityElementsHidden={!open}
        importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
      >
        {action}
      </Reanimated.View>
      <GestureDetector gesture={pan}>
        <Reanimated.View style={[{ backgroundColor: onPaper ? c.bg : c.surface }, rowStyle]}>
          {children}
        </Reanimated.View>
      </GestureDetector>
    </View>
  );
}

/** The button a `SwipeToReveal` row slides open onto: a symbol over a short label, filling the space. */
export function SwipeAction({ icon, label, accessibilityLabel, onPress, destructive }: { icon: SFSymbol; label: string; accessibilityLabel: string; onPress: () => void; destructive?: boolean }) {
  const c = useTheme();
  const fill = destructive ? c.danger : c.accent;
  const ink = destructive ? c.onRating : c.onAccent;
  return (
    <Hoverable effect="highlight">
    <Pressable
      onPress={() => { haptic.tap(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => ({ flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.xs, backgroundColor: fill, opacity: pressed ? 0.8 : 1 })}
    >
      <Icon name={icon} size={22} color={ink} />
      <Text style={{ ...type.footnote, color: ink, fontWeight: '600' }}>{label}</Text>
    </Pressable>
    </Hoverable>
  );
}

/**
 * A small button inside a screen's content (More ideas, Mark as unknown), a full tap target tall.
 * A tinted pill with a hairline edge, so it reads as a button and still shows on `accentFill`.
 */
export function HeaderAction({ label, onPress, accessibilityLabel, busy }: { label: string; onPress: () => void; accessibilityLabel?: string; /** Shows a spinner in place of the label while the action is in flight, and can't be pressed. */ busy?: boolean }) {
  const c = useTheme();
  return (
    <Tappable
      onPress={() => { haptic.tap(); onPress(); }}
      disabled={busy}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!busy, busy: !!busy }}
      scaleTo={0.97}
      inGhost="waits"
      hitSlop={space.xs}
      style={{
        minHeight: MIN_TAP, justifyContent: 'center', paddingHorizontal: space.l, borderRadius: radius.pill,
        backgroundColor: c.accentFill, borderWidth: hairline, borderColor: c.accent,
      }}
    >
      {/* The label keeps its room under the spinner, so the button stays as wide. */}
      <Text style={{ ...type.headline, color: c.accentInk, opacity: busy ? 0 : 1 }}>{label}</Text>
      {busy ? <ActivityIndicator color={c.accentInk} style={StyleSheet.absoluteFill} /> : null}
    </Tappable>
  );
}

/**
 * The top of a page sheet: its title block, and a round close button at the right so a sheet
 * can be left without scrolling down to its bottom buttons. `onClose` does what the sheet's own
 * Close, Cancel or Skip button does, and `disabled` matches that button's.
 */
export function SheetHeader({ children, onClose, disabled }: { children: React.ReactNode; onClose: () => void; disabled?: boolean }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.m }}>
      <View style={{ flex: 1, gap: space.xs, paddingTop: space.s }}>{children}</View>
      <Tappable
        onPress={() => { haptic.tap(); onClose(); }}
        disabled={disabled}
        restOpacity={disabled ? 0.4 : 1}
        accessibilityRole="button"
        accessibilityLabel="Close"
        accessibilityState={{ disabled: !!disabled }}
        hitSlop={space.xs}
        style={{ width: MIN_TAP, height: MIN_TAP, borderRadius: radius.pill, backgroundColor: controlFill(c), alignItems: 'center', justifyContent: 'center' }}
      >
        <Icon name="xmark" size={14} color={c.textSecondary} weight="bold" />
      </Tappable>
    </View>
  );
}

export function Button(props: {
  label: string;
  onPress: () => void;
  /**
   * `destructive` is for what deletes or switches something off: quiet until pressed, red text.
   * `tinted` is a way out beside a question's answers (I don't know): gold-tinted, so it reads as
   * neither an answer nor the screen's main action.
   * `secondary` is the quieter button. On the table and its paper it has the main button's thick edge, in the
   * neutral color (the owner's choice, 30 December 2026, over a flat fill and a gold-toned edge); a small one is flat.
   * `speak` is a main action that's said aloud (Say it): the primary button in violet.
   * `write` is a main action that's typed (Type it): the primary button in teal.
   * `stop` is that button while it listens: the same edge, in red.
   */
  variant?: 'primary' | 'secondary' | 'destructive' | 'tinted' | 'speak' | 'write' | 'stop';
  disabled?: boolean;
  /** Shows a spinner in place of the label, and can't be pressed. */
  busy?: boolean;
  /** With `busy`: says what is happening beside the turning mark, for a wait on Claude. Without it, a bare spinner. */
  busyLabel?: string;
  /** What VoiceOver says when the label alone isn't enough: a button repeated down a list names its row. */
  accessibilityLabel?: string;
  /** `small` is 44pt with the label in subhead, for buttons side by side in a bar or under a card (Look up's Hear it and Add to deck). */
  size?: 'regular' | 'small';
  /** A symbol before the label. */
  icon?: SFSymbol;
  /** A caption under the label, saying what the button will act on ("3 notes"). */
  hint?: string;
  /** Its label says something still loading (how many cards it adds), so a skeleton leaves the words out. */
  unread?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useTheme();
  const wordless = useUnread() && props.unread;
  const onPaper = useLook() === 'paper';
  const variant = props.variant ?? 'primary';
  const small = props.size === 'small';
  const labelType = small ? { ...type.subhead, fontWeight: '600' as const } : type.headline;
  const off = props.disabled || props.busy;
  const edge = small ? undefined : variant === 'primary' ? c.cards?.buttonEdge : variant === 'speak' ? (c.cards ? c.speakEdge : undefined) : variant === 'write' ? (c.cards ? c.writeEdge : undefined) : variant === 'secondary' ? c.cards?.edge : variant === 'stop' ? c.cards?.againEdge : undefined;
  const face = variant === 'primary' ? c.button : variant === 'speak' ? c.speak : variant === 'write' ? c.write : variant === 'secondary' && !small && c.cards ? c.surface : variant === 'stop' ? c.again : controlFill(c);
  const fg = variant === 'primary' ? c.onButton : variant === 'speak' ? c.onSpeak : variant === 'write' ? c.onWrite : variant === 'stop' ? c.onRating : variant === 'destructive' ? c.danger : variant === 'tinted' && !onPaper ? c.accentInk : c.text;
  return (
    <Tappable
      onPress={() => { haptic.tap(); props.onPress(); }}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={props.accessibilityLabel ?? props.label}
      accessibilityState={{ disabled: !!off, busy: !!props.busy }}
      scaleTo={0.98}
      dimTo={0.85}
      restOpacity={off ? 0.45 : 1}
      inGhost="waits"
      style={[
        {
          minHeight: small ? MIN_TAP : 52, ...buttonShape(c), ...(small ? { borderRadius: radius.m + 2 } : null), paddingHorizontal: small ? space.m : space.l, paddingVertical: small ? space.s : space.m,
          alignItems: 'center', justifyContent: 'center',
          backgroundColor: edge ? undefined : variant === 'tinted' && !onPaper ? c.accentFill : face,
          // The fill alone is 1.1:1 on the screen in light mode, so the button needs an edge to read as one. Inside the box: the size is the same.
          // A raised one has its thick edge instead. Any other on paper is a flat fill, see-through so it shows inside a box too (`controlFill`).
          ...(variant === 'primary' || variant === 'speak' || variant === 'write' || variant === 'tinted' || variant === 'stop' || edge || onPaper ? null : { borderWidth: 1, borderColor: c.controlEdge }),
        },
        props.style,
      ]}
    >
      {edge ? <Backing round={buttonShape(c).borderRadius} color={face} edges={ledge(edge)} /> : null}
      {props.busy && props.busyLabel ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
          <WorkingMark color={fg} />
          <Text style={{ ...labelType, color: fg }}>{props.busyLabel}</Text>
        </View>
      ) : props.busy ? <ActivityIndicator color={fg} /> : (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs + 2 }}>
            {props.icon ? <Icon name={props.icon} size={small ? 15 : 18} color={fg} weight="semibold" /> : null}
            <Text style={{ ...labelType, color: fg, textAlign: 'center', flexShrink: 1, opacity: wordless ? 0 : undefined }}>{props.label}</Text>
          </View>
          {props.hint ? <Text style={{ ...type.caption, color: variant === 'destructive' ? c.danger : variant === 'primary' ? c.onButton : variant === 'speak' ? c.onSpeak : variant === 'write' ? c.onWrite : c.textSecondary, textAlign: 'center' }}>{props.hint}</Text> : null}
        </>
      )}
    </Tappable>
  );
}

/**
 * The small button ("Show English", "Open note", "More ideas"): gold words on a faint gold pill (ink on
 * cream on paper), for an action beside content, where a `Button` would be too heavy. Never words alone, which don't read
 * as something to press. 44 tall, with an optional symbol before the words and a chevron after them
 * for something that opens and closes. `busyLabel` replaces the words, beside the turning mark, while
 * a request runs. `destructive` is for what takes something away: red on a faint red.
 * `style` places the tap target, which is see-through and can be wider than the pill. It sets no
 * `alignSelf`: pass one where it stands alone in a column.
 */
export function TextButton({ label, onPress, icon, chevron, destructive, disabled, busy, busyLabel, accessibilityLabel, accessibilityState, style, small, unread }: {
  /** Its label says something still loading (how long Play all takes), so a skeleton draws a gray pill. */
  unread?: boolean;
  /** A shorter pill, where several stack under text. The tap target stays full size. */
  small?: boolean;
  label: string;
  onPress: () => void;
  icon?: SFSymbol;
  /** Which way the chevron after the words points: down while closed, up while open. */
  chevron?: 'up' | 'down';
  destructive?: boolean;
  disabled?: boolean;
  busy?: boolean;
  busyLabel?: string;
  accessibilityLabel?: string;
  accessibilityState?: AccessibilityState;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useTheme();
  const onPaper = useLook() === 'paper';
  const off = disabled || busy;
  const fg = destructive ? c.danger : onPaper ? c.text : c.accentInk;
  return (
    <Tappable
      onPress={() => { haptic.tap(); onPress(); }}
      disabled={off}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ ...accessibilityState, disabled: !!off, busy: !!busy }}
      restOpacity={disabled && !busy ? 0.45 : 1}
      scaleTo={0.97}
      inGhost={unread ? undefined : 'waits'}
      style={[{ minHeight: MIN_TAP, flexDirection: 'row', alignItems: 'center' }, style]}
    >
      <Block style={{ minHeight: small ? MIN_TAP - space.s : MIN_TAP, flexShrink: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.xs, paddingHorizontal: space.l, paddingVertical: space.s, borderRadius: radius.pill, backgroundColor: destructive ? c.dangerFill : onPaper ? controlFill(c) : c.accentFill }}>
        {busy && busyLabel ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
            <WorkingMark />
            <Text style={{ ...type.subhead, color: c.textSecondary }}>{busyLabel}</Text>
          </View>
        ) : (
          <>
            {icon ? <Icon name={icon} size={16} color={fg} weight="semibold" /> : null}
            <Text style={{ ...type.subhead, fontWeight: '600', color: fg, flexShrink: 1 }}>{label}</Text>
            {chevron ? <Icon name={chevron === 'up' ? 'chevron.up' : 'chevron.down'} size={12} color={fg} weight="semibold" /> : null}
          </>
        )}
      </Block>
    </Tappable>
  );
}

/**
 * A small × that closes or removes the thing beside it (a notice, a queued word, a suggestion): a
 * 44pt target around a 14pt mark in the quiet gray. `label` says what it closes ("Remove kot").
 * The round gray button that closes a sheet is `SheetHeader`'s.
 */
export function CloseButton({ label, onPress, disabled, busy, style }: { label: string; onPress: () => void; disabled?: boolean; /** A spinner in place of the ×, while what it started runs. */ busy?: boolean; style?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  return (
    <Tappable
      onPress={() => { haptic.tap(); onPress(); }}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!(disabled || busy), busy: !!busy }}
      scaleTo={0.9}
      inGhost="waits"
      style={[{ minWidth: MIN_TAP, minHeight: MIN_TAP, alignItems: 'center', justifyContent: 'center' }, style]}
    >
      {busy ? <ActivityIndicator size="small" color={c.textSecondary} /> : <Icon name="xmark" size={14} color={c.textTertiary} weight="semibold" />}
    </Tappable>
  );
}

/**
 * A lifted card that says something has happened and opens it: a deck shared to Franki, new words
 * running low, notes ready from Claude, vacation, reviews to do first. An icon, the news, a line
 * on what a tap does, then a close button when it can be dismissed or a chevron when it can't.
 * The caller wraps it in `Reveal` where it should fade in.
 */
export function Banner({ icon, iconColor, busy, title, hint, onPress, onDismiss, dismissLabel = 'Dismiss', accessibilityHint, action }: {
  icon: SFSymbol;
  iconColor: string;
  /** Something is under way: the turning mark replaces the icon. */
  busy?: boolean;
  title: string;
  hint: string;
  onPress: () => void;
  onDismiss?: () => void;
  /** What VoiceOver says for the close button ("Dismiss until tomorrow"). */
  dismissLabel?: string;
  accessibilityHint?: string;
  /** Something to do about it without opening it: a small button under the words. */
  action?: { label: string; onPress: () => void };
}) {
  const c = useTheme();
  return (
    <View style={{ borderRadius: radius.l, ...smooth, backgroundColor: c.surface, borderColor: c.border, borderWidth: hairline, ...lift(c, 'high') }}>
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      <Tappable
        onPress={() => { haptic.tap(); onPress(); }}
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${hint}`}
        accessibilityHint={accessibilityHint}
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 56, paddingVertical: space.m, paddingLeft: space.l, paddingRight: onDismiss ? 0 : space.l }}
      >
        {busy ? (
          <View style={{ width: 22, alignItems: 'center' }}><WorkingMark color={iconColor} /></View>
        ) : (
          <Icon name={icon} size={22} color={iconColor} />
        )}
        <View style={{ flex: 1 }}>
          <Text numberOfLines={2} style={{ ...type.callout, color: c.text }}>{title}</Text>
          <Text style={{ ...type.footnote, color: c.textSecondary }}>{hint}</Text>
        </View>
        {onDismiss ? null : <Icon name="chevron.right" size={14} color={c.textTertiary} weight="semibold" />}
      </Tappable>
      {onDismiss ? (
        <CloseButton label={dismissLabel} onPress={onDismiss} style={{ marginRight: space.xs }} />
      ) : null}
    </View>
    {action ? (
      // In line with the words, past the icon.
      <TextButton label={action.label} onPress={action.onPress} style={{ alignSelf: 'flex-start', marginLeft: space.l + 22 + space.m, marginBottom: space.s }} />
    ) : null}
    </View>
  );
}

/**
 * A row in a `Group` that shows something rather than opening it: a label, a symbol before it if
 * any, and what's at its end (a status, a count) as children. The line above it starts at the
 * label, as in every other group. VoiceOver reads the row as one.
 */
export function ValueRow({ label, icon, first, children }: { label: string; icon?: { name: SFSymbol; color: string }; first?: boolean; children?: React.ReactNode }) {
  const c = useTheme();
  return (
    <View accessible style={{ minHeight: MIN_TAP + space.m, flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.s, paddingHorizontal: space.l }}>
      {first ? null : <Divider inset={space.l + (icon ? VALUE_ICON + space.m : 0)} />}
      {icon ? <Icon name={icon.name} size={VALUE_ICON} color={icon.color} /> : null}
      <Text style={{ ...type.body, color: c.text, flex: 1 }}>{label}</Text>
      {children}
    </View>
  );
}
const VALUE_ICON = 18;

/**
 * A row in a `Group` with a check circle, for picking several (`CheckRow` is a checkmark, for picking
 * one): tapping it checks it or takes the check off. `big` is a cram lesson's, for a glance
 * mid-conversation. The label is often a word in the language being learned, so it takes Thai's
 * taller line where it needs one.
 */
export function CheckboxRow({ label, detail, checked, onPress, first, big, color, trailing, disabled, labelSize, accessibilityLabel }: {
  label: string;
  detail?: string;
  checked: boolean;
  onPress: () => void;
  first?: boolean;
  big?: boolean;
  /** The check's fill when on: the accent, unless this says otherwise (lesson mode's green). */
  color?: string;
  /** Something small after the text ("Saving"). */
  trailing?: React.ReactNode;
  disabled?: boolean;
  /** Replaces the label's size and line height (a cram's text size, for a label in the cram's language). */
  labelSize?: { fontSize: number; lineHeight: number };
  /** What VoiceOver says when the label and detail leave something out (what `trailing` shows). */
  accessibilityLabel?: string;
}) {
  const c = useTheme();
  const onPaper = useLook() === 'paper';
  return (
    <HoverPressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled: !!disabled }}
      accessibilityLabel={accessibilityLabel ?? (detail ? `${label}, ${detail}` : label)}
      style={({ pressed }) => ({
        minHeight: MIN_TAP + (big ? space.l : space.m), flexDirection: 'row', alignItems: 'center', gap: space.m,
        paddingVertical: big ? space.m : space.s + 2, paddingHorizontal: space.l, backgroundColor: pressed ? c.fill : onPaper ? c.bg : c.surface,
      })}
    >
      {first ? null : <Divider inset={space.l} />}
      <Icon name={checked ? 'checkmark.circle.fill' : 'circle'} size={big ? 26 : 22} color={checked ? color ?? c.accent : c.textTertiary} weight="regular" />
      <View style={{ flex: 1, gap: space.xs }}>
        <Text style={{ ...(big ? type.headline : type.body), ...labelSize, color: checked && big ? c.textSecondary : c.text }}>{label}</Text>
        {detail ? <Text numberOfLines={2} style={{ ...(big ? type.subhead : type.footnote), color: c.textSecondary }}>{detail}</Text> : null}
      </View>
      {trailing}
    </HoverPressable>
  );
}

/**
 * Something added that a tap takes back out (a tag, a word added to a lesson, a phrase caught in a
 * cram lesson): its text in the gold ink on the gold tint, a line after it if any, and a ×.
 * `labelStyle` replaces the label's size (a cram's text size); a word in the language being
 * learned takes Thai's taller line where it needs one.
 */
export function RemovableChip({ label, detail, onRemove, accessibilityLabel, labelStyle }: { label: string; detail?: string; onRemove: () => void; accessibilityLabel?: string; labelStyle?: TextStyle }) {
  const c = useTheme();
  return (
    <Tappable
      onPress={() => { haptic.tap(); onRemove(); }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? `Remove ${detail ? `${label}, ${detail}` : label}`}
      scaleTo={0.95}
      inGhost="block"
      hitSlop={{ top: 4, bottom: 4 }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs + 2, minHeight: 36, paddingVertical: space.xs, paddingLeft: space.m, paddingRight: space.s, borderRadius: radius.pill, backgroundColor: c.accentFill }}
    >
      <Text style={{ ...type.subhead, ...labelStyle, color: c.accentInk }}>{label}</Text>
      {detail ? <Text style={{ ...type.caption, color: c.textSecondary }}>{detail}</Text> : null}
      <Icon name="xmark" size={12} color={c.accentInk} weight="semibold" />
    </Tappable>
  );
}

/** A grouped block of content on a screen, the way iOS Settings groups its rows. */
export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  return (
    <View style={[{ backgroundColor: c.surface, borderColor: c.border, borderWidth: hairline, borderRadius: radius.l, ...smooth, padding: space.l, gap: space.m }, style]}>
      {children}
    </View>
  );
}

function Overline({ children, paddingTop, unread }: { children: React.ReactNode; paddingTop?: number; unread?: boolean }) {
  const c = useTheme();
  // A heading is always there, so a skeleton draws it for real unless what it says is still loading.
  const Drawn = unread ? Unread : Real;
  if (useLook() === 'paper') return <Drawn><Text accessibilityRole="header" style={{ ...type.sheetTitle, color: c.text, paddingTop }}>{children}</Text></Drawn>;
  return <Drawn><Text accessibilityRole="header" style={{ ...type.overline, color: c.textSecondary, paddingHorizontal: space.l, paddingTop }}>{children}</Text></Drawn>;
}

/** A small all-caps label over a group of rows (on paper, a bold heading), for a page whose children are all spaced the same (see `Section`). */
export function SectionTitle({ children, unread }: { children: React.ReactNode; /** What it says is still loading, so a skeleton draws it gray. */ unread?: boolean }) {
  return <Overline paddingTop={space.s} unread={unread}>{children}</Overline>;
}

/** The gap between `Section`s in a page's scroll content: wider than the 8 inside one, so each reads as a unit. */
export const SECTION_GAP = space.xl;

/**
 * A title, the group of rows it names and the line explaining them, kept 8 apart so they read as one
 * unit. A page made of `Section`s sets `gap: SECTION_GAP` on its scroll content, so the space between
 * units is wider than the space inside one. A flat column at one gap can't say which block a `Help`
 * line belongs to: it is as far from the group above as from the one below.
 */
export function Section({ title, unread, footer, children }: { title?: string; /** What the title says is still loading, so a skeleton draws it gray. */ unread?: boolean; /** The `Help` for the rows above it, lined up with their text. */ footer?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <View style={{ gap: space.s }}>
      {title ? <Overline unread={unread}>{title}</Overline> : null}
      {children}
      {footer ? <InLine>{footer}</InLine> : null}
    </View>
  );
}

/** A line explaining a control or a screen, in the quieter color. */
export function Help({ children }: { children: React.ReactNode }) {
  const c = useTheme();
  return <Text style={{ ...type.subhead, color: c.textSecondary, lineHeight: 21 }}>{children}</Text>;
}

/** What the last import, backup or move did: its result, then any warnings under it. */
export function MessageList({ lines }: { lines: string[] }) {
  const c = useTheme();
  if (!lines.length) return null;
  return (
    <Card style={{ gap: space.s }}>
      {lines.map((l, i) => (
        <Text key={i} style={{ ...type.subhead, color: i === 0 ? c.text : c.textSecondary }}>{l}</Text>
      ))}
    </Card>
  );
}

/** A checked answer's box: filled with the verdict's color, with what reads on it. */
export function toneLook(c: Colors, tone: 'good' | 'near' | 'bad') {
  return { backgroundColor: { good: c.good, near: c.hard, bad: c.again }[tone], color: tone === 'near' ? c.onHard : c.onRating };
}

/**
 * A labelled text field, for a form on a Card. The label is also what VoiceOver reads for it. The
 * field outlines in the accent while it's being typed in. `ref` reaches the TextInput (React 19
 * passes it as a prop). `keyboardLanguage` is the language the answer is typed in (a speech tag, ru-RU):
 * the field opens on that language's keyboard when the person has it, and a Thai one has Thai's room
 * from the start (kit's `TextInput`).
 * `code` sets it in the system's monospaced face, for a card template or styling.
 * On paper, and on the table over the buttons, the box is a lighter one with an edge. `open` leaves the box out there, for a form that is all fields
 * (the note editor): the label sits over what's typed, with a line above each, and it colors while it's typed in.
 */
export function Field({ label, error, warn, marking, ref, onFocus, onBlur, keyboardLanguage, code, compact, tone, locked, open, trailing, unread, besideButton, ...input }: TextInputProps & { label: string; /** Which field it is is still loading, so a skeleton draws the label gray too. */ unread?: boolean; error?: boolean; /** The answer earned a second try. */ warn?: boolean; /** That second try is for a mark: the box is drawn as its letters (MarkBox.tsx). */ marking?: boolean; keyboardLanguage?: string; code?: boolean; /** Fills the box once its answer is checked: right, only an accent off, or wrong. */ tone?: 'good' | 'near' | 'bad'; /** An answer already checked: typing is ignored and the caret hidden, but the box stays editable, since iOS drops the keyboard when one stops being. */ locked?: boolean; /** Draws no label line (VoiceOver still reads it), for a field whose placeholder says the same, where height is short. */ compact?: boolean; /** No box around it on paper. */ open?: boolean; /** A round button in the box, at its right (the microphone). */ trailing?: React.ReactNode; /** Shares a row with a `Button`, so takes its corners. */ besideButton?: boolean; ref?: React.Ref<TextInputInstance> }) {
  const c = useTheme();
  const look = useLook();
  const onPaper = look === 'paper';
  const noKeyboard = useMissingKeyboard(keyboardLanguage);
  const dark = useColorScheme() === 'dark';
  const [focused, setFocused] = React.useState(false);
  const row = onPaper && !!open;
  const LabelIn = unread ? Unread : Real;
  // On the table it is as light as the cards there, and as tall as the microphone beside it.
  const onTable = look === 'table';
  const light = onPaper || onTable;
  const labelColor = row && error ? c.danger : row && focused ? c.accentInk : c.textSecondary;
  const box: TextStyle = row
    ? { paddingHorizontal: 0, paddingTop: 0, paddingBottom: space.s, minHeight: MIN_TAP - space.m }
    : {
      backgroundColor: tone ? toneLook(c, tone).backgroundColor : light ? c.surface : c.fill, ...smooth,
      borderColor: error ? c.danger : warn ? c.warning : focused && !tone ? c.accent : light && !tone ? c.controlEdge : 'transparent', borderWidth: 1.5, borderRadius: radius.m,
      ...(besideButton ? buttonShape(c) : null),
      paddingHorizontal: space.m, paddingVertical: space.s, minHeight: trailing || onTable ? MIN_TAP + space.s : MIN_TAP,
      ...(trailing ? { paddingRight: MIN_TAP + space.s + space.xs } : null),
    };
  // The field's own ref too, so a tap on one of its letters can give it the keyboard.
  const own = React.useRef<TextInputInstance | null>(null);
  const both = React.useCallback((field: TextInputInstance | null) => {
    own.current = field;
    if (typeof ref === 'function') ref(field); else if (ref) ref.current = field;
  }, [ref]);
  const typed = (
    <TextInput
      ref={both}
      accessibilityLabel={label}
      placeholderTextColor={c.textTertiary}
      selectionColor={c.accent}
      keyboardAppearance={dark ? 'dark' : 'light'}
      // With no box, what's typed is shorter than a finger: a tap on its label counts too.
      hitSlop={row ? { top: space.xl } : undefined}
      {...input}
      {...(locked ? { onChangeText: undefined, onChange: undefined, caretHidden: true } : null)}
      keyboardLanguage={keyboardLanguage}
      onFocus={(e) => { setFocused(true); onFocus?.(e); }}
      onBlur={(e) => { setFocused(false); onBlur?.(e); }}
      style={{
        ...type.body, color: tone ? toneLook(c, tone).color : c.text, ...box,
        ...(code ? { fontFamily: 'Menlo', fontSize: type.callout.fontSize } : null),
      }}
    />
  );
  return (
    <View style={{ gap: row ? 0 : space.xs, paddingTop: row ? space.s : 0 }}>
      {row ? <Divider inset={0} end={0} /> : null}
      {compact ? null : <LabelIn><Text style={{ ...(onPaper ? { ...type.footnote, fontWeight: '600' as const } : type.subhead), color: labelColor }}>{label}</Text></LabelIn>}
      {/* Always in this view, so a button that turns up later doesn't draw the field anew and drop its keyboard. */}
      <View>
        <MarkBox on={!!marking && !locked} text={input.value ?? ''} language={keyboardLanguage} onChange={(text) => input.onChangeText?.(text)} focus={() => own.current?.focus()} note="Tap a shaded letter to change it.">
          <Unread>{typed}</Unread>
        </MarkBox>
        {trailing ? <View pointerEvents="box-none" style={{ position: 'absolute', top: 0, bottom: 0, right: space.xs, justifyContent: 'center' }}>{trailing}</View> : null}
      </View>
      {noKeyboard ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{noKeyboard}</Text> : null}
    </View>
  );
}

/**
 * A choice among many (every deck, every note type): one row showing the choice, which opens a
 * list of the options. A name with `::` in it is a subdeck, shown by its last part, indented. Use
 * `Chip`s only for a handful of choices. On paper it is a row like a setting's, the label at its left;
 * `first` leaves out the line above it there.
 */
export function Select({ label, options, value, onChange, first }: { label: string; options: string[]; value: string; onChange: (v: string) => void; first?: boolean }) {
  const c = useTheme();
  const onPaper = useLook() === 'paper';
  const [open, setOpen] = React.useState(false);
  const toggle = (next: boolean) => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpen(next);
  };
  return (
    <View style={{ gap: onPaper ? 0 : space.xs }}>
      {onPaper && !first ? <Divider inset={0} end={0} /> : null}
      {onPaper ? null : <Real><Text style={{ ...type.subhead, color: c.textSecondary }}>{label}</Text></Real>}
      <Hoverable effect="highlight">
      <Pressable
        onPress={() => { haptic.select(); toggle(!open); }}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value || 'none'}`}
        accessibilityState={{ expanded: open }}
        style={({ pressed }) => ({
          flexDirection: 'row', alignItems: 'center', gap: onPaper ? space.m : space.s, paddingVertical: space.s, ...smooth, borderRadius: radius.m, opacity: pressed ? 0.7 : 1,
          ...(onPaper ? { minHeight: MIN_TAP + space.xs } : { minHeight: MIN_TAP, paddingHorizontal: space.m, backgroundColor: c.fill }),
        })}
      >
        {onPaper ? <Real><Text style={{ ...type.body, color: c.text }}>{label}</Text></Real> : null}
        <Unread><Text style={{ ...type.body, color: onPaper ? c.textSecondary : c.text, flex: 1, textAlign: onPaper ? 'right' : undefined }}>{value || 'Choose'}</Text></Unread>
        <Icon name={onPaper ? 'chevron.down' : 'chevron.up.chevron.down'} size={14} color={c.textSecondary} weight="semibold" />
      </Pressable>
      </Hoverable>
      {open ? (
        <View style={{ backgroundColor: c.fill, borderRadius: radius.m, ...smooth, overflow: 'hidden', marginBottom: onPaper ? space.s : 0 }}>
          {options.map((o, i) => {
            const parts = o.split('::');
            const selected = o === value;
            return (
              <Hoverable key={o} effect="highlight">
              <Pressable
                onPress={() => { haptic.select(); onChange(o); toggle(false); }}
                accessibilityRole="button"
                accessibilityLabel={o}
                accessibilityState={{ selected }}
                style={({ pressed }) => ({
                  flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: MIN_TAP, paddingVertical: space.s,
                  paddingLeft: space.m + (parts.length - 1) * space.l, paddingRight: space.m, backgroundColor: pressed ? c.border : 'transparent',
                })}
              >
                {i === 0 ? null : <Divider inset={space.m} end={0} />}
                <Text style={{ ...type.body, color: selected ? c.accent : c.text, flex: 1, fontWeight: selected ? '600' : undefined }}>{parts[parts.length - 1]}</Text>
                {selected ? <Icon name="checkmark" size={16} color={c.accent} weight="semibold" /> : null}
              </Pressable>
              </Hoverable>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}

/** A choice among a few (a deck, a note type): pill-shaped, filled when chosen. On the card table one that isn't chosen is a shade of the gold, with no edge. */
export function Chip({ label, icon, selected = false, tight, onPress, disabled, accessibilityLabel, accessibilityLanguage, accessibilityState }: {
  label: string;
  /** An SF Symbol before the label. */
  icon?: SFSymbol;
  /** A choice that's on. Leave it off for a suggestion that fills something in when tapped (a topic, a question to ask). */
  selected?: boolean;
  /** Narrower sides, for a row of several that should stay on one line on a phone. */
  tight?: boolean;
  onPress: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  /** The label's language, for a word in the language being learned (it also picks the font). */
  accessibilityLanguage?: string;
  accessibilityState?: AccessibilityState;
}) {
  const c = useTheme();
  const look = useLook();
  const on = look === 'plain' ? c.accent : c.button;
  const onInk = look === 'plain' ? c.onAccent : c.onButton;
  const edge = { plain: c.controlEdge, table: 'transparent', paper: c.raisedEdge, cover: c.border, marked: c.border }[look];
  return (
    <Tappable
      onPress={() => { haptic.select(); onPress(); }}
      disabled={disabled}
      restOpacity={disabled ? 0.45 : 1}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ ...accessibilityState, selected, disabled: !!disabled }}
      scaleTo={0.95}
      inGhost="block"
      hitSlop={{ top: 4, bottom: 4 }}
      style={{
        minHeight: 36, justifyContent: 'center', flexDirection: icon ? 'row' : undefined, alignItems: icon ? 'center' : undefined, gap: icon ? space.xs : undefined, paddingHorizontal: tight ? space.s + 2 : space.m + 2, paddingVertical: space.xs, borderRadius: radius.pill,
        backgroundColor: selected ? on : look === 'table' ? c.fill : c.surface, borderWidth: 1, borderColor: selected ? on : edge,
      }}
    >
      {icon ? <Icon name={icon} size={13} color={selected ? onInk : c.text} weight="semibold" /> : null}
      <Text accessibilityLanguage={accessibilityLanguage} style={{ ...type.subhead, color: selected ? onInk : c.text, fontWeight: selected || look !== 'plain' ? '600' : '400' }}>{label}</Text>
    </Tappable>
  );
}

/**
 * A row of equal segments, one of them chosen: a speed, a length, a text type. iOS's own segmented
 * control, so the thumb slides, it follows the system's look and text size, and VoiceOver treats it
 * as the system's. It can't dim one segment, so options with `disabled` use the drawn one below.
 */
export function Segments<T extends string | number>(props: {
  /** `disabled`: shown dimmed and not tappable, for a choice that can't be made right now. */
  options: { value: T; label: string; accessibilityLabel?: string; disabled?: boolean }[];
  value: T;
  onChange: (value: T) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useTheme();
  const dark = useColorScheme() === 'dark';
  const { options, value, onChange, style } = props;
  // Nothing is chosen while the choice is being read: no segment has this value.
  if (useUnread()) return <Real><Segments {...props} value={'' as T} /></Real>;
  if (options.some((o) => o.disabled)) return <DrawnSegments {...props} />;
  return (
    <View style={style}>
      <Host matchContents={{ vertical: true }} colorScheme={dark ? 'dark' : 'light'} seedColor={c.accent} style={{ alignSelf: 'stretch' }}>
        <Picker
          modifiers={[pickerStyle('segmented')]}
          selection={value}
          onSelectionChange={(v: T) => { if (v !== value) haptic.select(); onChange(v); }}
        >
          {options.map((o) => (
            <SwiftText key={o.value} modifiers={[tag(o.value), ...(o.accessibilityLabel ? [accessibilityLabel(o.accessibilityLabel)] : [])]}>{o.label}</SwiftText>
          ))}
        </Picker>
      </Host>
    </View>
  );
}

/** The segmented control drawn by hand, for a row with a segment that has to be dimmed. */
function DrawnSegments<T extends string | number>({ options, value, onChange, style }: {
  options: { value: T; label: string; accessibilityLabel?: string; disabled?: boolean }[];
  value: T;
  onChange: (value: T) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useTheme();
  return (
    <View accessibilityRole="radiogroup" style={[{ flexDirection: 'row', backgroundColor: c.fill, borderRadius: radius.s, ...smooth, padding: 2 }, style]}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Hoverable key={o.value} effect={o.disabled ? 'none' : 'highlight'}>
          <Pressable
            onPress={() => { if (!selected) haptic.select(); onChange(o.value); }}
            disabled={o.disabled}
            accessibilityRole="radio"
            accessibilityState={{ selected, disabled: o.disabled }}
            accessibilityLabel={o.accessibilityLabel ?? o.label}
            hitSlop={{ top: 4, bottom: 4 }}
            style={{ flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 36, borderRadius: radius.s - 2, ...smooth, backgroundColor: selected ? c.surface : 'transparent', opacity: o.disabled ? 0.4 : 1 }}
          >
            <Text style={{ ...type.subhead, fontWeight: '600', color: selected ? c.text : c.textSecondary }}>{o.label}</Text>
          </Pressable>
          </Hoverable>
        );
      })}
    </View>
  );
}

/**
 * How far through a session or a drill is, as a thin line: Review's under its header, a quiz's over
 * its question. The fill eases to each new value (at once with Reduce Motion). `value` is 0 to 1.
 */
export function ProgressBar({ value, label = 'Progress through this session', style }: { value: number; label?: string; style?: StyleProp<ViewStyle> }) {
  const c = useTheme();
  // On paper the table's own gold track would read as a bar already full.
  const track = useLook() === 'paper' ? c.fill : c.cards?.back ?? c.fill;
  const reduce = useReduceMotion();
  // On the UI thread: a JS-driven width was reapplied at its old value by a React commit landing mid-animation
  // (an answer sets several states in a row), so the bar jumped back for a frame and then went on.
  const v = useSharedValue(Math.min(1, Math.max(0, value)));
  useEffect(() => {
    const to = Math.min(1, Math.max(0, value));
    v.value = reduce ? to : withTiming(to, { duration: 320, easing: Easing.out(Easing.cubic) });
  }, [value, reduce]); // eslint-disable-line react-hooks/exhaustive-deps
  const fill = useAnimatedStyle(() => ({ width: `${v.value * 100}%` }));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(value * 100) }}
      style={[{ height: c.cards ? 6 : 4, borderRadius: radius.pill, backgroundColor: track, overflow: 'hidden' }, style]}
    >
      <Reanimated.View style={[{ height: '100%', borderRadius: radius.pill, backgroundColor: c.accent }, fill]} />
    </View>
  );
}

/** Where an answer choice stands: not answered yet, the right one, the one picked wrongly, or another after answering. */
export type AnswerState = 'open' | 'right' | 'wrong' | 'other';

/**
 * The box of a quiz's answer choice, spread into its style: the same in every quiz, a pill grid or
 * a list of rows. The right answer is tinted green and the wrong pick red. The border is the same
 * width in every state, so answering doesn't shift the choice's text.
 */
export function answerLook(c: Colors, state: AnswerState) {
  return {
    borderRadius: radius.m + 2, ...smooth, borderWidth: 1.5,
    backgroundColor: state === 'right' ? c.goodFill : state === 'wrong' ? c.dangerFill : c.surface,
    borderColor: state === 'right' ? c.countDue : state === 'wrong' ? c.danger : c.border,
  } as const;
}

/**
 * A reading as a bar: a share known, a chance of remembering, how far a lesson has played. 6 high
 * with round ends wherever it appears. `value` is 0 to 1. A session's or a drill's progress is
 * `ProgressBar`. With `label`, VoiceOver reads it as a progress bar; leave it off where the
 * surrounding row already says the number. `track` is for a bar on a tinted surface, where the
 * usual fill wouldn't show. `before` draws the start of the fill, up to that share, in its own color:
 * what was already there, beside what `value` adds to it.
 */
export function Meter({ value, color, width, track, label, style, before }: { value: number; color: string; width?: number; track?: string; label?: string; style?: StyleProp<ViewStyle>; before?: { value: number; color: string } }) {
  const c = useTheme();
  // How far it is isn't known while it loads, so only the track shows.
  const unread = useUnread();
  const share = unread ? 0 : Math.max(0, Math.min(1, value));
  const start = unread || !before ? 0 : Math.max(0, Math.min(share, before.value));
  return (
    <View
      accessible={label ? true : undefined}
      accessibilityRole={label ? 'progressbar' : undefined}
      accessibilityLabel={label}
      accessibilityValue={label ? { min: 0, max: 100, now: Math.round(share * 100) } : undefined}
      style={[{ height: 6, width, borderRadius: radius.pill, backgroundColor: track ?? c.fill, overflow: 'hidden' }, style]}
    >
      <View style={{ width: `${share * 100}%`, height: '100%', borderRadius: radius.pill, backgroundColor: color }} />
      {start ? <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${start * 100}%`, backgroundColor: before?.color }} /> : null}
    </View>
  );
}

/**
 * What a list or a page shows when there's nothing in it yet: an icon, a title saying so, a line on
 * how something gets there, and, as children, what to do about it (Buttons, a Help line). The same
 * everywhere a screen's whole list is empty; a search that matches nothing, or one empty part of a
 * page, says so in a line instead.
 */
export function EmptyState({ icon, title, body, children }: { icon: SFSymbol; title: string; body?: string; children?: React.ReactNode }) {
  const c = useTheme();
  return (
    <Card style={{ alignItems: 'center', paddingVertical: space.xl, gap: space.s }}>
      <Icon name={icon} size={40} color={c.textTertiary} weight="regular" />
      <Text accessibilityRole="header" style={{ ...type.title, color: c.text, marginTop: space.s, textAlign: 'center' }}>{title}</Text>
      {body ? <Text style={{ ...type.subhead, color: c.textSecondary, lineHeight: 21, textAlign: 'center' }}>{body}</Text> : null}
      {children ? <View style={{ alignSelf: 'stretch', gap: space.s, marginTop: space.m }}>{children}</View> : null}
    </Card>
  );
}

/**
 * A screen's title as a heading in its content, for a name the user wrote (a cram, a deck). The
 * native large title is one line and cuts a long name short; this wraps. Pass no `title` to `Screen`.
 */
export function PageTitle({ children }: { children: string }) {
  const c = useTheme();
  return <Text accessibilityRole="header" style={{ ...type.largeTitle, color: c.text }}>{children}</Text>;
}

/**
 * Why a screen couldn't load, with Try again, or a spinner for work with no shape to draw. A screen that's reading
 * its content shows its own rows in a `Ghost` (Ghost.tsx) instead. Fills the screen and centers itself.
 */
export function Loading({ error, onRetry }: { error?: string | null; onRetry?: () => void | Promise<unknown> }) {
  const c = useTheme();
  return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: space.xl, minHeight: 160 }}>
      {error ? <ErrorNote centered message={error} onRetry={onRetry} /> : <ActivityIndicator color={c.accent} accessibilityLabel="Loading" />}
    </View>
  );
}

/** An `ErrorNote`'s Try again. A retry that fails the same way leaves the same words on screen, so the wait is what shows it was tried. */
function RetryButton({ onRetry, style }: { onRetry: () => void | Promise<unknown>; style: StyleProp<ViewStyle> }) {
  const [busy, setBusy] = useState(false);
  const retry = () => {
    const trying = onRetry();
    if (!trying) return;
    setBusy(true);
    const done = () => setBusy(false);
    trying.then(done, done);
  };
  return <Button label="Try again" variant="secondary" busy={busy} onPress={retry} style={style} />;
}

/**
 * Something that failed, with Try again when there's something to retry. A message that opens with
 * "Couldn't <what>." shows that sentence as the title and the rest under it (`splitFailure`). The
 * card is for an error inside a screen; `centered` is for a screen with nothing else to show
 * (`Loading` uses it).
 */
export function ErrorNote({ message, onRetry, centered }: { message: string; /** Given back as a promise, Try again shows a spinner until it settles. */ onRetry?: () => void | Promise<unknown>; centered?: boolean }) {
  const c = useTheme();
  const { title, reason } = splitFailure(message);
  const words = (
    <>
      {title ? <Text style={{ ...type.headline, color: c.text, textAlign: centered ? 'center' : 'left' }}>{title}</Text> : null}
      <Text style={{ ...type.subhead, color: title ? c.textSecondary : c.danger, textAlign: centered ? 'center' : 'left' }}>{reason}</Text>
    </>
  );
  if (centered) {
    return (
      <View accessibilityRole="alert" style={{ alignItems: 'center', gap: space.xs, maxWidth: 320 }}>
        <Icon name="exclamationmark.triangle" size={40} color={c.danger} weight="regular" />
        <View style={{ gap: space.xs, alignItems: 'center', paddingTop: space.xs }}>{words}</View>
        {onRetry ? <RetryButton onRetry={onRetry} style={{ marginTop: space.m, alignSelf: 'stretch' }} /> : null}
      </View>
    );
  }
  return (
    <View
      accessibilityRole="alert"
      style={{
        flexDirection: 'row', alignItems: 'flex-start', gap: space.m, alignSelf: 'stretch', padding: space.m,
        borderRadius: radius.l, ...smooth, backgroundColor: c.dangerFill, borderWidth: hairline, borderColor: c.dangerEdge,
      }}
    >
      <View style={{ paddingTop: 2 }}><Icon name="exclamationmark.triangle" size={20} color={c.danger} /></View>
      <View style={{ flex: 1, gap: space.xs }}>
        {words}
        {onRetry ? <RetryButton onRetry={onRetry} style={{ marginTop: space.s }} /> : null}
      </View>
    </View>
  );
}
