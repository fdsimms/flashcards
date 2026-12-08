import React from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { deckTint } from '../../core/deckBadge';
import type { TextStage } from '../../reader/api';
import { currentStep, textSteps } from '../../reader/making';
import { haptic } from '../haptics';
import { Meter, Text, TextButton } from '../kit';
import { radius, smooth, space, type, useTheme, type Colors } from '../theme';
import { HoverPressable } from '../hover';

/** A cover's kind, small over its title ("Story", "Series"). */
export const COVER_KIND = { ...type.overline, fontSize: 11 } as const;
/** A cover's title. */
export const COVER_TITLE = { fontSize: 19, fontWeight: '800', lineHeight: 22 } as const;
/** A series' title at the head of its banner on the shelf and of its own page. */
export const SERIES_TITLE = { fontSize: 30, fontWeight: '800', lineHeight: 34 } as const;

/** The tint a cover takes: from what it's about (a story's or a text's id), so it keeps its color wherever it shows. */
export function useCoverTint(key: string | number): string {
  const c = useTheme();
  return c.deckTints[deckTint(String(key), c.deckTints.length)];
}

/**
 * A text or a story as a cover in a row that scrolls sideways: its kind small on top, its title
 * large, and a line at the foot (with a bar for how far through a season a story is). No pictures:
 * the tint and the title are the cover.
 */
export function Cover({ tint, kind, title, meta, metaColor, progress, width = 220, onPress, onLongPress, accessibilityLabel, subtitle, corner, children }: {
  tint: string;
  kind: string;
  title: string;
  meta?: string;
  metaColor?: string;
  /** 0 to 1, drawn as a bar over the meta line; none when null or left out. */
  progress?: number | null;
  width?: number;
  onPress: () => void;
  onLongPress?: () => void;
  accessibilityLabel?: string;
  /** The title in English, right under it; none when left out or empty. */
  subtitle?: string;
  /** Drawn in the top right corner, with the kind and title kept clear of it. */
  corner?: React.ReactNode;
  children?: React.ReactNode;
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
      style={({ pressed }) => ({
        width, minHeight: width < 200 ? 196 : 150, padding: space.m + 2, borderRadius: radius.l, ...smooth, backgroundColor: tint,
        justifyContent: 'space-between', gap: space.s, opacity: pressed ? 0.75 : 1,
      })}
    >
      <View style={{ gap: space.xs + 2, paddingRight: corner ? 22 + space.s : 0 }}>
        <Text style={{ ...COVER_KIND, color: c.textSecondary }}>{kind}</Text>
        <Text style={{ ...COVER_TITLE, color: c.text }}>{title}</Text>
        {subtitle ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{subtitle}</Text> : null}
      </View>
      {corner ? <View style={{ position: 'absolute', top: space.m + 2, right: space.m + 2 }}>{corner}</View> : null}
      <View style={{ gap: space.s }}>
        {children}
        {progress != null ? (
          <Meter value={progress} color={c.accent} track={c.border} />
        ) : null}
        {meta ? <Text style={{ ...type.footnote, color: metaColor ?? c.textSecondary }}>{meta}</Text> : null}
      </View>
    </HoverPressable>
  );
}

/** A row of covers under a heading, with an action on the heading's right (See all, Play all). */
export function CoverRow({ title, action, children }: {
  title: string;
  action?: { label: string; accessibilityLabel?: string; onPress: () => void } | null;
  children: React.ReactNode;
}) {
  const c = useTheme();
  return (
    <View style={{ gap: space.s }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m, paddingHorizontal: space.l }}>
        <Text accessibilityRole="header" style={{ ...type.title, fontSize: 20, color: c.text, flexShrink: 1 }}>{title}</Text>
        {action ? (
          <TextButton label={action.label} accessibilityLabel={action.accessibilityLabel ?? action.label} onPress={action.onPress} />
        ) : null}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: space.l, gap: space.s + 2 }}>
        {children}
      </ScrollView>
    </View>
  );
}

/** The dashed outline of a cover that isn't there yet: one being written, or the way to write or add one. */
export function placeholderCover(c: Colors) {
  return { width: 220, minHeight: 150, padding: space.m + 2, borderRadius: radius.l, ...smooth, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.controlEdge } as const;
}

/** A text being written, or a pasted one, a video or an episode being translated: shown where it'll land, and not tappable until it does. */
export function WritingCover({ title, kind, stage }: { title: string; kind: string; stage?: TextStage | null }) {
  const c = useTheme();
  return (
    <View accessible accessibilityLabel={`${title}. ${currentStep(textSteps(stage))}.`} style={{ ...placeholderCover(c), justifyContent: 'space-between' }}>
      <View style={{ gap: space.xs + 2 }}>
        <Text style={{ ...COVER_KIND, color: c.textSecondary }}>{kind}</Text>
        <Text style={{ ...COVER_TITLE, color: c.text }}>{title}</Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
        <ActivityIndicator size="small" color={c.textSecondary} />
        <Text style={{ ...type.footnote, color: c.textSecondary }}>{currentStep(textSteps(stage))}</Text>
      </View>
    </View>
  );
}
