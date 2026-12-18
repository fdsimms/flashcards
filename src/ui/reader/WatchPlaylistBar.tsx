import React from 'react';
import { View } from 'react-native';
import { positionLine, type QueueItem, type QueuePosition } from '../../reader/watchPlaylist';
import { haptic } from '../haptics';
import { HoverPressable } from '../hover';
import { Icon, Tappable, Text } from '../kit';
import { hairline, MIN_TAP, radius, smooth, space, type, useTheme } from '../theme';

/**
 * The slim bar above Watch's Finished button for a video opened from a playlist or channel
 * (docs/read-and-listen/architecture.md, "Playlists"): the list's name, where this video is among the
 * ones that can be played, and Previous and Next. Tapping the name opens the list (the `watch-list` sheet).
 */
export function WatchPlaylistBar({ title, position, onOpen, onSwitch }: {
  title: string;
  position: QueuePosition;
  onOpen: () => void;
  onSwitch: (item: QueueItem) => void;
}) {
  const c = useTheme();
  const step = (item: QueueItem | null, icon: 'backward.end.fill' | 'forward.end.fill', label: string) => (
    <Tappable
      disabled={!item}
      restOpacity={item ? 1 : 0.35}
      onPress={() => { if (item) { haptic.select(); onSwitch(item); } }}
      accessibilityRole="button"
      accessibilityLabel={item ? `${label}: ${item.title}` : `${label}, none`}
      accessibilityState={{ disabled: !item }}
      style={{ width: MIN_TAP, height: MIN_TAP, alignItems: 'center', justifyContent: 'center' }}
    >
      <Icon name={icon} size={20} color={c.text} />
    </Tappable>
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', borderRadius: radius.m, ...smooth, borderWidth: hairline, borderColor: c.border, backgroundColor: c.surface, paddingLeft: space.m + 2, paddingRight: space.xs }}>
      <HoverPressable
        onPress={() => { haptic.tap(); onOpen(); }}
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${positionLine(position)}. Show the list`}
        style={({ pressed }) => ({ flex: 1, minHeight: MIN_TAP + space.xs, justifyContent: 'center', paddingVertical: space.xs, opacity: pressed ? 0.7 : 1 })}
      >
        <Text numberOfLines={1} style={{ ...type.subhead, fontWeight: '600', color: c.text }}>{title}</Text>
        <Text style={{ ...type.footnote, color: c.textSecondary }}>{positionLine(position)}</Text>
      </HoverPressable>
      {step(position.previous, 'backward.end.fill', 'Previous video')}
      {step(position.next, 'forward.end.fill', 'Next video')}
    </View>
  );
}
