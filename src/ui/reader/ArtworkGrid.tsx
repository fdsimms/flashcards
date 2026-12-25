import type { SFSymbol } from 'expo-symbols';
import React from 'react';
import { ActivityIndicator, Image, useWindowDimensions, View, type GestureResponderEvent } from 'react-native';
import type { GlossLanguage, TextStage } from '../../reader/api';
import { READABLE_WIDTH } from '../../core/wide';
import { currentStep, textSteps } from '../../reader/making';
import { FLAG_IMAGES } from '../flagImages';
import { Block, Real } from '../Ghost';
import { haptic } from '../haptics';
import { HoverPressable } from '../hover';
import { Divider, Icon, Tappable, Text, TextButton } from '../kit';
import { SHEET_PAD } from '../TableSheet';
import { MIN_TAP, radius, smooth, space, type, usePaper, useTheme } from '../theme';
import { useCoverColor } from './Cover';

/**
 * What Listen's Videos and Podcasts pages are built from: the shows, channels and playlists followed
 * as a grid of square artwork (three across, its name under it, a dot for new ones), the videos added as a grid of
 * thumbnails, and the episodes added as rows with their artwork. All of it lies on the sheet, and the
 * field that finds more is on the table over it.
 */

/** What picks a show's color while its artwork isn't there, the same wherever the show is. */
export const showColor = (feed: string): string => `show:${feed}`;

/** Between two tiles side by side, and between one row of them and the next. */
const GAP = { across: space.m, down: space.l };
/** How round a picture's corners are, by its size. */
const ROUND = { tile: radius.l + 2, thumbnail: radius.l - 2, row: radius.m } as const;

/** The width of one of `across` tiles in a row that fills the sheet between its margins. */
function useTileWidth(across: number): number {
  const { width } = useWindowDimensions();
  return Math.floor((Math.min(width, READABLE_WIDTH) - 2 * SHEET_PAD - GAP.across * (across - 1)) / across);
}

/** A square picture (a show's artwork, a channel's), or its own color with a microphone while it has none. */
export function Artwork({ uri, of, size }: { uri: string; /** What it's a picture of, which picks its color (`useCoverColor`). */ of: string | number; size: number }) {
  const color = useCoverColor(of);
  const c = useTheme();
  return (
    <Block style={{ width: size, height: size, borderRadius: ROUND.row, ...smooth, overflow: 'hidden', backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
      {uri ? <Image source={{ uri }} accessibilityIgnoresInvertColors style={{ width: size, height: size }} /> : <Icon name="mic.fill" size={Math.round(size / 3)} color={c.onRating} />}
    </Block>
  );
}

/** A heading with an action on its right (Add, Edit), as a CoverRow's is. */
export function SectionHeader({ title, action }: { title: string; action?: { label: string; accessibilityLabel?: string; onPress: () => void } | null }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m, paddingHorizontal: SHEET_PAD }}>
      <Real><Text accessibilityRole="header" style={{ ...type.sheetTitle, color: c.text, flexShrink: 1 }}>{title}</Text></Real>
      {action ? <TextButton label={action.label} accessibilityLabel={action.accessibilityLabel ?? action.label} onPress={action.onPress} /> : null}
    </View>
  );
}

/** Tiles that wrap onto as many rows as they need, inside the sheet's margins. */
export function TileGrid({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: GAP.across, rowGap: GAP.down, paddingHorizontal: SHEET_PAD }}>{children}</View>;
}

/** A language as a tile marks it: its flag, and its name for VoiceOver. */
export type LanguageMark = { language: GlossLanguage; name: string };

/** A language's flag on a corner of a tile or cover, for the pages listing every language together. */
function FlagBadge({ flag, size = 22 }: { flag: LanguageMark; size?: number }) {
  const c = useTheme();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{ position: 'absolute', right: space.xs, bottom: space.xs, width: size, height: size, borderRadius: radius.pill, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}
    >
      {/* The flag image the header's language button uses, never an emoji drawn as text. */}
      <Image source={FLAG_IMAGES[flag.language]} style={{ width: size - 4, height: size - 4 }} resizeMode="contain" />
    </View>
  );
}

