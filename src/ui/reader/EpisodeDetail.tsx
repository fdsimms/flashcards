import React from 'react';
import { View } from 'react-native';
import type { GlossLanguage, PodcastEpisodes } from '../../reader/api';
import { episodeItem } from '../../reader/audioQueue';
import { placeLabel, placeOf } from '../../reader/episodePlaces';
import { episodeDetail, transcribePrice } from '../../reader/podcasts';
import { itemState } from '../../reader/library';
import { Button, Help, Text } from '../kit';
import { space, type, useTheme } from '../theme';
import { useEpisodeDownloadActions } from './useEpisodeDownloadActions';
import { useEpisodePlaces } from './useEpisodePlaces';

/**
 * One episode of a show's list, opened by a tap on its row (docs/read-and-listen/architecture.md,
  * "Playing an episode"): its title, date, length, place and whether it's on this iPhone, then what can be
 * done with it as buttons. Play (the Play button's own action), Download (or Stop Downloading; Remove
 * Download is in the header's ⋯ menu, ReadPodcast's `episodeMenu`), and one for
 * reading along: Read along when it's on Listen, Add to Listen when it has a transcript, Transcribe
 * with its price when it has none, which `onTranscribe` confirms before anything is paid for.
 */
export function EpisodeDetail({ listed, episode, language, onPlay, onTranscribe, onCheck, onOpenText }: {
  listed: PodcastEpisodes;
  episode: PodcastEpisodes['episodes'][number];
  language: GlossLanguage;
  onPlay: () => void;
  onTranscribe: () => void;
  onCheck: () => void;
  onOpenText: (id: number) => void;
}) {
  const c = useTheme();
  const places = useEpisodePlaces();
  const downloadActions = useEpisodeDownloadActions();
  const now = new Date();
  const date = episodeDetail({ published: episode.published }, now);
  const length = episodeDetail({ seconds: episode.seconds }, now);
  const place = placeLabel(placeOf(places, listed.show.feed, episode.guid));
  const state = itemState({ textId: episode.text_id, preparing: episode.preparing });
  const audio = episode.audio;
  const download = audio ? downloadActions.extras(episodeItem(listed.show, { ...episode, audio }, language))[0] : undefined;
    const downloaded = !!download?.destructive;
  const facts = [date, length, place, downloaded ? 'Downloaded' : null].filter(Boolean);
  const noTranscript = state !== 'ready' && state !== 'preparing' && !episode.transcript && episode.transcribe_usd == null;

  return (
    <View style={{ gap: space.m }}>
      <View style={{ gap: space.xs }}>
        <Text style={{ ...type.title, color: c.text }}>{episode.title}</Text>
        {facts.map((f) => <Text key={f} style={{ ...type.subhead, color: c.textSecondary }}>{f}</Text>)}
      </View>
      <View style={{ gap: space.s }}>
        {audio ? <Button label="Play" icon="play.fill" onPress={onPlay} /> : null}
                {state === 'ready' && episode.text_id != null ? <Button label="Read along" variant="secondary" icon="captions.bubble" onPress={() => onOpenText(episode.text_id as number)} /> : null}
        {download && !downloaded ? (
          <Button
            label={download.label}
            variant="secondary"
            icon={download.label === 'Download' ? 'arrow.down.circle' : 'xmark.circle'}
            onPress={download.onPress}
          />
        ) : null}
                {state === 'ready' && episode.text_id != null
          ? null
          : state === 'preparing'
            ? <Button label="Being prepared" variant="secondary" disabled onPress={() => undefined} />
            : episode.transcript
              ? <Button label="Add to Listen" variant="secondary" icon="captions.bubble" onPress={onCheck} />
              : episode.transcribe_usd != null
                ? <Button label={`Transcribe for reading along (${transcribePrice(episode.transcribe_usd)})`} variant="secondary" icon="captions.bubble" onPress={onTranscribe} />
                : null}
      </View>
      {noTranscript ? <Help>This episode has no transcript, so it can't be read along.</Help> : null}
    </View>
  );
}
