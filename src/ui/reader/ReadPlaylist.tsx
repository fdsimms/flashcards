import { router, Stack } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { useOpenOnce } from '../useOpenOnce';
import { ScrollView, View } from 'react-native';
import { type Api, type GlossLanguage } from '../../reader/api';
import { glossInfo } from '../../reader/languages';
import { canPick, itemState, MAX_BATCH, prepareLabel, skippedNote, toggled } from '../../reader/library';
import { videoLength, youtubeLink } from '../../reader/video';
import { fetchVideoCaptions } from '../../reader/youtubeCaptions';
import type { Playlist, PlaylistVideo } from '../../reader/youtubePlaylist';
import { showActionSheet } from '../actionSheet';
import { haptic } from '../haptics';
import { Button, Card, ErrorNote, Group, Help, Screen, SwipeAction, SwipeToReveal, Text, TextButton } from '../kit';
import { readable, space, type, useTheme } from '../theme';
import { BatchProgress, BatchReview } from './LibraryBatch';
import { usePrepareBatch } from './usePrepareBatch';
import { VideoRow } from './VideoRow';
import { setWatchList } from './watchList';
import { sharedChannel } from '../../reader/watchPlaylist';
import { emptyLine, VIDEO_FILTERS, VIDEO_SORTS, videoViewOf, viewVideos } from '../../reader/episodeView';
import { EpisodeViewBar } from './EpisodeViewBar';
import { setEpisodesArchived, setVideoView, useEpisodeListState } from './useEpisodeView';
import { setVideoWatched, useWatchedVideos } from './useWatchedVideos';

/** How often the list asks which videos are done while any is being prepared. */
const PREPARING_POLL_MS = 5000;

/**
 * A YouTube playlist's videos (docs/read-and-listen/architecture.md, "Playlists"), listed by the phone
 * (youtubePlaylist.ts). Nothing is read or translated until videos are picked: Check reads each one's
 * subtitles on the phone and asks the server what adding it would give, then Prepare adds them one
 * after another, and each opens on Watch once its text is made. A video already on the shelf says so,
 * and one watched to the end says Watched. `youtube` is the phone's guarded connection to YouTube, kept
 * by ReadVideo. A channel's videos are listed here too (ReadChannel), with its own `intro` above them.
 * `follow` puts Follow in the header ("Following channels and playlists"), and `fresh` lists the videos
 * new since it was last opened apart.
 */
