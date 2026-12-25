import React from 'react';
import { View } from 'react-native';
import type { PodcastEpisodes, PodcastPreview } from '../../reader/api';
import { costText, moreNewWords, newWordsTitle } from '../../reader/ownText';
import { videoLength } from '../../reader/video';
import { CardStack } from '../CardPile';
import { Section, Text } from '../kit';
import { radius, space, type, usePaper, useTheme } from '../theme';
import { showColor } from './ArtworkGrid';
import { EpisodeKnown } from './EpisodeKnown';
import { MediaHeader } from './MediaHeader';

/** The top of an episode checked before it's added to Listen: its show and length, and its name on the card. */
export function EpisodePreviewTop({ show, preview }: { show: PodcastEpisodes['show']; preview: PodcastPreview }) {
  const c = usePaper();
  return (
    <View style={{ gap: space.m }}>
      <MediaHeader kind="episode" of={showColor(show.feed)} uri={show.artwork} title={preview.show} lines={[videoLength(preview.seconds)]} />
      <CardStack><Text accessibilityRole="header" style={{ ...type.heroLong, color: c.text }}>{preview.title}</Text></CardStack>
    </View>
  );
}

/** What adding it would give, on the sheet: how much is known, the new words, and the cost. */
export function EpisodePreview({ preview }: { preview: PodcastPreview }) {
  const c = useTheme();
  const more = moreNewWords(preview);
  return (
    <>
      <EpisodeKnown coverage={preview.coverage} />
      <Section title={newWordsTitle(preview)}>
        {preview.new_words.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs + 2 }}>
            {preview.new_words.map((w) => (
              <Text key={w} style={{ ...type.subhead, color: c.text, backgroundColor: c.fill, borderRadius: radius.s, overflow: 'hidden', paddingHorizontal: space.s, paddingVertical: 3 }}>{w}</Text>
            ))}
            {more ? <Text style={{ ...type.subhead, color: c.textSecondary, paddingHorizontal: space.s, paddingVertical: 3 }}>{`+${more}`}</Text> : null}
          </View>
        ) : null}
      </Section>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m }}>
        <Text style={{ ...type.body, color: c.text, flex: 1 }}>{`${preview.lines} lines, translating`}</Text>
        <Text style={{ ...type.body, color: c.textSecondary, fontVariant: ['tabular-nums'] }}>{costText(preview.cost_usd)}</Text>
      </View>
    </>
  );
}
