import { router } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import type { Api, GlossLanguage } from '../../reader/api';
import { failureText } from '../../core/failure';
import { ghostWords } from '../../core/ghost';
import { LISTENING_PAGE, LISTENING_SETTING } from '../../core/serverCopy';
import { videoViewOf } from '../../reader/episodeView';
import { prefs } from '../../reader/storage';
import { videoThumbnailUrl } from '../../reader/video';
import { followKey } from '../../reader/videoFollows';
import { fetchChannel, fetchChannelPlaylists, type Channel, type ChannelPlaylist } from '../../reader/youtubeChannel';
import { fetchPlaylist, type Playlist } from '../../reader/youtubePlaylist';
import { Ghost } from '../Ghost';
import { Button, ErrorNote, Group, Help, Loading, NavRow, Screen, Segments } from '../kit';
import { SheetScroll } from '../SheetScroll';
import { useOpenOnce } from '../useOpenOnce';
import { MediaPageSkeleton } from './MediaPageSkeleton';
import { useEpisodeListState } from './useEpisodeView';
import { useFollowedVideos, type FollowDetails, type FollowedVideos } from './useFollowedVideos';
import { VideoList } from './VideoList';
import { youtubeFetch } from './youtubeFetch';

/** What a channel's page says about playing its videos. */
const PLAYER_NOTE = "YouTube videos play in YouTube's player while Franki is open, so they can't be downloaded or played with the screen locked.";

/** The page while it's off, or its videos are read from YouTube. A followed one's name and picture are known already. */
function Waiting({ kind, id, follows, error, onRetry }: { kind: 'channel' | 'playlist'; id: string; follows: FollowedVideos; error: string | null; onRetry: () => void }) {
  const listState = useEpisodeListState();
  const title = kind === 'channel' ? 'Channel' : 'Playlist';
  if (!prefs().videos) {
    return (
      <Screen title={title} largeTitle={false}>
        <SheetScroll>
          <Help>{`Watching videos with their subtitles is off. Turn it on in ${LISTENING_SETTING}. Your iPhone then asks YouTube for a video's subtitles when you add one, and sends them to your server.`}</Help>
          <Button label={`Open ${LISTENING_PAGE}`} variant="secondary" onPress={() => router.push('/read-listening')} />
        </SheetScroll>
      </Screen>
    );
  }
  if (error) return <Screen title={title} largeTitle={false}><Loading error={error} onRetry={onRetry} /></Screen>;
  const follow = follows.followOf(kind, id);
  return <MediaPageSkeleton kind={kind} of={`follow:${followKey(kind, id)}`} known={follow && { title: follow.title, author: follow.author, uri: follow.thumbnail }} view={videoViewOf(listState, id)} />;
}

/**
 * Reads what `load` gives from YouTube once the follows are known, so a followed list's videos new since
 * it was last opened can be listed apart (`opened` clears its count). `again` reads it once more.
 */
function useListed<T>(api: Api, load: () => Promise<T>, ids: (got: T) => string[], follow: { kind: 'channel' | 'playlist'; source: string }, what: string) {
  const on = prefs().videos;
  const follows = useFollowedVideos(api, on);
  const [got, setGot] = useState<{ value: T; fresh: ReadonlySet<string> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asked, setAsked] = useState(0);
  const opened = useRef(false);
  useEffect(() => {
    if (!on || !follows.loaded) return;
    let live = true;
    setError(null);
    load().then((value) => {
      if (!live) return;
      // Seen once per visit: reading it again (Try again) shouldn't list the same videos as new twice.
      const fresh = opened.current ? new Set<string>() : follows.opened(follow.kind, follow.source, ids(value));
      opened.current = true;
      setGot({ value, fresh });
    }, (e: unknown) => { if (live) setError(failureText(e, { what, next: 'Try again.' })); });
    return () => { live = false; };
  }, [on, follows.loaded, asked]); // eslint-disable-line react-hooks/exhaustive-deps
  return { got, error, follows, again: () => setAsked((n) => n + 1) };
}

