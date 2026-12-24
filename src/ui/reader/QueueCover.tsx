import React from 'react';
import { Image, View } from 'react-native';
import { keyOf, type QueueItem } from '../../reader/audioQueue';
import { Icon, SymbolCard } from '../kit';
import { radius, smooth, useTheme } from '../theme';
import { showColor } from './ArtworkGrid';
import { BookThumb, useCoverColor } from './Cover';

/** What picks a queue item's color, the one it has on the shelf: a series' own for its episodes, a text's otherwise, a show's for a podcast. */
export function coverKeyOf(item: QueueItem): string | number {
  if (item.kind === 'text') return item.series?.storyId ? `story:${item.series.storyId}` : item.textId;
  return item.kind === 'episode' ? showColor(item.feed) : keyOf(item);
}

const SIZE = 44;

/** A queue item small, before its name in Up Next: a text as its book, an episode as its show's artwork, a lesson as a card. */
export function QueueCover({ item }: { item: QueueItem }) {
  const c = useTheme();
  const color = useCoverColor(coverKeyOf(item));
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: SIZE, minHeight: SIZE, alignItems: 'center', justifyContent: 'center' }}>
      {item.kind === 'text' ? <BookThumb of={coverKeyOf(item)} /> : item.kind === 'lesson' ? <SymbolCard icon="waveform" color={c.text} /> : (
        <View style={{ width: SIZE, height: SIZE, borderRadius: radius.s, ...smooth, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: color }}>
          {item.artwork ? <Image source={{ uri: item.artwork }} accessibilityIgnoresInvertColors style={{ width: SIZE, height: SIZE }} /> : <Icon name="mic.fill" size={18} color={c.onRating} />}
        </View>
      )}
    </View>
  );
}
