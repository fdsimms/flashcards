import React from 'react';
import { View } from 'react-native';
import type { PlayPill } from '../../reader/episodeRow';
import { haptic } from '../haptics';
import { HoverPressable } from '../hover';
import { Divider, Icon, Meter, Tag, Tappable, Text } from '../kit';
import { MIN_TAP, radius, smooth, space, type, useTheme } from '../theme';

/**
 * One episode in a show's list: when it came out, its name, and under it a play button that says how
 * long it is, how much is left, or Played, with the menu at the far end. The name gets the row's full
 * width. While selecting, the selection dot is at the trailing edge (where a paint drag picks rows,
 * src/core/paintSelect.ts) and the rest only shows.
 */
export function EpisodeRow({ first, title, date, status, pill, known, download, disabled, selecting, picked, onOpen, onPlay, onMenu, onPick }: {
  first: boolean;
  title: string;
  date: string;
  /** "Being prepared", "On Listen" or "No transcript". */
  status: string | null;
  pill: PlayPill | null;
  /** How much of it the deck knows. */
  known: { text: string; color: string; fill: string } | null;
  /** On this iPhone (no `text`) or on its way. */
  download: { text: string | null; spoken: string } | null;
  /** It can't be opened; `status` says why. */
  disabled: boolean;
  selecting: boolean;
  picked: boolean;
  onOpen: () => void;
  /** Absent for an episode with no audio. */
  onPlay?: () => void;
  onMenu?: () => void;
  onPick: () => void;
}) {
  const c = useTheme();
  const played = !!pill?.played;
  const spoken = [title, date, status, known?.text, download?.spoken, pill?.text].filter(Boolean).join('. ');
  const pillColor = played ? c.textSecondary : c.accentInk;
  return (
    // The row itself takes a tap anywhere; VoiceOver reads the text block and the buttons one by one.
    <HoverPressable
      accessible={false}
      onPress={onOpen}
      onLongPress={selecting ? undefined : onMenu}
      disabled={disabled}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.m, paddingHorizontal: space.l, backgroundColor: pressed ? c.fill : 'transparent' })}
    >
      {first ? null : <Divider inset={space.l} />}
      <View style={{ flex: 1, gap: space.xs }}>
        <View accessible accessibilityRole="button" accessibilityLabel={spoken} accessibilityState={{ disabled }} onAccessibilityTap={disabled ? undefined : onOpen} style={{ gap: space.xs }}>
          {date ? <Text style={{ ...type.overline, color: c.textSecondary }}>{date}</Text> : null}
          <Text style={{ ...type.body, color: disabled ? c.textTertiary : played ? c.textSecondary : c.text }}>{title}</Text>
          {status ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{status}</Text> : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: MIN_TAP }}>
          <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.s }}>
            {pill ? (
              <Tappable
                onPress={() => { haptic.tap(); onPlay?.(); }}
                onLongPress={onMenu}
                disabled={selecting || !onPlay}
                accessibilityRole="button"
                accessibilityLabel={`Play ${title}. ${pill.text}`}
                hitSlop={space.s}
                style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: 32, paddingHorizontal: space.m, borderRadius: radius.pill, ...smooth, backgroundColor: played || !onPlay ? c.fill : c.accentFill }}
              >
                {played ? <Icon name="checkmark" size={12} color={pillColor} weight="semibold" /> : onPlay ? <Icon name="play.fill" size={12} color={pillColor} weight="semibold" /> : null}
                <Text style={{ ...type.footnote, fontWeight: '600', color: onPlay ? pillColor : c.textSecondary, fontVariant: ['tabular-nums'] }}>{pill.text}</Text>
                {pill.share !== null ? <Meter value={pill.share} width={36} color={c.accent} track={c.border} style={{ height: 4 }} /> : null}
              </Tappable>
            ) : null}
            {known ? <Tag {...known} /> : null}
            {download?.text ? <Tag text={download.text} icon="arrow.down.circle" color={c.accentInk} fill={c.accentFill} /> : download ? (
              <View accessible accessibilityLabel={download.spoken}><Icon name="arrow.down.circle.fill" size={16} color={c.textSecondary} /></View>
            ) : null}
          </View>
          {onMenu && !selecting ? (
            <Tappable onPress={() => { haptic.tap(); onMenu(); }} accessibilityRole="button" accessibilityLabel={`More for ${title}`} style={{ width: MIN_TAP, height: MIN_TAP, alignItems: 'flex-end', justifyContent: 'center' }}>
              <Icon name="ellipsis" size={18} color={c.textTertiary} />
            </Tappable>
          ) : null}
        </View>
      </View>
      {selecting ? (
        <Tappable onPress={() => { haptic.tap(); onPick(); }} accessibilityRole="button" accessibilityLabel={picked ? `Deselect ${title}` : `Select ${title}`} accessibilityState={{ selected: picked }} style={{ width: MIN_TAP, height: MIN_TAP, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={picked ? 'checkmark.circle.fill' : 'circle'} size={22} color={c.accent} />
        </Tappable>
      ) : null}
    </HoverPressable>
  );
}
