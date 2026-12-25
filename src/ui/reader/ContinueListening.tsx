import React from 'react';
import { View } from 'react-native';
import { ghostWords } from '../../core/ghost';
import { continueListening, placeItem, placeKey, placeLabel, type EpisodePlace } from '../../reader/episodePlaces';
import { inChip, type ListenChip } from '../../reader/listenLanguages';
import { CardStack } from '../CardPile';
import { Real } from '../Ghost';
import { haptic } from '../haptics';
import { HoverPressable } from '../hover';
import { Group, Icon, NavRow, Section, Text } from '../kit';
import { SheetBody } from '../TableSheet';
import { PlayCircle } from '../PlayCircle';
import { space, type, useTheme } from '../theme';
import { useAudioQueue } from '../useAudioQueue';
import { useQueueActions } from '../useQueueMenu';
import { Artwork, showColor } from './ArtworkGrid';
import { HoldMenu, type HoldAction } from './HoldMenu';
import { useEpisodeDownloadActions } from './useEpisodeDownloadActions';
import { useEpisodePlaces } from './useEpisodePlaces';
import { useOpenPlayer } from './useOpenPlayer';

/** What a started episode's card or row shows, and what a tap and its menu do. */
interface Started {
  place: EpisodePlace;
  /** It can be read along with already (`readAlongKeys`). */
  readAlong: boolean;
  /** How much is left, and whether it's on this iPhone or coming. */
  mark: ReturnType<ReturnType<typeof useEpisodeDownloadActions>['mark']>;
  actions: HoldAction[];
  onPlay: () => void;
}

/**
 * The Podcasts page's Continue listening ("Playing an episode"): the podcast episodes started and not
 * finished, the one played last first (episodePlaces.ts). A tap plays it from where it stopped in Up
 * Next and opens Now Playing; a touch and hold's menu offers Play Next, Play Later and its download, as its
 * show's list does. Only the chip's language is listed (`chip`, Listen's language chips), or every language on All.
 * The first is a card on the table (`ContinueCard`) and the rest are rows on the sheet (`AlsoStarted`).
 */
export function useStartedEpisodes(chip: ListenChip, readAlong: ReadonlySet<string>): Started[] {
  const queue = useAudioQueue();
  const queueActions = useQueueActions();
  const openPlayer = useOpenPlayer();
  const downloadActions = useEpisodeDownloadActions();
  return continueListening(inChip(useEpisodePlaces(), chip)).map((place) => {
    const item = placeItem(place);
    return {
      place,
      readAlong: readAlong.has(placeKey(place)),
      mark: downloadActions.mark(place.feed, place.guid, placeLabel(place)),
      actions: queueActions(item, downloadActions.extras(item)),
      // Its own tap, not the menu link's: which player opens is known only when tapped (useOpenPlayer).
      onPlay: () => { queue.playNow(item); openPlayer(item); },
    };
  });
}

/** The episode played last, on a card on the table. */
export function ContinueCard({ episode }: { episode: Started }) {
  const { place, readAlong, mark, actions, onPlay } = episode;
  const play = () => { haptic.tap(); onPlay(); };
  return (
    <HoldMenu href="/now-playing" actions={actions}>
      {() => (
        <HoverPressable
          hover="lift"
          onPress={play}
          accessibilityRole="button"
          accessibilityLabel={['Continue listening', place.title, place.show, readAlong ? 'Read along' : null, mark?.spoken].filter(Boolean).join('. ')}
          style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
        >
          <CardStack wide><ContinueFace episode={episode} onPlay={play} /></CardStack>
        </HoverPressable>
      )}
    </HoldMenu>
  );
}

/** That card while the phone's own list of started episodes is still being read, for a `Ghost`. */
export function ContinueCardShape() {
  return <CardStack wide><ContinueFace episode={{ place: { feed: '', guid: '', title: ghostWords(34), show: ghostWords(18), artwork: '' }, readAlong: false, mark: { text: ghostWords(10), spoken: '', icon: undefined } }} onPlay={() => undefined} /></CardStack>;
}

function ContinueFace({ episode: { place, readAlong, mark }, onPlay }: { episode: { place: Pick<EpisodePlace, 'feed' | 'guid' | 'title' | 'show' | 'artwork'> } & Pick<Started, 'readAlong' | 'mark'>; onPlay: () => void }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
      <Artwork uri={place.artwork} of={showColor(place.feed)} size={72} />
      <View style={{ flex: 1, gap: 2 }}>
        <Real><Text style={{ ...type.footnote, fontWeight: '600', color: c.textSecondary }}>Continue listening</Text></Real>
        <Text numberOfLines={2} style={{ ...type.headline, color: c.text }}>{place.title}</Text>
        {place.show ? <Text numberOfLines={1} style={{ ...type.footnote, color: c.textSecondary }}>{place.show}</Text> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.m }}>
          {readAlong ? <Text style={{ ...type.footnote, fontWeight: '600', color: c.goodInk }}>Read along</Text> : null}
          {mark ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
              {mark.icon ? <Icon name={mark.icon} size={12} color={c.textSecondary} /> : null}
              <Text style={{ ...type.footnote, color: c.textSecondary, fontVariant: ['tabular-nums'] }}>{mark.text}</Text>
            </View>
          ) : null}
        </View>
      </View>
      <PlayCircle size="bar" playing={false} accessibilityLabel={`Play ${place.title}`} onPress={onPlay} />
    </View>
  );
}

/** The other episodes started, on the sheet. */
export function AlsoStarted({ episodes }: { episodes: readonly Started[] }) {
  const c = useTheme();
  if (episodes.length === 0) return null;
  return (
    <SheetBody>
      <Section title="Also started">
        <Group>
          {episodes.map(({ place: p, readAlong, mark, actions, onPlay }, i) => {
            const tags = [
              ...(readAlong ? [{ text: 'Read along', icon: 'text.alignleft' as const, color: c.goodInk, fill: c.goodFill }] : []),
              ...(mark ? [{ text: mark.text, accessibilityLabel: mark.spoken, icon: mark.icon, color: c.accentInk, fill: c.accentFill }] : []),
            ];
            return (
              <HoldMenu key={`${p.feed}#${p.guid}`} href="/now-playing" actions={actions}>
                {() => <NavRow first={i === 0} label={p.title} artwork={p.artwork} badge={tags.length ? tags : undefined} detail={p.show} onPress={onPlay} />}
              </HoldMenu>
            );
          })}
        </Group>
      </Section>
    </SheetBody>
  );
}
