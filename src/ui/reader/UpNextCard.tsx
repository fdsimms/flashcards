import React from 'react';
import { Image, View } from 'react-native';
import { progressLine } from '../../reader/episodeView';
import { CardStack } from '../CardPile';
import { Block, Real, useGhost } from '../Ghost';
import { haptic } from '../haptics';
import { Button, Meter, Text } from '../kit';
import { PlayCircle } from '../PlayCircle';
import { radius, smooth, space, type, usePaper } from '../theme';

const THUMB = { width: 112, height: 63 } as const;

type Next = {
  title: string;
  /** "Play", or "Resume" for an episode already started. */
  playLabel: string;
  /** Where a started one stopped ("18 min left"). */
  left?: string | null;
  thumbnail?: string;
  onPlay: () => void;
  onShuffle?: () => void;
};

/**
 * The card on the table over a show's episodes, or a playlist's or channel's videos: what plays next, what
 * plays it (Play and Shuffle for videos, the round button for an episode), and how much of the whole list is
 * watched or played. `next` is left out while several are being picked, or when there's nothing to play, and
 * the progress stays.
 */
export function UpNextCard({ next, progress }: { next?: Next; progress: { done: number; total: number; verb: 'watched' | 'played' } }) {
  const c = usePaper();
  const done = progressLine(progress.done, progress.total, progress.verb);
  if (!next && !done) return null;
  return (
    <CardStack>
      <View style={{ gap: space.m }}>
        {next ? <NextUp next={next} /> : null}
        {done ? (
          <View style={{ gap: space.xs + 2 }}>
            <Meter value={progress.done / progress.total} color={c.good} />
            <Text style={{ ...type.footnote, color: c.textSecondary }}>{done}</Text>
          </View>
        ) : null}
      </View>
    </CardStack>
  );
}

function NextUp({ next }: { next: Next }) {
  const c = usePaper();
  const loading = useGhost();
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
        <View accessible style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.m }}>
          {next.thumbnail ? <Block style={{ ...THUMB, borderRadius: radius.m, ...smooth, overflow: 'hidden', backgroundColor: c.fill }}>{loading ? null : <Image source={{ uri: next.thumbnail }} accessibilityIgnoresInvertColors style={THUMB} />}</Block> : null}
          <View style={{ flex: 1, gap: 2 }}>
            <Real><Text style={{ ...type.footnote, fontWeight: '600', color: c.textSecondary }}>Up next</Text></Real>
            <Text numberOfLines={2} style={{ ...type.headline, color: c.text }}>{next.title}</Text>
            {next.left ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{next.left}</Text> : null}
          </View>
        </View>
        {next.onShuffle ? null : <PlayCircle playing={false} size="bar" accessibilityLabel={`${next.playLabel} ${next.title}`} onPress={() => { haptic.tap(); next.onPlay(); }} />}
      </View>
      {next.onShuffle ? (
        <View style={{ flexDirection: 'row', gap: space.s }}>
          <Button style={{ flex: 1 }} icon="play.fill" label={next.playLabel} accessibilityLabel={`${next.playLabel} ${next.title}`} onPress={next.onPlay} />
          <Button style={{ flex: 1 }} variant="secondary" icon="shuffle" label="Shuffle" onPress={next.onShuffle} />
        </View>
      ) : null}
    </>
  );
}
