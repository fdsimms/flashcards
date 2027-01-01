import React from 'react';
import { View, type ViewInstance, type ViewProps } from 'react-native';
import type { Box } from '../../reader/follow';
import { markedPieces } from '../../reader/transcriptSearch';
import { Icon, Tappable, Text } from '../kit';
import { MIN_TAP, radius, smooth, space, type, useTheme } from '../theme';

/** A line's own play button, and the time over it. */
const PLAY = 32;

/** One line of Watch's transcript: when it's said and a button that plays only it, then its words (`children`) and their English. The one being said is shaded. */
export function WatchLine({ time, now, alone, onJump, onPlay, english, found, lineProps, viewRef, onBox, children }: {
  time: string;
  /** It's being said, or the player stopped on it. */
  now: boolean;
  /** It's playing by itself, so its button pauses it. */
  alone: boolean;
  /** Plays on from it. */
  onJump: () => void;
  /** Plays only it; left out while Shadow is on, and for a line with no times. */
  onPlay?: () => void;
  /** Null while it isn't shown. */
  english: string | null;
  /** The parts of the English that Search matched. */
  found: Parameters<typeof markedPieces>[1];
  /** The touch handlers for selecting a phrase in it (usePhraseDrag). */
  lineProps: ViewProps;
  /** Its place among the lines, for the list to keep it in view (useWatchScroll). */
  viewRef?: (v: ViewInstance | null) => void;
  onBox?: (box: Box) => void;
  children: React.ReactNode;
}) {
  const c = useTheme();
  return (
    <View
      ref={viewRef}
      onLayout={onBox ? (e) => { const { y, height } = e.nativeEvent.layout; onBox({ y, height }); } : undefined}
      style={{ flexDirection: 'row', gap: space.m, paddingVertical: space.m, paddingHorizontal: space.s, borderRadius: radius.l, ...smooth, backgroundColor: now ? c.accentFill : 'transparent' }}
    >
      <View style={{ alignItems: 'center', minWidth: MIN_TAP }}>
        <Tappable onPress={onJump} accessibilityRole="button" accessibilityLabel={`Play from ${time}`} hitSlop={{ top: space.m, left: space.s, right: space.s }} style={{ paddingTop: 3 }}>
          <Text style={{ ...type.footnote, fontWeight: '600', color: now ? c.accentInk : c.textSecondary, fontVariant: ['tabular-nums'] }}>{time}</Text>
        </Tappable>
        {onPlay ? (
          <Tappable
            onPress={onPlay}
            accessibilityRole="button"
            accessibilityLabel={alone ? 'Pause line' : 'Play line'}
            scaleTo={0.9}
            hitSlop={{ bottom: space.m, left: space.s, right: space.s }}
            style={{ width: PLAY, height: PLAY, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name={alone ? 'pause.fill' : 'play.fill'} size={15} color={c.text} />
          </Tappable>
        ) : null}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <View {...lineProps} style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>{children}</View>
        {english ? (
          <Text style={{ ...type.subhead, color: c.textSecondary }}>
            {markedPieces(english, found).map((piece, p) => (piece.found ? <Text key={p} style={{ backgroundColor: c.highlight, color: c.text }}>{piece.text}</Text> : piece.text))}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
