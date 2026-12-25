import React from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { deckTint } from '../../core/deckBadge';
import type { SavedState } from '../../reader/downloads';
import type { TextStage } from '../../reader/api';
import { COVER_TITLE_SIZES, coverTitleSize } from '../../reader/browse';
import { currentStep, textSteps } from '../../reader/making';
import { Faded, Real, Unseen, useGhost } from '../Ghost';
import { haptic } from '../haptics';
import { Icon, Meter, Tappable, Text, TextButton } from '../kit';
import { BookBacking, HalfRound } from '../shapes';
import { LookContext, smooth, space, type, usePaper, useTheme, type Colors } from '../theme';
import { HoverPressable } from '../hover';
import { SHEET_PAD } from '../TableSheet';
import { SavedMark } from './SavedMark';

/** Which color is a thing's own (a story's or a text's id picks it), so it keeps it wherever it shows. */
const own = (key: string | number, colors: readonly string[]) => colors[deckTint(String(key), colors.length)];

/** The color of a book's cover, and of a show, channel or video on Listen while its picture isn't there. */
export function useCoverColor(key: string | number): string {
  return own(key, useTheme().covers);
}

/** A book's corners, its spine, and how far its pages show past the cover. */
const BOOK = {
  thumb: { back: 3, front: 6, spine: 5, pages: 2 },
  small: { back: 6, front: 14, spine: 8, pages: 3 },
  large: { back: 8, front: 22, spine: 11, pages: 4 },
} as const;
/** What a book needs around it for the pages at its right and its foot, which are drawn outside its box. */
const PAGES_ROOM = BOOK.small.pages + 1;

/** A book lying on the table or standing on the sheet: its cover, a darker spine, and its pages. What's on it takes a cover's colors (white words). */
export function BookShape({ color, size = 'small', style, children }: { color: string; size?: keyof typeof BOOK; style?: StyleProp<ViewStyle>; children?: React.ReactNode }) {
  const c = useTheme();
  const { back, front, spine, pages } = BOOK[size];
  const shape = { left: back, right: front, join: spine };
  // A book still loading is a gray one: its cover and its spine, with nothing written on it. Its pages are as ever.
  const loading = useGhost();
  const gray = usePaper().ghost;
  const cover = (
    <>
      <BookBacking {...shape} color={loading ? gray : color} />
      <HalfRound side="left" round={back} color={c.coverSpine} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: spine }} />
    </>
  );
  return (
    <View style={[{ paddingLeft: spine }, style]}>
      {c.cards ? (
        <>
          <BookBacking {...shape} out={pages + 1} color={c.cards.edge} />
          <BookBacking {...shape} out={pages} color={c.cards.under} />
        </>
      ) : null}
      {loading ? <Faded style={StyleSheet.absoluteFill}>{cover}</Faded> : cover}
      <LookContext.Provider value="cover"><Unseen>{children}</Unseen></LookContext.Provider>
    </View>
  );
}

/** A small blank book in a list's row, in the color its cover has on the shelf (`of` is what `useCoverColor` is given there). */
export function BookThumb({ of }: { of: string | number }) {
  return <BookShape color={useCoverColor(of)} size="thumb" style={{ width: 30, height: 40 }} />;
}

/** The margins of the words on a small book's cover. */
const FACE = { paddingVertical: space.m, paddingHorizontal: space.m - 2 } as const;

/**
 * The words on a book `width` wide: its kind small on top, the title, the title in English, and at the foot a
 * line about it and its length, with the mark for being on the iPhone.
 */
