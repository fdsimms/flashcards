import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import type { Api, GlossLanguage, PodcastFollow, Shelf, ShelfText, VideoFollow } from '../../reader/api';
import { newEpisodesLabel } from '../../reader/podcasts';
import { makingByTab, ownByTab, watchedCover } from '../../reader/shelf';
import { prefs } from '../../reader/storage';
import { useConnectionProblem } from '../connection';
import { haptic } from '../haptics';
import { Help, Icon, Tappable, Text } from '../kit';
import { space, type, useTheme } from '../theme';
import { Cover, CoverRow, WritingCover, placeholderCover, useCoverTint } from './Cover';
import { useFollowedShows } from './useFollowedShows';
import { useFollowedVideos } from './useFollowedVideos';
import { followKey, followKindLabel } from '../../reader/videoFollows';
import { newVideosLabel } from '../../reader/youtubeChannel';
import { ContinueListening } from './ContinueListening';
import { EpisodeDownloadsLink } from './EpisodeDownloadsLink';
import { useEpisodeDownloadActions } from './useEpisodeDownloadActions';
import { watchedEpisode } from '../../reader/episodePlaces';
import { useQueueMenu } from '../useQueueMenu';

/** How often the shelf is read again while a video or an episode is being translated. */
const MAKING_POLL_MS = 3000;

/**
 * What the Listen tab's Videos and Podcasts pages show, read once for the tab: the podcasts, channels
 * and playlists followed with their new episodes and videos, and the videos and podcast episodes added (the shelf's own texts that
 * open on Watch, `ownByTab`). Each page is there only while its switch is on (Settings, Reading and
 * listening; `on`, which listenPages reads). Read again each time the tab comes into view, so a video
 * just added or a show just opened shows its new state. A shelf that can't be read leaves the rows
 * out, and a page left empty by that says why (`problem`). A video or
 * an episode still being translated is in `making`, and the shelf is read again every few seconds
 * until it lands, so it shows as a cover being made and then as the cover it becomes.
 */
export function useListenMedia(api: Api, language: GlossLanguage) {
  const problem = useConnectionProblem();
  const [shelf, setShelf] = useState<Shelf | null>(null);
  const [visits, setVisits] = useState(0);
  // Read here, each time the tab shows, so turning one on in Settings takes effect on return.
  const [on, setOn] = useState({ videos: prefs().videos, podcasts: prefs().podcasts });
  useFocusEffect(useCallback(() => {
    let live = true;
    setOn({ videos: prefs().videos, podcasts: prefs().podcasts });
    setVisits((v) => v + 1);
    api.shelf().then((s) => { if (live) setShelf(s); }, () => { if (live) setShelf(null); });
    return () => { live = false; };
  }, [api]));
  const { videos: makingVideos, episodes: makingEpisodes } = shelf ? makingByTab(shelf) : { videos: [], episodes: [] };
  const busy = makingVideos.length + makingEpisodes.length > 0;
  // Asks again while something is being made. A failed read leaves the shelf as it was and tries again next time.
  useEffect(() => {
    if (!busy) return;
    let live = true;
    const id = setTimeout(() => { api.shelf().then((s) => { if (live) setShelf(s); }, () => undefined); }, MAKING_POLL_MS);
    return () => { live = false; clearTimeout(id); };
  }, [api, shelf, busy]);
  const shelfLanguage = shelf?.language ?? language;
  const { followed, counts } = useFollowedShows(api, shelfLanguage, on.podcasts, visits);
  const { follows: videoFollows, counts: videoCounts } = useFollowedVideos(api, on.videos, visits);
  const { videos, episodes } = shelf ? ownByTab(shelf) : { videos: [], episodes: [] };
  // Adding needs the server, so offline there's no Add and no empty row offering one.
  const canAdd = !problem && shelf !== null;
  return { on, followed, counts, videoFollows, videoCounts, videos, episodes, makingVideos, makingEpisodes, canAdd, problem, shelfLanguage };
}
export type ListenMediaState = ReturnType<typeof useListenMedia>;

