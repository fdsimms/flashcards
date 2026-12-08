import { useRouter } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { continueListening, placeItem, placeLabel } from '../../reader/episodePlaces';
import { Group, NavRow, Text } from '../kit';
import { space, type, useTheme } from '../theme';
import { useAudioQueue } from '../useAudioQueue';
import { useEpisodePlaces } from './useEpisodePlaces';

/**
 * The Podcasts page's Continue listening ("Playing an episode"): the podcast episodes started and not
 * finished, the one played last first (episodePlaces.ts). A tap plays it from where it stopped in Up
 * Next and opens Now Playing. Nothing shows until an episode has been started.
 */
export function ContinueListening() {
  const c = useTheme();
  const router = useRouter();
  const queue = useAudioQueue();
  const started = continueListening(useEpisodePlaces());
  if (started.length === 0) return null;
  return (
    <View style={{ gap: space.s, paddingHorizontal: space.l }}>
      <Text accessibilityRole="header" style={{ ...type.title, fontSize: 20, color: c.text }}>Continue listening</Text>
      <Group>
        {started.map((p, i) => {
          const left = placeLabel(p);
          return (
            <NavRow
              key={`${p.feed}#${p.guid}`}
              first={i === 0}
              label={p.title}
              badge={left ? { text: left, color: c.accentInk, fill: c.accentFill } : undefined}
              detail={p.show}
              onPress={() => { queue.playNow(placeItem(p)); router.push('/now-playing'); }}
            />
          );
        })}
      </Group>
    </View>
  );
}
