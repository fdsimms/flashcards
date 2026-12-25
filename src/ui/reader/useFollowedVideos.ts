import { useEffect, useState } from 'react';
import type { Api, GlossLanguage, VideoFollow, VideoFollowKind } from '../../reader/api';
import { followKey } from '../../reader/videoFollows';
import { loadVideoFollowsCopy, saveVideoFollowsCopy } from '../../reader/videoFollowStorage';
import { listedVideos, newestListed, newVideoIds, seenOf, type ListedVideo } from '../../reader/youtubeChannel';
import { LISTED_FOR_MS, listedPlaylist } from './followedPlaylists';
import { youtubeFetch } from './youtubeFetch';

const listed = new Map<string, { at: number; videos: Promise<ListedVideo[]> }>();

/** What YouTube lists now for a followed channel (its feed) or playlist, asked at most every half hour. */
function videosFor(kind: VideoFollowKind, source: string): Promise<ListedVideo[]> {
  if (kind === 'playlist') return listedPlaylist(source).then((p) => p.videos.map(({ id, title }) => ({ id, title })));
  const key = followKey(kind, source);
  const have = listed.get(key);
  if (have && Date.now() - have.at < LISTED_FOR_MS) return have.videos;
  const videos = listedVideos(youtubeFetch(), kind, source);
  listed.set(key, { at: Date.now(), videos });
  videos.catch(() => { if (listed.get(key)?.videos === videos) listed.delete(key); });
  return videos;
}

const listedFor = async (kind: VideoFollowKind, source: string): Promise<string[]> => (await videosFor(kind, source)).map((v) => v.id);

/** What a channel or playlist is, to follow it: as the screen listing it read it from YouTube. */
export type FollowDetails = { kind: VideoFollowKind; source: string; language: GlossLanguage; title: string; author: string; thumbnail: string };

/**
 * The YouTube channels and playlists followed (docs/read-and-listen/architecture.md, "Following channels
 * and playlists"), and how many new videos each has (by `followKey`), once YouTube has listed it. The
 * list is the server's, with the phone's copy standing in when it can't be reached. Read again whenever
 * `refresh` changes (Listen bumps it each time it comes into view), and not at all while `on` is false
 * (Settings, Reading and listening, Texts, videos and podcasts, Videos). Listen's Following and A video's both count through here.
 */
export function useFollowedVideos(api: Api, on: boolean, refresh = 0) {
  const [follows, setFollows] = useState<VideoFollow[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loaded, setLoaded] = useState(false);
  // Each follow's newest videos (by `followKey`), for its touch and hold on Listen.
  const [newest, setNewest] = useState<Record<string, ListedVideo[]>>({});
  useEffect(() => {
    if (!on) return;
    let live = true;
    void (async () => {
      let list: VideoFollow[];
      try {
        list = (await api.videoFollows()).follows;
        saveVideoFollowsCopy(list);
      } catch {
        list = await loadVideoFollowsCopy();
      }
      if (!live) return;
      setFollows(list);
      setLoaded(true);
      for (const f of list) {
        videosFor(f.kind, f.source).then((videos) => {
          if (!live) return;
          const key = followKey(f.kind, f.source);
          setCounts((c) => ({ ...c, [key]: newVideoIds(videos.map((v) => v.id), f.seen).length }));
          setNewest((n) => ({ ...n, [key]: newestListed(f.kind, videos) }));
        }, () => undefined);
      }
    })();
    return () => { live = false; };
  }, [api, on, refresh]);

  const keep = (next: VideoFollow[]) => { setFollows(next); saveVideoFollowsCopy(next); };
  const followOf = (kind: VideoFollowKind, source: string) => follows.find((f) => f.kind === kind && f.source === source);

  /** Follows it, counting new videos from those listed now, or stops following it. Throws when the server refuses. */
  const toggle = async (details: FollowDetails, ids: readonly string[]) => {
    const { kind, source } = details;
    if (followOf(kind, source)) {
      await api.unfollowVideos(kind, source);
      keep(follows.filter((f) => !(f.kind === kind && f.source === source)));
      return;
    }
    const also = await listedFor(kind, source).catch(() => []);
    const got = await api.followVideos({ ...details, seen: seenOf([...ids, ...also]) });
    keep([...follows, got]);
    setCounts((c) => ({ ...c, [followKey(kind, source)]: 0 }));
  };

  /**
   * A followed channel or playlist was opened listing `ids`: the ones new since it was last opened are
   * returned, to list apart, and its count clears. Nothing for one that isn't followed.
   */
  const opened = (kind: VideoFollowKind, source: string, ids: readonly string[]): ReadonlySet<string> => {
    const follow = followOf(kind, source);
    if (!follow) return new Set();
    const fresh = new Set(newVideoIds(ids, follow.seen));
    void (async () => {
      // What the count reads (a channel's feed) is seen too, so a video it lists that this screen doesn't (a live stream) isn't counted again.
      const also = await listedFor(kind, source).catch(() => []);
      const seen = seenOf([...ids, ...also]);
      setCounts((c) => ({ ...c, [followKey(kind, source)]: 0 }));
      setFollows((now) => {
        const next = now.map((f) => (f.kind === kind && f.source === source ? { ...f, seen } : f));
        saveVideoFollowsCopy(next);
        return next;
      });
      // A count that isn't cleared on the server comes back next time, which says nothing is lost.
      api.videosSeen(kind, source, seen).catch(() => undefined);
    })();
    return fresh;
  };

  return { follows, counts, newest, loaded, followOf, toggle, opened };
}
export type FollowedVideos = ReturnType<typeof useFollowedVideos>;
