import React, { useEffect, useState } from 'react';
import { ScrollView } from 'react-native';
import { Stack } from 'expo-router';
import type { Api, GlossLanguage } from '../../reader/api';
import { failureText } from '../../core/failure';
import { videoThumbnailUrl } from '../../reader/video';
import { fetchChannel, fetchChannelPlaylists, type Channel, type ChannelPlaylist } from '../../reader/youtubeChannel';
import { fetchPlaylist, type Playlist } from '../../reader/youtubePlaylist';
import { ErrorNote, Group, Help, Loading, NavRow, Screen, Segments, TextButton } from '../kit';
import { readable, space } from '../theme';
import { ReadPlaylist } from './ReadPlaylist';
import { AutoPrepareRow } from './AutoPrepareRow';
import type { FollowDetails, FollowedVideos } from './useFollowedVideos';

/** What a channel's screen says about playing its videos, under its Videos and Playlists. */
const PLAYER_NOTE = "YouTube videos play in YouTube's player while Franki is open, so they can't be downloaded or played with the screen locked.";

/** A video's picture on YouTube, as a playlist's cover when it is followed. */
const thumbnailOf = (videoId: string | undefined) => (videoId ? videoThumbnailUrl(videoId) : '');

/**
 * A YouTube channel (docs/read-and-listen/architecture.md, "Following channels and playlists"): its
 * newest videos, listed and picked as a playlist's are (ReadPlaylist), and its playlists, each opening
 * as a playlist does. Both are read by the phone (youtubeChannel.ts). Follow in the header keeps the
 * channel on Listen's Videos page with its new videos counted; a playlist opened from here has its own.
 * `toggle` follows or unfollows, saying so when it can't.
 */