export function CoverFace({ width, sizes = COVER_TITLE_SIZES, kind, title, subtitle, meta, length, saved }: {
  width: number;
  /** The title's sizes, largest first: the first that keeps its longest word whole. */
  sizes?: readonly number[];
  kind: string;
  title: string;
  subtitle?: string;
  meta?: string;
  length?: string;
  saved?: SavedState | null;
}) {
  const c = useTheme();
  const { fontScale } = useWindowDimensions();
  const fontSize = coverTitleSize(title, (width - BOOK.small.spine - 2 * FACE.paddingHorizontal) / fontScale, sizes);
  return (
    <View style={{ ...FACE, flexGrow: 1, justifyContent: 'space-between', gap: space.m }}>
      <View style={{ gap: space.xs }}>
        <Text style={{ ...type.footnote, fontWeight: '600', color: c.textSecondary }}>{kind}</Text>
        <Text style={{ fontSize, lineHeight: Math.round(fontSize * 1.25), fontWeight: '700', color: c.text }}>{title}</Text>
        {subtitle ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{subtitle}</Text> : null}
      </View>
      {meta || length || saved ? (
        <View style={{ gap: space.xs }}>
          {meta ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{meta}</Text> : null}
          {length || saved ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.s }}>
              <Text style={{ ...type.footnote, color: c.textSecondary, flexShrink: 1 }}>{length ?? ''}</Text>
              {saved ? <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden><SavedMark state={saved} /></View> : null}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const WIDTH = 156;
/** Between a book and the bar under it, and the bar's height (`Meter`). */
const BAR_GAP = space.m + PAGES_ROOM;
const BAR = 6;
/** The least a book's height is: a story's stands a little taller than the rest, so a shelf isn't one flat line. */
const HEIGHT = { short: 164, tall: 176 } as const;

/** A text, a series or a book as a book in a `CoverRow`. No pictures: the color and the title are the cover. */
export function Cover({ color, kind, title, subtitle, meta, length, saved, progress, tall, width = WIDTH, onPress, onLongPress, accessibilityLabel }: {
  color: string;
  kind: string;
  title: string;
  /** The title in English, right under it; none when left out or empty. */
  subtitle?: string;
  meta?: string;
  length?: string;
  saved?: SavedState | null;
  /** 0 to 1, drawn as a bar under the book. Null keeps the bar's room, beside books that have one. */
  progress?: number | null;
  tall?: boolean;
  width?: number;
  onPress: () => void;
  onLongPress?: () => void;
  accessibilityLabel?: string;
}) {
  const c = useTheme();
  return (
    <HoverPressable hover="lift"
      onPress={() => { haptic.tap(); onPress(); }}
      onLongPress={onLongPress ? () => { haptic.select(); onLongPress(); } : undefined}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? [kind, title, meta].filter(Boolean).join('. ')}
      accessibilityActions={onLongPress ? [{ name: 'more', label: 'More' }] : undefined}
      onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'more') onLongPress?.(); }}
      style={({ pressed }) => ({ width, gap: BAR_GAP, opacity: pressed ? 0.75 : 1 })}
    >
      <BookShape color={color} style={{ minHeight: tall ? HEIGHT.tall : HEIGHT.short, flexGrow: 1 }}>
        <CoverFace width={width} kind={kind} title={title} subtitle={subtitle} meta={meta} length={length} saved={saved} />
      </BookShape>
      {progress === undefined ? null : progress === null ? <View style={{ height: BAR }} /> : <Meter value={progress} color={c.button} />}
    </HoverPressable>
  );
}

/** A row of books under a heading, with an action on the heading's right (See all, Play all). They stand on a shelf, but for a row with a bar under each. */
export function CoverRow({ title, action, bars, children }: {
  title: string;
  action?: { label: string; accessibilityLabel?: string; /** For a skeleton: the label itself is loaded (`TextButton`). */ unread?: boolean; onPress: () => void } | null;
  /** Each book has its own bar under it (how far a series or a book is read), so there's no shelf. */
  bars?: boolean;
  children: React.ReactNode;
}) {
  const c = useTheme();
  return (
    <View style={{ gap: space.s }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m, paddingHorizontal: SHEET_PAD }}>
        <Real><Text accessibilityRole="header" style={{ ...type.sheetTitle, color: c.text, flexShrink: 1 }}>{title}</Text></Real>
        {action ? (
          <TextButton unread={action.unread} label={action.label} accessibilityLabel={action.accessibilityLabel ?? action.label} onPress={action.onPress} />
        ) : null}
      </View>
      <View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: SHEET_PAD, gap: space.l, alignItems: bars ? 'stretch' : 'flex-end', paddingBottom: bars ? 0 : PAGES_ROOM }}
        >
          {children}
        </ScrollView>
        {bars ? null : <View style={{ height: SHELF, backgroundColor: c.cards?.back ?? c.border }} />}
      </View>
    </View>
  );
}

/** How thick the shelf the books stand on is. */
const SHELF = 7;

/** The dashed outline of a book that isn't there yet: one being written, or the way to add one. */
function outline(c: Colors) {
  const { back, front } = BOOK.small;
  return { borderTopLeftRadius: back, borderBottomLeftRadius: back, borderTopRightRadius: front, borderBottomRightRadius: front, ...smooth, minHeight: HEIGHT.short, padding: space.m, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.controlEdge } as const;
}

/** A text being written, or a pasted one being translated: shown where it'll land, and not tappable until it does. */
export function WritingCover({ title, kind, stage }: { title: string; kind: string; stage?: TextStage | null }) {
  const c = useTheme();
  const step = currentStep(textSteps(stage));
  return (
    <View accessible accessibilityLabel={`${title}. ${step}.`} style={{ ...outline(c), width: WIDTH, justifyContent: 'space-between', gap: space.m }}>
      <View style={{ gap: space.xs }}>
        <Text style={{ ...type.footnote, fontWeight: '600', color: c.textSecondary }}>{kind}</Text>
        <Text style={{ ...type.headline, color: c.text }}>{title}</Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
        <ActivityIndicator size="small" color={c.textSecondary} />
        <Text style={{ ...type.footnote, color: c.textSecondary, flexShrink: 1 }}>{step}</Text>
      </View>
    </View>
  );
}

/** The empty place at the end of a row, to add another there. */
export function AddCover({ label, overBar, onPress }: { label: string; /** The row has a bar under each book, so this stops where the books do. */ overBar?: boolean; onPress: () => void }) {
  const c = useTheme();
  return (
    <Tappable
      onPress={() => { haptic.tap(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{ ...outline(c), width: 112, marginBottom: overBar ? BAR_GAP + BAR : 0, alignItems: 'center', justifyContent: 'center', gap: space.s }}
    >
      <Icon name="plus" size={22} color={c.text} weight="semibold" />
      <Text style={{ ...type.subhead, fontWeight: '600', color: c.text, textAlign: 'center' }}>{label}</Text>
    </Tappable>
  );
}
