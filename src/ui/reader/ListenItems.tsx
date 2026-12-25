import { useRouter } from 'expo-router';
import React, { useRef, useState } from 'react';
import { Alert, Linking } from 'react-native';
import { failureText } from '../../core/failure';
import type { Api, GlossLanguage, PodcastEpisode, PodcastFollow, ShelfText, VideoFollow } from '../../reader/api';
import { watchedEpisode } from '../../reader/episodePlaces';
import { flaggedName, TEXT_LANGUAGE_ORDER } from '../../reader/languages';
import { newEpisodesLabel } from '../../reader/podcasts';
import { minutesFor } from '../../reader/shelf';
import { videoThumbnailUrl, youtubeLink } from '../../reader/video';
import { followKey, followKindLabel } from '../../reader/videoFollows';
import { watchTarget } from '../../reader/watchPlaylist';
import { newVideosLabel, type ListedVideo } from '../../reader/youtubeChannel';
import { haptic } from '../haptics';
import { useAudioQueue } from '../useAudioQueue';
import { useQueueActions } from '../useQueueMenu';
import { ArtworkTile, EpisodeRow, showColor, VideoTile, type LanguageMark } from './ArtworkGrid';
import { HoldMenu, type HoldAction } from './HoldMenu';
import { useEpisodeDownloadActions } from './useEpisodeDownloadActions';
import { useOpenPlayer } from './useOpenPlayer';

// Listen's videos, episodes, channels and shows: a tap opens one, and a touch and hold offers what
// else to do with it (HoldMenu).

/** Remove, for a video or an episode added. Missing offline, since it needs the server. */
const removeAction = (onRemove: (() => void) | undefined): HoldAction[] =>
  onRemove ? [{ label: 'Remove', icon: 'trash', destructive: true, onPress: onRemove }] : [];

const openInYouTube = (link: string): HoldAction => ({ label: 'Open in YouTube', icon: 'arrow.up.right', onPress: () => void Linking.openURL(link) });

/** A video added: its YouTube thumbnail and title, with its channel under it. */
export function AddedVideo({ text, flag, onRemove }: { text: ShelfText; flag?: LanguageMark; onRemove?: () => void }) {
  return (
    <HoldMenu
      href={{ pathname: '/watch', params: { text: String(text.id) } }}
      actions={[...(text.video ? [openInYouTube(youtubeLink(text.video.id))] : []), ...removeAction(onRemove)]}
    >
      {(open) => <VideoTile flag={flag} of={text.id} uri={text.video ? videoThumbnailUrl(text.video.id) : ''} title={text.title} subtitle={text.video?.channel ?? ''} onPress={open} />}
    </HoldMenu>
  );
}

/** An episode added, which opens on Watch; its menu queues or downloads the episode itself. */
export function AddedEpisode({ text, first, language, flag, onRemove }: { text: ShelfText; first?: boolean; language: GlossLanguage; flag?: LanguageMark; onRemove?: () => void }) {
  const queueActions = useQueueActions();
  const downloadActions = useEpisodeDownloadActions();
  const item = watchedEpisode({ title: text.title, language, podcast: text.podcast ? { ...text.podcast, audio: text.podcast.audio ?? '' } : undefined });
  return (
    <HoldMenu
      href={{ pathname: '/watch', params: { text: String(text.id) } }}
      actions={[...(item ? queueActions(item, downloadActions.extras(item)) : []), ...removeAction(onRemove)]}
    >
      {(open) => <EpisodeRow first={first} flag={flag} of={text.podcast?.feed ? showColor(text.podcast.feed) : text.id} uri={text.podcast?.artwork ?? ''} title={text.title} show={text.podcast?.show ?? ''} length={`${minutesFor(text.lines)} min`} onPress={open} />}
    </HoldMenu>
  );
}

/**
 * A followed show's artwork, with a dot when it has new episodes with a transcript since it was last
 * opened. Its menu plays one of its newest episodes, moves it to another language (for one followed
 * in the wrong one; `onMoved` gets the show as the server now has it) or stops following it.
 */
