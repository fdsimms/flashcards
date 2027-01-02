import { useEffect, useMemo, useState } from 'react';
import type { Api, Language, VideoFollow } from '../../reader/api';
import { videoOrder, videoViewOf, type EpisodeListState } from '../../reader/episodeView';
import { loadVideoFollowsCopy } from '../../reader/videoFollowStorage';
import { sharedChannel, watchQueue, type ShelfEntry, type WatchList } from '../../reader/watchPlaylist';
import { fetchPlaylist, type Playlist } from '../../reader/youtubePlaylist';
import type { PlanVideo } from '../../tools/plan';
import { nextInPlaylist, type TakeInOffer } from '../../tools/planSwap';
import { loadEpisodeListState, useEpisodeListState } from './useEpisodeView';
import { useVideoPlaces } from './useVideoPlace';
import { useWatchedVideos } from './useWatchedVideos';
import { setWatchList } from './watchList';
import { youtubeFetch } from './youtubeFetch';

/** How long what YouTube listed for a follow is used before it's asked again: Listen comes into view often. */
export const LISTED_FOR_MS = 30 * 60 * 1000;
const listed = new Map<string, { at: number; playlist: Promise<Playlist> }>();

/** A followed playlist as YouTube lists it now, asked at most every half hour. */
export function listedPlaylist(id: string): Promise<Playlist> {
  const have = listed.get(id);
  if (have && Date.now() - have.at < LISTED_FOR_MS) return have.playlist;
  const playlist = fetchPlaylist(youtubeFetch(), id);
  listed.set(id, { at: Date.now(), playlist });
  playlist.catch(() => { if (listed.get(id)?.playlist === playlist) listed.delete(id); });
  return playlist;
}

/** The playlist as Watch goes through it: in the sort its page has. */
const watchListOf = ({ id, title, videos }: Playlist, state: EpisodeListState): WatchList => ({ id, title, channel: sharedChannel(videos), videos, order: videoOrder(videos, videoViewOf(state, id).sort) });

/**
 * Opens Watch on a playlist's video from Today's plan, handing it the list as the playlist's page does, so its bar
 * goes on to the next one. When YouTube can't list it, the list is the one video, which still has its title and keeps its place.
 */
export async function openPlanVideo(video: PlanVideo, language: Language, open: (params: Record<string, string>) => void): Promise<void> {
  const state = await loadEpisodeListState();
  const list = await listedPlaylist(video.list).then((playlist) => watchListOf(playlist, state), () => null);
  const { id, title, channel } = video;
  setWatchList(list?.videos.some((v) => v.id === id) ? list : { id: video.list, title, channel, videos: [{ id, title, channel, seconds: null }], order: null });
  open({ video: id, language, list: video.list, play: '1' });
}

type Asked = { follow: VideoFollow; got?: { playlist: Playlist; shelf: ReadonlyMap<string, ShelfEntry>; marked: readonly string[] } | 'failed' };

/**
 * The next video of each playlist followed in `language` (`nextInPlaylist`, in the sort its page has), for a swap in Today's plan, while `on`.
 * Undefined until the playlists followed are known; then each is its name until YouTube has listed it. `failed` when
 * one couldn't be listed.
 */
export function useNextVideos(api: Api | null, language: Language | undefined, on: boolean): { playlists: TakeInOffer['playlists']; failed: boolean } | undefined {
  const [asked, setAsked] = useState<Asked[]>();
  const listState = useEpisodeListState();
  const phoneMarked = useWatchedVideos();
  const places = useVideoPlaces();
  useEffect(() => {
    if (!api || !language || !on) return;
    let live = true;
    void (async () => {
      // The phone's copy is there at once; a phone that has none yet asks the server.
      const copy = await loadVideoFollowsCopy();
      const all = copy.length ? copy : await api.videoFollows().then((r) => r.follows, () => []);
      const follows = all.filter((f) => f.kind === 'playlist' && f.language === language);
      if (!live) return;
      setAsked(follows.map((follow) => ({ follow })));
      for (const follow of follows) {
        const settle = (got: Asked['got']) => { if (live) setAsked((was) => was?.map((a) => (a.follow === follow ? { follow, got } : a))); };
        listedPlaylist(follow.source).then(async (playlist) => {
          const have = await api.videoShelf(language, playlist.videos.map((v) => v.id));
          settle({
            playlist, marked: have.marked,
            shelf: new Map(have.videos.map((v) => [v.video_id, { textId: v.text_id, preparing: v.preparing, watched: v.watched }])),
          });
        }).catch(() => settle('failed'));
      }
    })();
    return () => { live = false; };
  }, [api, language, on]);
  return useMemo(() => {
    if (!api || !language || !on) return { playlists: [], failed: false };
    if (!asked) return undefined;
    return {
      failed: asked.some((a) => a.got === 'failed'),
      playlists: asked.flatMap(({ follow, got }): TakeInOffer['playlists'][number][] => {
        if (got === 'failed') return [];
        if (!got) return [{ playlist: follow.title }];
        const list = watchListOf(got.playlist, listState);
        const queue = watchQueue(list, (id) => got.shelf.get(id), new Set(listState.archived[list.id] ?? []), new Set([...phoneMarked, ...got.marked]), null);
        const next = nextInPlaylist(list, queue, places);
        return next ? [next] : [];
      }),
    };
  }, [api, language, on, asked, listState, phoneMarked, places]);
}