/** The Videos page (channels and playlists followed, then its videos) or the Podcasts page (shows followed, then episodes), as rows of covers. */
export function ListenWatch({ media, only }: { media: ListenMediaState; only: 'videos' | 'podcasts' }) {
  const router = useRouter();
  const { followed, counts, canAdd, problem, shelfLanguage } = media;
  const queueMenu = useQueueMenu();
  const downloadActions = useEpisodeDownloadActions();
  // A prepared episode can be queued as any episode is: Play Now, Play Next or Play Later ("Playing an episode").
  const episodeMenu = (t: ShelfText) => {
    const item = watchedEpisode({ title: t.title, language: shelfLanguage, podcast: t.podcast ? { ...t.podcast, audio: t.podcast.audio ?? '' } : undefined });
    return item ? () => queueMenu(item, downloadActions.extras(item)) : undefined;
  };
  const add = (kind: 'video' | 'podcast') => router.push({ pathname: '/read-write', params: { kind } });
  const openShow = (feed: string) => router.push({ pathname: '/read-write', params: { kind: 'podcast', feed } });
  const openFollow = (f: VideoFollow) => router.push({ pathname: '/read-write', params: { kind: 'video', follow: followKey(f.kind, f.source), language: f.language } });
  const watch = (id: number) => router.push({ pathname: '/watch', params: { text: String(id) } });

  const videos = only === 'videos';
  const added = videos ? media.videos : media.episodes;
  const making = videos ? media.makingVideos : media.makingEpisodes;
  const shows = videos ? media.videoFollows.length > 0 : followed.length > 0;
  const row = added.length > 0 || making.length > 0 || canAdd;
  // Nothing to show and no way to add (offline, or the server out of reach): say why, rather than an empty page.
  if (!shows && !row) {
    const what = videos ? 'videos' : 'podcasts';
    return (
      <View style={{ gap: space.l }}>
        {videos ? null : <ContinueListening />}
      {videos ? null : <EpisodeDownloadsLink />}
        {problem ? (
          <View style={{ paddingHorizontal: space.l }}>
            <Help>{problem === 'offline' ? `You're offline, so ${what} can't be added right now.` : `Couldn't reach your server, so ${what} can't be added right now.`}</Help>
          </View>
        ) : null}
      </View>
    );
  }
  const kind = videos ? 'Video' : 'Podcast';
  return (
    <View style={{ gap: space.l }}>
      {videos ? null : <ContinueListening />}
      {videos ? null : <EpisodeDownloadsLink />}
      {shows && videos ? (
        <CoverRow title="Following" action={canAdd ? { label: 'Find', accessibilityLabel: 'Find a channel or playlist', onPress: () => add('video') } : null}>
          {media.videoFollows.map((f) => <FollowCover key={followKey(f.kind, f.source)} follow={f} count={media.videoCounts[followKey(f.kind, f.source)] ?? 0} onPress={() => openFollow(f)} />)}
        </CoverRow>
      ) : null}
      {shows && !videos ? (
        <CoverRow title="Shows you follow" action={canAdd ? { label: 'Find', accessibilityLabel: 'Find a podcast', onPress: () => add('podcast') } : null}>
          {followed.map((s) => <ShowCover key={s.feed} show={s} count={counts[s.feed] ?? 0} onPress={() => openShow(s.feed)} />)}
        </CoverRow>
      ) : null}

      {row ? (
        // On the Podcasts page under Shows you follow, the episodes' row is Episodes rather than a second "Podcasts".
        <CoverRow
          title={videos ? 'Videos' : shows ? 'Episodes' : 'Podcasts'}
          action={canAdd && added.length + making.length > 0 ? { label: 'Add', accessibilityLabel: videos ? 'Add a video' : 'Add a podcast episode', onPress: () => add(videos ? 'video' : 'podcast') } : null}
        >
          {added.map((t) => <WatchedCover key={t.id} text={t} onPress={() => watch(t.id)} onLongPress={videos ? undefined : episodeMenu(t)} />)}
          {making.map((w, i) => <WritingCover key={`${w.topic}:${i}`} title={w.topic} kind={kind} stage={w.stage ?? 'translating'} />)}
          {added.length + making.length === 0 ? (
            videos
              ? <AddCover label="Add a YouTube video to watch with its subtitles." accessibilityLabel="Add a video" onPress={() => add('video')} />
              : <AddCover label="Add a podcast episode to listen to with its transcript." accessibilityLabel="Add a podcast episode" onPress={() => add('podcast')} />
          ) : null}
        </CoverRow>
      ) : null}
    </View>
  );
}

/**
 * A video's or an episode's text, which opens on Watch. It has no recordings of its own; an episode's
 * touch and hold queues the episode itself in Up Next (`onLongPress`), and a video has nothing to queue.
 */
function WatchedCover({ text, onPress, onLongPress }: { text: ShelfText; onPress: () => void; onLongPress?: () => void }) {
  const { kind, meta } = watchedCover(text);
  return <Cover tint={useCoverTint(text.id)} kind={kind} title={text.title} subtitle={text.title_english} meta={meta} onPress={onPress} onLongPress={onLongPress} />;
}

/** A followed show, with how many new episodes with a transcript it has since it was last opened. */
function ShowCover({ show, count, onPress }: { show: PodcastFollow; count: number; onPress: () => void }) {
  const c = useTheme();
  const fresh = newEpisodesLabel(count);
  return (
    <Cover
      tint={useCoverTint(`show:${show.feed}`)}
      width={150}
      kind="Podcast"
      title={show.title}
      meta={fresh ?? show.author}
      metaColor={fresh ? c.countDue : undefined}
      onPress={onPress}
    />
  );
}

/** A followed channel or playlist, with how many new videos it has since it was last opened. */
function FollowCover({ follow, count, onPress }: { follow: VideoFollow; count: number; onPress: () => void }) {
  const c = useTheme();
  const fresh = newVideosLabel(count);
  return (
    <Cover
      tint={useCoverTint(`follow:${followKey(follow.kind, follow.source)}`)}
      width={150}
      kind={followKindLabel(follow.kind)}
      title={follow.title}
      meta={fresh ?? (follow.author || undefined)}
      metaColor={fresh ? c.countDue : undefined}
      onPress={onPress}
    />
  );
}

/** With nothing in a row yet: the way to add the first, where the covers would be. */
function AddCover({ label, accessibilityLabel, onPress }: { label: string; accessibilityLabel: string; onPress: () => void }) {
  const c = useTheme();
  return (
    <Tappable
      onPress={() => { haptic.tap(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={{ ...placeholderCover(c), alignItems: 'center', justifyContent: 'center', gap: space.s }}
    >
      <Icon name="plus" size={24} color={c.textSecondary} />
      <Text style={{ ...type.subhead, fontWeight: '600', color: c.textSecondary, textAlign: 'center' }}>{label}</Text>
    </Tappable>
  );
}
