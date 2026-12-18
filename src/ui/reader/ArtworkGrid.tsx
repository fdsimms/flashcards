import React from 'react';
import { ActivityIndicator, Image, useWindowDimensions, View } from 'react-native';
import type { GlossLanguage, TextStage } from '../../reader/api';
import { currentStep, textSteps } from '../../reader/making';
import { FLAG_IMAGES } from '../flagImages';
import { haptic } from '../haptics';
import { HoverPressable } from '../hover';
import { Icon, Tappable, Text, TextButton } from '../kit';
import { radius, smooth, space, type, useTheme } from '../theme';

/**
 * What Listen's Videos and Podcasts pages are built from: the shows, channels and playlists followed
 * as a grid of square artwork (three across, a dot for new ones), the videos added as a grid of
 * thumbnails, and the episodes added as rows with their artwork. A show or channel with no picture
 * is its tint and its title.
 */

const GAP = space.s;

/** The width of one of `across` tiles in a row that fills the screen between the page's margins. */
function useTileWidth(across: number): number {
  const { width } = useWindowDimensions();
  return Math.floor((width - 2 * space.l - GAP * (across - 1)) / across);
}

/** A heading with an action on its right (Add, Edit), as a CoverRow's is. */
export function SectionHeader({ title, action }: { title: string; action?: { label: string; accessibilityLabel?: string; onPress: () => void } | null }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m, paddingHorizontal: space.l }}>
      <Text accessibilityRole="header" style={{ ...type.title, fontSize: 20, color: c.text, flexShrink: 1 }}>{title}</Text>
      {action ? <TextButton label={action.label} accessibilityLabel={action.accessibilityLabel ?? action.label} onPress={action.onPress} /> : null}
    </View>
  );
}

/** Tiles that wrap onto as many rows as they need, inside the page's margins. */
export function TileGrid({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP, paddingHorizontal: space.l }}>{children}</View>;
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
export function FindField({ label, accessibilityLabel, onPress }: { label: string; accessibilityLabel: string; onPress: () => void }) {
  const c = useTheme();
  return (
    <View style={{ paddingHorizontal: space.l }}>
      <Tappable
        onPress={() => { haptic.tap(); onPress(); }}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: 44, paddingHorizontal: space.m, borderRadius: radius.m, ...smooth, backgroundColor: c.fill }}
      >
        <Icon name="magnifyingglass" size={16} color={c.textSecondary} />
        <Text style={{ ...type.body, color: c.textSecondary, flexShrink: 1 }}>{label}</Text>
      </Tappable>
    </View>
  );
}

/**
 * A show, channel or playlist followed: its picture as a square, three to a row, with a dot when it
 * has something new. A touch and hold (`onLongPress`) offers more.
 */
export function ArtworkTile({ uri, title, tint, fresh, flag, onPress, onLongPress, accessibilityLabel }: {
  uri: string;
  title: string;
  tint: string;
  fresh: boolean;
  /** The language's flag, when the page lists several languages together. */
  flag?: LanguageMark;
  onPress: () => void;
  onLongPress?: () => void;
  accessibilityLabel: string;
}) {
  const c = useTheme();
  const size = useTileWidth(3);
  return (
    <HoverPressable
      hover="lift"
      onPress={() => { haptic.tap(); onPress(); }}
      onLongPress={onLongPress ? () => { haptic.select(); onLongPress(); } : undefined}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityActions={onLongPress ? [{ name: 'more', label: 'More' }] : undefined}
      onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'more') onLongPress?.(); }}
      style={({ pressed }) => ({ width: size, height: size, borderRadius: radius.m, ...smooth, overflow: 'hidden', backgroundColor: tint, opacity: pressed ? 0.75 : 1 })}
    >
      {uri ? (
        <Image source={{ uri }} accessibilityIgnoresInvertColors style={{ width: size, height: size }} />
      ) : (
        <View style={{ flex: 1, justifyContent: 'flex-end', padding: space.s + 2 }}>
          <Text numberOfLines={4} style={{ ...type.subhead, fontWeight: '800', color: c.text }}>{title}</Text>
        </View>
      )}
      {fresh ? (
        <View style={{ position: 'absolute', top: space.xs + 2, right: space.xs + 2, width: 14, height: 14, borderRadius: radius.pill, backgroundColor: c.countDue, borderWidth: 2, borderColor: c.bg }} />
      ) : null}
      {flag ? <FlagBadge flag={flag} /> : null}
    </HoverPressable>
  );
}