/** The field that looks like a search box and opens the way to find and add one (Find a podcast, Find a channel). */
export function FindField({ label, onPress }: { label: string; onPress: () => void }) {
  const c = useTheme();
  const paper = usePaper();
  return (
    <Tappable
      onPress={() => { haptic.tap(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: MIN_TAP + 2, paddingVertical: space.s, paddingHorizontal: space.l, borderRadius: radius.xl, ...smooth, borderWidth: 1, borderColor: c.cards?.edge, backgroundColor: paper.bg }}
    >
      <Icon name="magnifyingglass" size={17} color={paper.textSecondary} />
      <Text style={{ ...type.body, color: paper.textSecondary, flexShrink: 1 }}>{label}</Text>
    </Tappable>
  );
}

/**
 * A show, channel or playlist followed: its picture as a square, three to a row, with a dot on its corner when it
 * has something new and its name under it.
 */
export function ArtworkTile({ uri, icon, title, of, fresh, flag, busy, onPress, accessibilityLabel }: {
  uri: string;
  /** Drawn while there's no picture. */
  icon: SFSymbol;
  title: string;
  /** What it's a picture of, which picks its color while it has none (`useCoverColor`). */
  of: string;
  fresh: boolean;
  /** The language's flag, when the page lists several languages together. */
  flag?: LanguageMark;
  /** Something from its menu is under way: a spinner over the picture, as over a video being prepared. */
  busy?: boolean;
  onPress: (e: GestureResponderEvent) => void;
  accessibilityLabel: string;
}) {
  const c = useTheme();
  const color = useCoverColor(of);
  const size = useTileWidth(3);
  return (
    <HoverPressable
      hover="lift"
      onPress={(e) => { haptic.tap(); onPress(e); }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ busy: !!busy }}
      style={({ pressed }) => ({ width: size, borderRadius: ROUND.tile, ...smooth, gap: space.xs + 2, opacity: pressed ? 0.75 : 1 })}
    >
      <View>
        <Block style={{ width: size, height: size, borderRadius: ROUND.tile, ...smooth, overflow: 'hidden', backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}>
          {uri ? <Image source={{ uri }} accessibilityIgnoresInvertColors style={{ width: size, height: size }} /> : <Icon name={icon} size={34} color={c.onRating} />}
          {busy ? (
            <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: c.videoScrim }}>
              <ActivityIndicator color={c.videoInk} />
            </View>
          ) : null}
        </Block>
        {fresh ? (
          <View style={{ position: 'absolute', top: -NEW / 3, right: -NEW / 3, width: NEW, height: NEW, borderRadius: radius.pill, backgroundColor: c.countDue, borderWidth: 2, borderColor: c.bg }} />
        ) : null}
        {flag ? <FlagBadge flag={flag} /> : null}
      </View>
      <Text numberOfLines={2} style={{ ...type.footnote, fontWeight: '600', color: c.text }}>{title}</Text>
    </HoverPressable>
  );
}

/** The dot for something new on a tile's corner. */
const NEW = 16;

/** A video added: its thumbnail in 16:9, two to a row, with its title and channel under it. */
export function VideoTile({ uri, title, subtitle, of, flag, onPress }: {
  uri: string;
  title: string;
  subtitle: string;
  /** What it's a picture of, which picks its color until the picture loads (`useCoverColor`). */
  of: number;
  flag?: LanguageMark;
  onPress: (e: GestureResponderEvent) => void;
}) {
  const c = useTheme();
  const color = useCoverColor(of);
  const width = useTileWidth(2);
  return (
    <HoverPressable
      hover="lift"
      onPress={(e) => { haptic.tap(); onPress(e); }}
      accessibilityRole="button"
      accessibilityLabel={[title, subtitle, flag?.name].filter(Boolean).join('. ')}
      style={({ pressed }) => ({ borderRadius: ROUND.thumbnail, ...smooth, width, gap: space.xs + 2, opacity: pressed ? 0.75 : 1 })}
    >
      <Block style={{ width, height: Math.round((width * 9) / 16), borderRadius: ROUND.thumbnail, ...smooth, overflow: 'hidden', backgroundColor: color }}>
        {uri ? <Image source={{ uri }} accessibilityIgnoresInvertColors style={{ width, height: Math.round((width * 9) / 16) }} /> : null}
        {flag ? <FlagBadge flag={flag} /> : null}
      </Block>
      <View style={{ gap: 2 }}>
        <Text numberOfLines={2} style={{ ...type.callout, fontWeight: '600', color: c.text }}>{title}</Text>
        {subtitle ? <Text numberOfLines={1} style={{ ...type.footnote, color: c.textSecondary }}>{subtitle}</Text> : null}
      </View>
    </HoverPressable>
  );
}

/** A video or an episode still being translated, shown where it will land and not tappable until it does. */
export function MakingTile({ title, stage }: { title: string; stage?: TextStage | null }) {
  const c = useTheme();
  const step = currentStep(textSteps(stage));
  return (
    <View accessible accessibilityLabel={`${title}. ${step}.`} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, marginHorizontal: SHEET_PAD, padding: space.m, borderRadius: radius.m, ...smooth, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.controlEdge }}>
      <ActivityIndicator size="small" color={c.textSecondary} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={2} style={{ ...type.subhead, fontWeight: '600', color: c.text }}>{title}</Text>
        <Text style={{ ...type.footnote, color: c.textSecondary }}>{step}</Text>
      </View>
    </View>
  );
}

/** An episode added: its show's artwork, its title, then its show and its length, each on its own line. */
export function EpisodeRow({ first, uri, title, show, length, of, flag, onPress }: {
  first?: boolean;
  uri: string;
  title: string;
  show: string;
  length: string;
  of: string | number;
  flag?: LanguageMark;
  onPress: (e: GestureResponderEvent) => void;
}) {
  const c = useTheme();
  return (
    <HoverPressable
      onPress={(e) => { haptic.tap(); onPress(e); }}
      accessibilityRole="button"
      accessibilityLabel={[title, show, length, flag?.name].filter(Boolean).join('. ')}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 74, paddingHorizontal: SHEET_PAD, paddingVertical: space.s, backgroundColor: pressed ? c.fill : 'transparent' })}
    >
      {first ? null : <Divider inset={SHEET_PAD} end={SHEET_PAD} />}
      <View>
        <Artwork uri={uri} of={of} size={56} />
        {flag ? <FlagBadge flag={flag} size={20} /> : null}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={2} style={{ ...type.headline, color: c.text }}>{title}</Text>
        {show ? <Text numberOfLines={1} style={{ ...type.footnote, color: c.textSecondary }}>{show}</Text> : null}
        <Text style={{ ...type.footnote, color: c.textSecondary }}>{length}</Text>
      </View>
      <Icon name="chevron.right" size={14} color={c.textTertiary} weight="semibold" />
    </HoverPressable>
  );
}
