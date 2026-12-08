import { useRouter } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { sizeLabel, totalBytes } from '../../reader/episodeDownloads';
import { Group, NavRow } from '../kit';
import { space, useTheme } from '../theme';
import { useEpisodeDownloads } from './episodeDownloadStore';

/**
 * The Podcasts page's way to Downloads (EpisodeDownloads.tsx), once an episode is downloaded or a
 * show downloads its new ones: how many are on this iPhone, and the space they take, in its tag.
 */
export function EpisodeDownloadsLink() {
  const c = useTheme();
  const router = useRouter();
  const kept = useEpisodeDownloads();
  if (kept.episodes.length === 0 && kept.auto.length === 0) return null;
  const count = kept.episodes.length;
  return (
    <View style={{ paddingHorizontal: space.l }}>
      <Group>
        <NavRow
          first
          icon={{ name: 'arrow.down.circle.fill', color: c.accent }}
          label="Downloads"
          badge={count ? { text: sizeLabel(totalBytes(kept)), color: c.textSecondary, fill: c.fill } : undefined}
          detail={count === 0 ? 'None yet' : count === 1 ? '1 episode' : `${count} episodes`}
          onPress={() => router.push('/episode-downloads')}
        />
      </Group>
    </View>
  );
}