/** A YouTube playlist as a page of its own (the `playlist` route), from Listen's Following, a link or a channel. */
export function PlaylistPage({ api, language, id }: { api: Api; language: GlossLanguage; id: string }) {
  const { got, error, follows, again } = useListed<Playlist>(api, () => fetchPlaylist(youtubeFetch(), id), (p) => p.videos.map((v) => v.id), { kind: 'playlist', source: id }, "Couldn't open the playlist.");
  if (!got) return <Waiting kind="playlist" id={id} follows={follows} error={error} onRetry={again} />;
  const list = got.value;
  const cover = list.videos[0] ? videoThumbnailUrl(list.videos[0].id) : '';
  const details: FollowDetails = { kind: 'playlist', source: list.id, language, title: list.title, author: list.videos[0]?.channel ?? '', thumbnail: cover };
  return <VideoList api={api} language={language} list={list} kind="playlist" cover={cover} follows={follows} details={details} fresh={got.fresh} link={`https://www.youtube.com/playlist?list=${list.id}`} />;
}

/** A YouTube channel as a page of its own (the `channel` route): its newest videos, played as a playlist's are, and its playlists. */
export function ChannelPage({ api, language, id }: { api: Api; language: GlossLanguage; id: string }) {
  const { got, error, follows, again } = useListed<Channel>(api, () => fetchChannel(youtubeFetch(), id), (ch) => ch.videos.map((v) => v.id), { kind: 'channel', source: id }, "Couldn't open the channel.");
  const [tab, setTab] = useState<'videos' | 'playlists'>('videos');
  const [playlists, setPlaylists] = useState<ChannelPlaylist[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  // The playlists are read the first time their tab is opened.
  useEffect(() => {
    if (tab !== 'playlists' || playlists) return;
    let live = true;
    setListError(null);
    fetchChannelPlaylists(youtubeFetch(), id).then((p) => { if (live) setPlaylists(p); }, (e: unknown) => {
      if (live) setListError(failureText(e, { what: "Couldn't list the channel's playlists.", next: 'Try again.' }));
    });
    return () => { live = false; };
  }, [tab, playlists, id]);
  const openPlaylist = useOpenOnce((playlist: string) => router.push({ pathname: '/playlist', params: { id: playlist, language } }));
  if (!got) return <Waiting kind="channel" id={id} follows={follows} error={error} onRetry={again} />;
  const channel = got.value;
  const details: FollowDetails = { kind: 'channel', source: channel.id, language, title: channel.title, author: '', thumbnail: channel.thumbnail };
  const tabs = (
    <Segments
      options={[{ value: 'videos', label: 'Videos' }, { value: 'playlists', label: 'Playlists' }]}
      value={tab}
      onChange={setTab}
    />
  );
  const instead = tab === 'playlists' ? (
    <>
      {listError ? <ErrorNote message={listError} /> : null}
      {playlists === null ? (listError ? null : (
        <Ghost>
          <Group>
            {[22, 30, 18, 26, 34, 20].map((n, i) => <NavRow key={i} first={i === 0} label={ghostWords(n)} detail="12 videos" onPress={() => undefined} />)}
          </Group>
        </Ghost>
      )) : playlists.length ? (
        <Group>
          {playlists.map((p, i) => (
            <NavRow key={p.id} first={i === 0} label={p.title} detail={follows.followOf('playlist', p.id) ? 'Following' : p.count} onPress={() => openPlaylist(p.id)} />
          ))}
        </Group>
      ) : <Help>This channel has no playlists.</Help>}
    </>
  ) : undefined;
  return (
    <VideoList
      api={api}
      language={language}
      list={{ id: channel.id, title: channel.title, videos: channel.videos, truncated: false }}
      kind="channel"
      cover={channel.thumbnail}
      follows={follows}
      details={details}
      fresh={got.fresh}
      link={`https://www.youtube.com/channel/${channel.id}`}
      tabs={tabs}
      note={PLAYER_NOTE}
      instead={instead}
    />
  );
}
