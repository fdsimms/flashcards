import React from 'react';
import { useWindowDimensions, View } from 'react-native';
import type { PlayPill } from '../../reader/episodeRow';
import { haptic } from '../haptics';
import { HoverPressable } from '../hover';
import { Divider, Icon, Meter, Tappable, Text } from '../kit';
import { SelectionDot } from '../SelectionBar';
import { MIN_TAP, radius, smooth, space, type, useTheme } from '../theme';

/** The least room the name gets beside the play button, at the text's normal size. With less the button goes under it. */
const NAME_ROOM = 150;

/**
 * One episode in a show's list: its name, when it came out and how much of it is known, and at the right a play
 * button that says how long it is, how much is left (with the part played filled in), or Played. A touch and hold
 * opens its menu, as VoiceOver's More does. While selecting, the selection dot is in the button's place (where a
 * held drag picks rows, src/core/paintSelect.ts) and what the button said is with the date.
 */
export function EpisodeRow({ first, title, date, status, pill, known, download, disabled, selecting, picked, onOpen, onPlay, onMenu, onPick }: {
  first: boolean;
  title: string;
  date: string;
  /** "Being prepared", "Read along" or "No transcript"; `good` when it can be read along now. */
  status: { text: string; good?: boolean } | null;
  pill: PlayPill | null;
  /** How much of it the deck knows. */
  known: { text: string; color: string } | null;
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
  const { fontScale } = useWindowDimensions();
  const played = !!pill?.played;
  const spoken = [title, date, status?.text, known?.text, download?.spoken, pill?.text].filter(Boolean).join('. ');
  const small = { ...type.footnote, color: c.textSecondary } as const;
  return (
    // The row itself takes a tap anywhere; VoiceOver reads the text block and the buttons one by one.
    <HoverPressable
      accessible={false}
      onPress={onOpen}
      onLongPress={selecting ? undefined : onMenu}
      disabled={disabled}
      style={({ pressed }) => ({ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.m, rowGap: space.s, paddingVertical: space.m, paddingHorizontal: space.l, backgroundColor: pressed ? c.fill : 'transparent' })}
    >
      {first ? null : <Divider inset={space.l} />}
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel={spoken}
        accessibilityState={{ disabled }}
        onAccessibilityTap={disabled ? undefined : onOpen}
        accessibilityActions={onMenu && !selecting ? [{ name: 'more', label: 'More' }] : undefined}
        onAccessibilityAction={(e) => { if (e.nativeEvent.actionName === 'more') onMenu?.(); }}
        style={{ flexGrow: 1, flexShrink: 1, flexBasis: NAME_ROOM * fontScale, minHeight: MIN_TAP, justifyContent: 'center', gap: 2 }}
      >
        <Text style={{ ...type.body, color: disabled ? c.textTertiary : played ? c.textSecondary : c.text }}>{title}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.m }}>
          {date ? <Text style={small}>{date}</Text> : null}
          {known ? <Text style={{ ...small, fontWeight: '600', color: known.color }}>{known.text}</Text> : null}
          {download?.text ? <Text style={{ ...small, fontWeight: '600', color: c.accentInk }}>{download.text}</Text> : download ? <Icon name="arrow.down.circle.fill" size={15} color={c.textSecondary} /> : null}
          {selecting && pill ? <Text style={small}>{pill.text}</Text> : null}
        </View>
        {status ? <Text style={{ ...small, ...(status.good ? { fontWeight: '600', color: c.goodInk } : null) }}>{status.text}</Text> : null}
      </View>
      {selecting ? (
        <Tappable onPress={() => { haptic.tap(); onPick(); }} accessibilityRole="button" accessibilityLabel={picked ? `Deselect ${title}` : `Select ${title}`} accessibilityState={{ selected: picked }}>
          <SelectionDot selected={picked} />
        </Tappable>
      ) : pill ? <PlayButton pill={pill} title={title} onPlay={onPlay} onMenu={onMenu} /> : null}
    </HoverPressable>
  );
}

function PlayButton({ pill, title, onPlay, onMenu }: { pill: PlayPill; title: string; onPlay?: () => void; onMenu?: () => void }) {
  const c = useTheme();
  const quiet = pill.played || !onPlay;
  const color = quiet ? c.textSecondary : c.text;
  return (
    <Tappable
      onPress={() => { haptic.tap(); onPlay?.(); }}
      onLongPress={onMenu}
      disabled={!onPlay}
      accessibilityRole="button"
      accessibilityLabel={`Play ${title}. ${pill.text}`}
      inGhost="block"
      hitSlop={space.xs}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, minHeight: 40, paddingHorizontal: space.m, borderRadius: radius.pill, ...smooth, overflow: 'hidden', backgroundColor: quiet ? 'transparent' : c.fill }}
    >
      {pill.share === null ? null : <Meter value={pill.share} color={c.accentFill} track="transparent" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, height: undefined }} />}
      {pill.played ? <Icon name="checkmark" size={12} color={color} weight="semibold" /> : onPlay ? <Icon name="play.fill" size={12} color={color} weight="semibold" /> : null}
      <Text style={{ ...type.footnote, fontWeight: '600', color, fontVariant: ['tabular-nums'] }}>{pill.text}</Text>
    </Tappable>
  );
}
