import React from 'react';
import { View } from 'react-native';
import { continueListening, placeItem, placeKey, placeLabel } from '../../reader/episodePlaces';
import { inChip, type ListenChip } from '../../reader/listenLanguages';
import { Group, NavRow, Text } from '../kit';
import { space, type, useTheme } from '../theme';
import { useAudioQueue } from '../useAudioQueue';
import { useQueueActions } from '../useQueueMenu';
import { HoldMenu } from './HoldMenu';
import { useEpisodeDownloadActions } from './useEpisodeDownloadActions';
import { useEpisodePlaces } from './useEpisodePlaces';
import { useOpenPlayer } from './useOpenPlayer';

/**
 * The Podcasts page's Continue listening ("Playing an episode"): the podcast episodes started and not
 * finished, the one played last first (episodePlaces.ts). A tap plays it from where it stopped in Up
 * Next and opens Now Playing; a touch and hold's menu offers Play Next, Play Later and its download, as its
 * show's list does. Nothing shows until an episode has been started. Only the chip's language is
 * listed (`chip`, Listen's language chips), or every language on All. An episode that can be read along
 * with already (`readAlong`, from `readAlongKeys`) says so in a green tag.
 */
export function ContinueListening({ chip, readAlong }: { chip: ListenChip; readAlong: ReadonlySet<string> }) {
  const c = useTheme();
  const queue = useAudioQueue();
  const queueActions = useQueueActions();
  const openPlayer = useOpenPlayer();
  const downloadActions = useEpisodeDownloadActions();
  const started = continueListening(inChip(useEpisodePlaces(), chip));
  if (started.length === 0) return null;
  return (
    <View style={{ gap: space.s, paddingHorizontal: space.l }}>
      <Text accessibilityRole="header" style={{ ...type.title, fontSize: 20, color: c.text }}>Continue listening</Text>
      <Group>
        {started.map((p, i) => {
          const mark = downloadActions.mark(p.feed, p.guid, placeLabel(p));
          const item = placeItem(p);
          const tags = [
            ...(readAlong.has(placeKey(p)) ? [{ text: 'Read along', icon: 'text.alignleft' as const, color: c.goodInk, fill: c.goodFill }] : []),
            ...(mark ? [{ text: mark.text, accessibilityLabel: mark.spoken, icon: mark.icon, color: c.accentInk, fill: c.accentFill }] : []),
          ];
          return (
            <HoldMenu
              key={`${p.feed}#${p.guid}`}
              href="/now-playing"
              actions={queueActions(item, downloadActions.extras(item))}
            >
              {/* Its own tap, not the link's: which player opens is known only when tapped (useOpenPlayer). */}
              {() => (
                <NavRow
                  first={i === 0}
                  label={p.title}
                  artwork={p.artwork}
                  badge={tags.length ? tags : undefined}
                  detail={p.show}
                  onPress={() => { queue.playNow(item); openPlayer(item); }}
                />
              )}
            </HoldMenu>
          );
        })}
      </Group>
    </View>
  );
}