/** A video added: its thumbnail in 16:9, two to a row, with its title and channel under it. */
export function VideoTile({ uri, title, subtitle, tint, flag, onPress }: {
  uri: string;
  title: string;
  subtitle: string;
  tint: string;
  flag?: LanguageMark;
  onPress: () => void;
}) {
  const c = useTheme();
  const width = useTileWidth(2);
  return (
    <HoverPressable
      hover="lift"
      onPress={() => { haptic.tap(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={[title, subtitle, flag?.name].filter(Boolean).join('. ')}
      style={({ pressed }) => ({ width, gap: space.xs + 2, opacity: pressed ? 0.75 : 1 })}
    >
      <View style={{ width, height: Math.round((width * 9) / 16), borderRadius: radius.m, ...smooth, overflow: 'hidden', backgroundColor: tint }}>
        {uri ? <Image source={{ uri }} accessibilityIgnoresInvertColors style={{ width, height: Math.round((width * 9) / 16) }} /> : null}
        {flag ? <FlagBadge flag={flag} /> : null}
      </View>
      <Text numberOfLines={2} style={{ ...type.subhead, fontWeight: '600', color: c.text }}>{title}</Text>
      {subtitle ? <Text numberOfLines={1} style={{ ...type.footnote, color: c.textSecondary }}>{subtitle}</Text> : null}
    </HoverPressable>
  );
}

/** A video or an episode still being translated, shown where it will land and not tappable until it does. */
export function MakingTile({ title, stage }: { title: string; stage?: TextStage | null }) {
  const c = useTheme();
  const step = currentStep(textSteps(stage));
  return (
    <View accessible accessibilityLabel={`${title}. ${step}.`} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, marginHorizontal: space.l, padding: space.m, borderRadius: radius.m, ...smooth, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.controlEdge }}>
      <ActivityIndicator size="small" color={c.textSecondary} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={2} style={{ ...type.subhead, fontWeight: '600', color: c.text }}>{title}</Text>
        <Text style={{ ...type.footnote, color: c.textSecondary }}>{step}</Text>
      </View>
    </View>
  );
}

/** An episode added: its show's artwork, its title, then its show and its length, each on its own line. */
export function EpisodeRow({ uri, title, show, length, tint, flag, onPress, onLongPress }: {
  uri: string;
  title: string;
  show: string;
  length: string;
  tint: string;
  flag?: LanguageMark;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  const c = useTheme();
  return (
    <HoverPressable
      onPress={() => { haptic.tap(); onPress(); }}
      onLongPress={onLongPress ? () => { haptic.select(); onLongPress(); } : undefined}
      accessibilityRole="button"
      accessibilityLabel={[title, show, length, flag?.name].filter(Boolean).join('. ')}
      accessibilityActions={onLongPress ? [{ name: 'more', label: 'More' }] : undefined}
      onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'more') onLongPress?.(); }}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingHorizontal: space.l, paddingVertical: space.s, opacity: pressed ? 0.75 : 1 })}
    >
      <View style={{ width: 56, height: 56 }}>
        <View style={{ width: 56, height: 56, borderRadius: radius.s, ...smooth, overflow: 'hidden', backgroundColor: tint }}>
          {uri ? <Image source={{ uri }} accessibilityIgnoresInvertColors style={{ width: 56, height: 56 }} /> : null}
        </View>
        {flag ? <FlagBadge flag={flag} size={20} /> : null}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={2} style={{ ...type.body, fontWeight: '600', color: c.text }}>{title}</Text>
        {show ? <Text numberOfLines={1} style={{ ...type.footnote, color: c.textSecondary }}>{show}</Text> : null}
        <Text style={{ ...type.footnote, color: c.textSecondary }}>{length}</Text>
      </View>
    </HoverPressable>
  );
}