export function ReadPlaylist({ api, language, playlist, youtube, toolbar, onBack, onDone, follow, fresh, intro, channel = false, backLabel = 'Another link' }: {
  api: Api;
  language: GlossLanguage;
  playlist: Playlist;
  youtube: typeof fetch;
  toolbar: React.ReactNode;
  onBack: () => void;
  onDone: () => void;
  follow?: { followed: boolean; onToggle: () => void; what: 'channel' | 'playlist' };
  fresh?: ReadonlySet<string>;
  intro?: React.ReactNode;
  /** A channel's newest videos (ReadChannel), which aren't counted: the list is only the latest ones. */
  channel?: boolean;
  backLabel?: string;
}) {
  const c = useTheme();
  // Leaves this screen, then opens the text: a double tap would leave twice, closing the screen under it too.
  // The list is handed to Watch (watchList.ts) so its playlist bar can offer the next video.
  const openText = useOpenOnce((id: number) => {
    setWatchList({ id: playlist.id, title: playlist.title, channel: sharedChannel(playlist.videos), videos: playlist.videos });
    onDone();
    router.push({ pathname: '/watch', params: { text: String(id), list: playlist.id } });
  });
  const name = glossInfo(language).name;
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [footerHeight, setFooterHeight] = useState(0);
  const [shelf, setShelf] = useState<Map<string, { textId: number; preparing: boolean; watched: boolean }>>(new Map());
  const [error, setError] = useState<string | null>(null);
  const batch = usePrepareBatch();
  // How the list is ordered and narrowed, and which videos are archived out of it (kept on the phone, per list).
  const listState = useEpisodeListState();
  const view = videoViewOf(listState, playlist.id);
  // Videos marked watched by hand, kept on the phone: they read Watched even when never prepared.
  const phoneMarked = useWatchedVideos();
  // Videos marked watched from outside the app (the MCP's mark_videos_watched), kept on the server: they read Watched too, but a mark here can't take them back.
  const [serverMarked, setServerMarked] = useState<ReadonlySet<string>>(new Set());
  const marked = useMemo(() => (serverMarked.size ? new Set([...phoneMarked, ...serverMarked]) : phoneMarked), [phoneMarked, serverMarked]);
  const archived = useMemo(() => new Set(listState.archived[playlist.id] ?? []), [listState, playlist.id]);
  // The row slid open to Archive; only one at a time.
  const [openId, setOpenId] = useState<string | null>(null);
  const ids = useMemo(() => playlist.videos.map((v) => v.id), [playlist]);
  const byChannel = useMemo(() => sharedChannel(playlist.videos), [playlist]);

  const loadShelf = async () => {
    const got = await api.videoShelf(language, ids);
    setShelf(new Map(got.videos.map((v) => [v.video_id, { textId: v.text_id, preparing: v.preparing, watched: v.watched }])));
    setServerMarked(new Set(got.marked));
  };
  useEffect(() => { void loadShelf().catch(() => undefined); }, [language, ids]); // eslint-disable-line react-hooks/exhaustive-deps

  const anyPreparing = [...shelf.values()].some((s) => s.preparing);
  useEffect(() => {
    if (!anyPreparing) return;
    const timer = setInterval(() => { void loadShelf().catch(() => undefined); }, PREPARING_POLL_MS);
    return () => clearInterval(timer);
  }, [anyPreparing]); // eslint-disable-line react-hooks/exhaustive-deps

  const checkPicked = () => {
    if (!picked.size || batch.phase !== 'idle') return;
    setError(null);
    void batch.check(playlist.videos.filter((v) => picked.has(v.id)).map((v) => {
      const link = youtubeLink(v.id);
      let captions: Awaited<ReturnType<typeof fetchVideoCaptions>> | null = null;
      return {
        key: v.id,
        title: v.title,
        check: async () => {
          captions = await fetchVideoCaptions(youtube, v.id, language, name);
          const found = await api.videoPreview(language, link, captions);
          return { seconds: found.seconds, cost_usd: found.cost_usd, coverage: found.coverage };
        },
        add: async () => {
          if (!captions) throw new Error('not checked');
          await api.addVideo(language, link, captions);
        },
      };
    }));
  };

  const prepare = async () => {
    const added = await batch.prepare();
    if (added) haptic.success();
    setPicked(new Set());
    await loadShelf().catch(() => undefined);
  };

  const busy = batch.phase === 'checking' || batch.phase === 'adding';
  const footer = batch.phase === 'review'
    ? <Button label={prepareLabel(batch.checked.length)} onPress={() => void prepare()} />
    : <Button label={picked.size ? `Check ${picked.size}` : 'Pick videos'} onPress={checkPicked} busy={busy} busyLabel={batch.phase === 'adding' ? 'Preparing' : 'Checking'} disabled={!picked.size || batch.phase !== 'idle'} />;
  const left = skippedNote(batch.skipped);
  // The whole list, whatever the view leaves out: a row's Watched is the shelf's or a mark, as in `row`.
  const watchedCount = playlist.videos.filter((v) => shelf.get(v.id)?.watched || marked.has(v.id)).length;
  const shown = viewVideos(playlist.videos, view, { shelf: (id) => shelf.get(id), archived, marked });
  const newOnes = fresh?.size ? shown.filter((v) => fresh.has(v.id)) : [];
  const rest = newOnes.length ? shown.filter((v) => !fresh?.has(v.id)) : shown;
  const archiveOne = (id: string, on: boolean) => { setEpisodesArchived(playlist.id, [id], on); haptic.tap(); };
  // The picked ones, archived or brought back by a button, since a swipe can't be found by VoiceOver.
  const archivePicked = () => {
    setEpisodesArchived(playlist.id, [...picked], view.filter !== 'archived');
    haptic.tap();
    setPicked(new Set());
  };
  const row = (v: PlaylistVideo & { published?: string }) => {
    const have = shelf.get(v.id);
    const state = itemState({ textId: have?.textId, preparing: have?.preparing });
    const length = v.seconds ? videoLength(v.seconds) : null;
    const isArchived = archived.has(v.id);
    const isWatched = !!have?.watched || marked.has(v.id);
    // The server's Watched (a finished reading, or a mark made outside the app) can't be taken back from here, only a mark made on this phone.
    const canUnmark = phoneMarked.has(v.id) && !serverMarked.has(v.id);
    const markWatched = (on: boolean) => { setVideoWatched(v.id, on); haptic.tap(); };
    const menu = () => {
      const watchedOption = isWatched ? (canUnmark ? 'Mark as Unwatched' : null) : 'Mark as Watched';
      const options = [...(watchedOption ? [watchedOption] : []), isArchived ? 'Unarchive' : 'Archive', 'Cancel'];
      showActionSheet({ title: v.title, options, cancelButtonIndex: options.length - 1 }, (i) => {
        if (watchedOption && i === 0) markWatched(!isWatched);
        else if (i === options.length - 2) archiveOne(v.id, !isArchived);
      });
    };
    // Tapping a row that's slid open closes it, rather than opening or picking the video.
    const tap = (go: () => void) => () => (openId === v.id ? setOpenId(null) : go());
    const inner = (
      <VideoRow
        id={v.id}
        title={v.title}
        // A channel's own videos say when they came out; a playlist's say whose they are.
        byline={v.published || v.channel}
        length={length}
        state={state === 'preparing' ? 'preparing' : state === 'ready' && have ? 'ready' : 'new'}
        watched={isWatched}
        picked={picked.has(v.id)}
        pickable={canPick(state, picked, v.id)}
        onPress={tap(() => (state === 'ready' && have ? openText(have.textId) : setPicked((p) => toggled(p, v.id))))}
        onLongPress={menu}
        onMenu={menu}
      />
    );
    return (
      <View key={v.id}>
        <SwipeToReveal
          open={openId === v.id}
          onOpenChange={(open) => setOpenId(open ? v.id : null)}
          onFullSwipe={() => archiveOne(v.id, !isArchived)}
          width={canUnmark || !isWatched ? 184 : 92}
          action={(
            <View style={{ flex: 1, flexDirection: 'row' }}>
              {canUnmark || !isWatched ? (
                <SwipeAction icon={isWatched ? 'arrow.counterclockwise' : 'checkmark'} label={isWatched ? 'Unwatched' : 'Watched'} accessibilityLabel={`Mark ${v.title} as ${isWatched ? 'unwatched' : 'watched'}`} onPress={() => { setOpenId(null); markWatched(!isWatched); }} />
              ) : null}
              <SwipeAction icon={isArchived ? 'tray.and.arrow.up' : 'archivebox'} label={isArchived ? 'Unarchive' : 'Archive'} accessibilityLabel={`${isArchived ? 'Unarchive' : 'Archive'} ${v.title}`} onPress={() => { setOpenId(null); archiveOne(v.id, !isArchived); }} />
            </View>
          )}
        >
          {inner}
        </SwipeToReveal>
      </View>
    );
  };
  const header = follow ? (
    <>
      {toolbar}
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button accessibilityLabel={follow.followed ? `Stop following this ${follow.what}` : `Follow this ${follow.what}`} onPress={follow.onToggle}>{follow.followed ? 'Following' : 'Follow'}</Stack.Toolbar.Button>
      </Stack.Toolbar>
    </>
  ) : toolbar;

  return (
    <Screen title={playlist.title} largeTitle={false} toolbar={header} footer={footer} onFooterLayout={setFooterHeight}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingTop: space.m, paddingBottom: space.l + footerHeight, gap: space.m }}>
        {error ? <ErrorNote message={error} /> : null}
        {batch.phase === 'checking' || batch.phase === 'adding' ? (
          <BatchProgress label={batch.phase === 'checking' ? 'Checking videos' : 'Preparing videos'} done={batch.progress.done} total={batch.progress.total} />
        ) : batch.phase === 'review' ? (
          <>
            <BatchReview checked={batch.checked} skipped={batch.skipped} />
            <TextButton label="Not now" onPress={batch.cancel} />
          </>
        ) : (
          <>
            {intro}
            <Card style={{ gap: space.xs }}>
              {channel ? null : <>
                {byChannel ? <Text style={{ ...type.subhead, fontWeight: '600', color: c.text }}>{byChannel}</Text> : null}
                <Text style={{ ...type.footnote, color: c.textSecondary }}>{`${playlist.videos.length}${playlist.truncated ? '+' : ''} videos`}</Text>
              </>}
              <Help>{`Pick the videos to read along with. Their ${name} subtitles are read on this phone, and videos without them are left out when checked.`}</Help>
              {playlist.truncated ? <Help>{`Only the first ${playlist.videos.length} videos are listed.`}</Help> : null}
            </Card>
            <EpisodeViewBar sort={view.sort} filter={view.filter} sorts={VIDEO_SORTS} filters={VIDEO_FILTERS} defaultFilter="all" onSort={(sort) => setVideoView(playlist.id, { ...view, sort })} onFilter={(filter) => setVideoView(playlist.id, { ...view, filter })} hideWatched={{ on: view.hideWatched, onToggle: () => setVideoView(playlist.id, { ...view, hideWatched: !view.hideWatched }) }} progress={{ done: watchedCount, total: playlist.videos.length, verb: 'watched' }} shown={shown.length} total={playlist.videos.length} noun="videos" />
            {picked.size ? <TextButton label={`${view.filter === 'archived' ? 'Unarchive' : 'Archive'} ${picked.size}`} icon={view.filter === 'archived' ? 'tray.and.arrow.up' : 'archivebox'} onPress={archivePicked} /> : null}
            {left ? <Help>{left}</Help> : null}
            {newOnes.length ? (
              <View style={{ gap: space.xs }}>
                <Text style={{ ...type.overline, color: c.textTertiary }}>New since you last looked</Text>
                <Group>{newOnes.map(row)}</Group>
              </View>
            ) : null}
            {shown.length ? <Group>{rest.map(row)}</Group> : <Help>{emptyLine(view.filter, 'video', view.hideWatched)}</Help>}
            {picked.size >= MAX_BATCH ? <Help>{`${MAX_BATCH} is the most to prepare at once. Prepare these, then pick more.`}</Help> : null}
            <TextButton label={backLabel} onPress={onBack} />
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