export function ShowTile({ api, show, count, newest, flag, onMoved, onUnfollow }: {
  api: Api;
  show: PodcastFollow;
  count: number;
  /** Its newest episodes, once its feed has been read; none offline. */
  newest: readonly PodcastEpisode[];
  flag?: LanguageMark;
  onMoved: (show: PodcastFollow) => void;
  onUnfollow: () => void;
}) {
  const queue = useAudioQueue();
  const openPlayer = useOpenPlayer();
  const fresh = newEpisodesLabel(count);
  const [moving, setMoving] = useState(false);
  const move = (to: GlossLanguage) => {
    if (moving) return;
    setMoving(true);
    api.movePodcast(show.feed, to).then((moved) => { haptic.tap(); onMoved(moved); }, (e) => {
      Alert.alert(`Couldn't move ${show.title}`, failureText(e, { next: 'Check your connection, then try again.' }));
    }).finally(() => setMoving(false));
  };
  const play = (e: PodcastEpisode) => {
    const item = { kind: 'episode' as const, feed: show.feed, guid: e.guid, title: e.title, show: show.title, artwork: show.artwork, audio: e.audio, language: show.language, seconds: e.seconds };
    queue.playNow(item);
    openPlayer(item);
  };
  return (
    <HoldMenu
      href={{ pathname: '/show', params: { feed: show.feed, language: show.language } }}
      actions={[
        ...newest.map((e): HoldAction => ({ label: e.title, icon: 'play.fill', onPress: () => play(e) })),
        { label: 'Move to another language', icon: 'globe', choices: TEXT_LANGUAGE_ORDER.filter((l) => l !== show.language).map((l) => ({ label: flaggedName(l), onPress: () => move(l) })) },
        { label: 'Stop following', icon: 'minus.circle', destructive: true, onPress: onUnfollow },
      ]}
    >
      {(open) => (
        <ArtworkTile
          of={showColor(show.feed)}
          icon="mic.fill"
          uri={show.artwork}
          title={show.title}
          fresh={!!fresh}
          flag={flag}
          busy={moving}
          accessibilityLabel={[show.title, fresh ?? show.author, flag?.name].filter(Boolean).join('. ')}
          onPress={open}
        />
      )}
    </HoldMenu>
  );
}

/**
 * A followed channel or playlist's picture, with a dot when it has new videos since it was last
 * opened. Its menu plays one of its newest videos, opens it in YouTube or stops following it.
 */
export function FollowTile({ api, follow, count, newest, flag, onUnfollow }: {
  api: Api;
  follow: VideoFollow;
  count: number;
  /** Its newest videos, once YouTube has listed it; none offline. */
  newest: readonly ListedVideo[];
  flag?: LanguageMark;
  onUnfollow: () => void;
}) {
  const router = useRouter();
  const fresh = newVideosLabel(count);
  // A video prepared already opens with its lines, as it does from the channel's own list.
  const [opening, setOpening] = useState(false);
  const busy = useRef(false);
  const play = async (id: string) => {
    if (busy.current) return;
    busy.current = true;
    setOpening(true);
    const found = await api.videoShelf(follow.language, [id]).then((got) => got.videos.find((v) => v.video_id === id), () => undefined);
    busy.current = false;
    setOpening(false);
    const target = watchTarget({ id, textId: found?.text_id ?? null, preparing: !!found?.preparing });
    router.push({ pathname: '/watch', params: { ...target, language: follow.language, play: '1' } });
  };
  const link = follow.kind === 'channel' ? `https://www.youtube.com/channel/${follow.source}` : `https://www.youtube.com/playlist?list=${follow.source}`;
  return (
    <HoldMenu
      href={{ pathname: follow.kind === 'channel' ? '/channel' : '/playlist', params: { id: follow.source, language: follow.language } }}
      actions={[
        ...newest.map((v): HoldAction => ({ label: v.title, icon: 'play.fill', onPress: () => void play(v.id) })),
        openInYouTube(link),
        { label: 'Stop following', icon: 'minus.circle', destructive: true, onPress: onUnfollow },
      ]}
    >
      {(open) => (
        <ArtworkTile
          of={`follow:${followKey(follow.kind, follow.source)}`}
          icon="play.rectangle.fill"
          uri={follow.thumbnail}
          title={follow.title}
          fresh={!!fresh}
          flag={flag}
          busy={opening}
          accessibilityLabel={[follow.title, followKindLabel(follow.kind), fresh ?? follow.author, flag?.name].filter(Boolean).join('. ')}
          onPress={open}
        />
      )}
    </HoldMenu>
  );
}
