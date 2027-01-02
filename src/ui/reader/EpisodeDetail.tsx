import React from 'react';
import { View } from 'react-native';
import type { GlossLanguage, PodcastEpisodes } from '../../reader/api';
import { episodeItem } from '../../reader/audioQueue';
import { placeLabel, placeOf } from '../../reader/episodePlaces';
import { episodeDetail, transcribePrice, transcribeTotal } from '../../reader/podcasts';
import { itemState } from '../../reader/library';
import { CardStack } from '../CardPile';
import { Button, Group, Help, NavRow, Text } from '../kit';
import { space, type, usePaper } from '../theme';
import { showColor } from './ArtworkGrid';
import { EpisodeKnown } from './EpisodeKnown';
import { MediaHeader } from './MediaHeader';
import { useEpisodeDownloadActions } from './useEpisodeDownloadActions';
import { useEpisodePlaces } from './useEpisodePlaces';

type Shown = { listed: PodcastEpisodes; episode: PodcastEpisodes['episodes'][number]; language: GlossLanguage };

/** Its Download, Stop Downloading or Remove Download, whichever it is now. */
function useDownload({ listed, episode, language }: Shown) {
  const actions = useEpisodeDownloadActions();
  return episode.audio ? actions.extras(episodeItem(listed.show, { ...episode, audio: episode.audio }, language))[0] : undefined;
}

/**
 * The top of one episode of a show's list, opened by a tap on its row (docs/read-and-listen/architecture.md,
 * "Playing an episode"): its show with its date, length or place and whether it's on this iPhone, then the card
 * with its name and Play (the Play button's own action).
 */
export function EpisodeTop({ onPlay, ...shown }: Shown & { onPlay: () => void }) {
  const c = usePaper();
  const { listed, episode } = shown;
  const places = useEpisodePlaces();
  const download = useDownload(shown);
  const now = new Date();
  return (
    <View style={{ gap: space.m }}>
      <MediaHeader
        kind="episode"
        of={showColor(listed.show.feed)}
        uri={listed.show.artwork}
        title={listed.show.title}
        lines={[
          episodeDetail({ published: episode.published }, now),
          episodeDetail({ seconds: episode.seconds }, now),
          placeLabel(placeOf(places, listed.show.feed, episode.guid)),
          download?.destructive ? 'Downloaded' : null,
        ]}
      />
      <CardStack>
        <View style={{ gap: space.l }}>
          <Text accessibilityRole="header" style={{ ...type.heroLong, color: c.text }}>{episode.title}</Text>
          {episode.audio ? <Button label="Play" onPress={onPlay} /> : null}
        </View>
      </CardStack>
    </View>
  );
}

/**
 * What else can be done with the episode, on the sheet: one row for reading along (Read along when it's on Listen,
 * Add to Listen when it has a transcript, Transcribe with its price when it has none, which `onTranscribe` confirms
 * before anything is paid for), one for its download (Remove Download is in the header's ⋯ menu, ShowPage's
 * `removal`), and how much of it the deck knows (`share`, once the server has scored it).
 */
export function EpisodeActions({ share, onTranscribe, onCheck, onOpenText, ...shown }: Shown & {
  share: number | null | undefined;
  onTranscribe: () => void;
  onCheck: () => void;
  onOpenText: (id: number) => void;
}) {
  const { episode } = shown;
  const download = useDownload(shown);
  const state = itemState({ textId: episode.text_id, preparing: episode.preparing });
  const loading = download?.label === 'Download';
  const read = state === 'ready' && episode.text_id != null
    ? { label: 'Read along', detail: 'Tap any word for its meaning.', onPress: () => onOpenText(episode.text_id as number) }
    : state === 'preparing'
      ? { label: 'Being prepared', detail: "It shows on Listen when it's ready." }
      : episode.transcript
        ? { label: 'Add to Listen', detail: 'To read along and tap its words. You see the price first.', onPress: onCheck }
        : episode.transcribe_usd != null
          ? { label: 'Transcribe for reading along', detail: `This show's feed has no transcript for this episode. Making one and adding it to Listen costs about ${transcribePrice(transcribeTotal(episode))}.`, onPress: onTranscribe }
          : null;
  return (
    <>
      {read || (download && !download.destructive) ? (
        <Group>
          {read ? <NavRow first icon={{ name: 'captions.bubble' }} label={read.label} detail={read.detail} disabled={!read.onPress} onPress={read.onPress ?? (() => undefined)} /> : null}
          {download && !download.destructive ? (
            <NavRow first={!read} icon={{ name: loading ? 'arrow.down.circle' : 'xmark.circle' }} label={download.label} detail={loading ? 'To play with no connection' : undefined} onPress={download.onPress} />
          ) : null}
        </Group>
      ) : null}
      {read ? null : <Help>This show's feed has no transcript for this episode, so it can't be read along.</Help>}
      {share == null ? null : <EpisodeKnown coverage={share} />}
    </>
  );
}