export function ReadChannel({ api, language, channelId, youtube, follows, toggle, toolbar, onBack, onDone }: {
  api: Api;
  language: GlossLanguage;
  channelId: string;
  youtube: typeof fetch;
  follows: FollowedVideos;
  toggle: (details: FollowDetails, ids: readonly string[]) => void;
  toolbar: React.ReactNode;
  onBack: () => void;
  onDone: () => void;
}) {
  const [channel, setChannel] = useState<Channel | null>(null);
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'videos' | 'playlists'>('videos');
  const [playlists, setPlaylists] = useState<ChannelPlaylist[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [open, setOpen] = useState<{ playlist: Playlist; fresh: ReadonlySet<string> } | null>(null);
  const [opening, setOpening] = useState<string | null>(null);

  const load = () => {
    setError(null);
    let live = true;
    fetchChannel(youtube, channelId).then((got) => {
      if (!live) return;
      setChannel(got);
      setFresh(follows.opened('channel', channelId, got.videos.map((v) => v.id)));
    }, (e: unknown) => { if (live) setError(failureText(e, { what: "Couldn't open the channel.", next: 'Try again.' })); });
    return () => { live = false; };
  };
  useEffect(load, [channelId]); // eslint-disable-line react-hooks/exhaustive-deps

  // The playlists are read the first time their tab is opened.
  useEffect(() => {
    if (tab !== 'playlists' || playlists) return;
    let live = true;
    setListError(null);
    fetchChannelPlaylists(youtube, channelId).then((got) => { if (live) setPlaylists(got); }, (e: unknown) => {
      if (live) setListError(failureText(e, { what: "Couldn't list the channel's playlists.", next: 'Try again.' }));
    });
    return () => { live = false; };
  }, [tab, playlists, channelId, youtube]);

  const openPlaylist = async (id: string) => {
    if (opening) return;
    setOpening(id);
    setListError(null);
    try {
      const playlist = await fetchPlaylist(youtube, id);
      setOpen({ playlist, fresh: follows.opened('playlist', id, playlist.videos.map((v) => v.id)) });
    } catch (e) {
      setListError(failureText(e, { what: "Couldn't open the playlist.", next: 'Try again.' }));
    } finally {
      setOpening(null);
    }
  };

  if (open && channel) {
    const { playlist } = open;
    const details: FollowDetails = { kind: 'playlist', source: playlist.id, language, title: playlist.title, author: channel.title, thumbnail: thumbnailOf(playlist.videos[0]?.id) };
    return (
      <ReadPlaylist
        api={api}
        language={language}
        playlist={playlist}
        youtube={youtube}
        toolbar={toolbar}
        follow={{ what: 'playlist', followed: !!follows.followOf('playlist', playlist.id), onToggle: () => toggle(details, playlist.videos.map((v) => v.id)) }}
        fresh={open.fresh}
        intro={follows.followOf('playlist', playlist.id) ? <Group><AutoPrepareRow first kind="playlist" source={playlist.id} language={language} there={playlist.videos.map((v) => v.id)} /></Group> : undefined}
        backLabel={`Back to ${channel.title}`}
        onBack={() => setOpen(null)}
        onDone={onDone}
      />
    );
  }

  if (!channel) {
    return (
      <Screen title="A channel" largeTitle={false} toolbar={toolbar}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingTop: space.m, gap: space.m }}>
          {error ? <ErrorNote message={error} onRetry={load} /> : <Loading />}
          <TextButton label="Another link" onPress={onBack} />
        </ScrollView>
      </Screen>
    );
  }

  const ids = channel.videos.map((v) => v.id);
  const details: FollowDetails = { kind: 'channel', source: channel.id, language, title: channel.title, author: '', thumbnail: channel.thumbnail };
  const follow = { what: 'channel' as const, followed: !!follows.followOf('channel', channel.id), onToggle: () => toggle(details, ids) };
  // A followed channel's switch to prepare its new videos, under the tabs as in the mock.
  const prepareRow = follow.followed ? <Group><AutoPrepareRow first kind="channel" source={channel.id} language={language} there={ids} /></Group> : null;
  const tabs = (
    <Segments
      options={[{ value: 'videos', label: 'Videos' }, { value: 'playlists', label: 'Playlists' }]}
      value={tab}
      onChange={setTab}
    />
  );

  if (tab === 'videos') {
    return (
      <ReadPlaylist
        api={api}
        language={language}
        playlist={{ id: channel.id, title: channel.title, videos: channel.videos, truncated: false }}
        youtube={youtube}
        toolbar={toolbar}
        follow={follow}
        fresh={fresh}
        channel
        intro={<>{tabs}{prepareRow}<Help>{PLAYER_NOTE}</Help></>}
        onBack={onBack}
        onDone={onDone}
      />
    );
  }

  return (
    <Screen
      title={channel.title}
      largeTitle={false}
      toolbar={(
        <>
          {toolbar}
          <Stack.Toolbar placement="right">
            <Stack.Toolbar.Button accessibilityLabel={follow.followed ? 'Stop following this channel' : 'Follow this channel'} onPress={follow.onToggle}>{follow.followed ? 'Following' : 'Follow'}</Stack.Toolbar.Button>
          </Stack.Toolbar>
        </>
      )}
    >
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingTop: space.m, paddingBottom: space.l, gap: space.m }}>
        {tabs}
        {prepareRow}
        <Help>{PLAYER_NOTE}</Help>
        {listError ? <ErrorNote message={listError} /> : null}
        {playlists === null ? (listError ? null : <Loading />) : playlists.length ? (
          <Group>
            {playlists.map((p, i) => (
              <NavRow key={p.id} first={i === 0} label={p.title} detail={follows.followOf('playlist', p.id) ? 'Following' : p.count} working={opening === p.id} disabled={opening !== null} onPress={() => void openPlaylist(p.id)} />
            ))}
          </Group>
        ) : <Help>This channel has no playlists.</Help>}
        <TextButton label="Another link" onPress={onBack} />
      </ScrollView>
    </Screen>
  );
}
