import React from 'react';
import { Image, View } from 'react-native';
import { progressLine } from '../../reader/episodeView';
import { Button, Card, Meter, Text } from '../kit';
import { radius, smooth, space, type, useTheme } from '../theme';

const THUMB = { width: 88, height: 50 } as const;

/**
 * The card above a show's episodes, or a playlist's or channel's videos: what plays next, the buttons
 * that play it, and how much of the whole list is watched or played. `next` is left out while several
 * are being picked, or when there's nothing to play, and the progress stays.
 */
export function UpNextCard({ next, progress }: {
  next?: { title: string; playLabel: string; thumbnail?: string; onPlay: () => void; onShuffle?: () => void };
  progress: { done: number; total: number; verb: 'watched' | 'played' };
}) {
  const c = useTheme();
  const done = progressLine(progress.done, progress.total, progress.verb);
  if (!next && !done) return null;
  return (
    <Card style={{ padding: space.m }}>
      {next ? (
        <>
          <View accessible style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
            {next.thumbnail ? <Image source={{ uri: next.thumbnail }} accessibilityIgnoresInvertColors style={{ ...THUMB, borderRadius: radius.s, ...smooth, backgroundColor: c.fill }} /> : null}
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ ...type.overline, color: c.textSecondary }}>Up next</Text>
              <Text numberOfLines={2} style={{ ...type.subhead, color: c.text }}>{next.title}</Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: space.s }}>
            <Button style={{ flex: 1 }} icon="play.fill" label={next.playLabel} accessibilityLabel={`${next.playLabel} ${next.title}`} onPress={next.onPlay} />
            {next.onShuffle ? <Button style={{ flex: 1 }} variant="secondary" icon="shuffle" label="Shuffle" onPress={next.onShuffle} /> : null}
          </View>
        </>
      ) : null}
      {done ? (
        <View style={{ gap: space.xs + 2 }}>
          <Meter value={progress.done / progress.total} color={c.good} />
          <Text style={{ ...type.footnote, color: c.textSecondary }}>{done}</Text>
        </View>
      ) : null}
    </Card>
  );
}
