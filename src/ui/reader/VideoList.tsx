import { router, Stack } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Image, Linking, ScrollView, View } from 'react-native';
import type { Api, GlossLanguage } from '../../reader/api';
import { failureText } from '../../core/failure';
import { emptyLine, VIDEO_FILTERS, VIDEO_SORTS, videoViewOf, viewVideos } from '../../reader/episodeView';
import { glossInfo } from '../../reader/languages';
import { MAX_BATCH, prepareLabel, skippedNote } from '../../reader/library';
import { videoLength, youtubeLink } from '../../reader/video';
import { firstToPlay, sharedChannel, shuffledIds, watchQueue, watchTarget, type QueueItem, type ShelfEntry, type WatchList } from '../../reader/watchPlaylist';
import { fetchVideoCaptions } from '../../reader/youtubeCaptions';
import type { Playlist, PlaylistVideo } from '../../reader/youtubePlaylist';
import { showActionSheet } from '../actionSheet';
import { haptic } from '../haptics';
import { Button, Group, Help, Screen, SwipeAction, SwipeToReveal, Text, TextButton } from '../kit';
import { PaintSelectionProvider } from '../PaintSelection';
import { SelectionBar, selectionToolbar } from '../SelectionBar';
import { radius, readable, smooth, space, type, useTheme } from '../theme';
import { useOpenOnce } from '../useOpenOnce';
import { useRowSelection } from '../useRowSelection';
import { EpisodeViewBar } from './EpisodeViewBar';
import { BatchProgress, BatchReview } from './LibraryBatch';
import { useAutoPrepareSwitch } from './useAutoPrepareSwitch';
import { setEpisodesArchived, setVideoView, useEpisodeListState } from './useEpisodeView';
import type { FollowDetails, FollowedVideos } from './useFollowedVideos';
import { usePrepareBatch } from './usePrepareBatch';
import { setVideoWatched, useWatchedVideos } from './useWatchedVideos';
import { VideoRow } from './VideoRow';
import { setWatchList } from './watchList';
import { youtubeFetch } from './youtubeFetch';

/** How often the list asks which videos are done while any is being prepared. */
const PREPARING_POLL_MS = 5000;

/** Wide enough for the Select panel's icon and name. */
const SWIPE_WIDTH = 92;

/**
 * A playlist's or a channel's videos as a page (docs/read-and-listen/architecture.md, "Playlists, channels and shows as pages"), watched
 * as a playlist first: Play starts at the first video not yet watched and Shuffle in a random order, and a
 * tap on a video plays it on Watch, prepared for reading along or not. Reading along is optional and asked
 * for on Watch, one video at a time, or here for several: swipe a video to the left (or Select videos in
 * the header's menu) to pick them, drag down the dots to pick a run, and the bar marks them watched,
 * archives them or prepares them (checked first, with the price). The header's menu also follows it, turns
 * on preparing its new videos, and opens it in YouTube. `fresh`: the videos new since a followed one was
 * last opened, listed apart. `above`: the channel's Videos and Playlists, and `instead` what its Playlists
 * shows in place of the videos.
 */
export function VideoList({ api, language, list, kind, cover, follows, details, fresh, link, above, instead }: {
  api: Api;
  language: GlossLanguage;
  list: Playlist & { videos: (PlaylistVideo & { published?: string })[] };
  kind: 'playlist' | 'channel';
  /** The picture at the top: the channel's own, or the playlist's first video's. */
  cover: string;
  follows: FollowedVideos;
  details: FollowDetails;
  fresh: ReadonlySet<string>;
  /** Where Open in YouTube goes. */
  link: string;
  above?: React.ReactNode;
  instead?: React.ReactNode;
}) {
  const c = useTheme();
  const name = glossInfo(language).name;
  const [footerHeight, setFooterHeight] = useState(0);
  const [shelf, setShelf] = useState<Map<string, ShelfEntry>>(new Map());
  const batch = usePrepareBatch();
  const select = useRowSelection();
  // How the list is ordered and narrowed, and which videos are archived out of it (kept on the phone, per list).
  const listState = useEpisodeListState();
  const view = videoViewOf(listState, list.id);
  // Videos marked watched by hand, kept on the phone: they read Watched even when never prepared.
  const phoneMarked = useWatchedVideos();
  // Videos marked watched from outside the app (the MCP's mark_videos_watched), kept on the server: they read Watched too, but a mark here can't take them back.
  const [serverMarked, setServerMarked] = useState<ReadonlySet<string>>(new Set());
  const marked = useMemo(() => (serverMarked.size ? new Set([...phoneMarked, ...serverMarked]) : phoneMarked), [phoneMarked, serverMarked]);
  const archived = useMemo(() => new Set(listState.archived[list.id] ?? []), [listState, list.id]);
  // The row slid open to Select; only one at a time.
  const [openId, setOpenId] = useState<string | null>(null);
  const ids = useMemo(() => list.videos.map((v) => v.id), [list]);
  const byChannel = useMemo(() => sharedChannel(list.videos), [list]);
  const followed = !!follows.followOf(details.kind, details.source);
  const auto = useAutoPrepareSwitch(details.kind, details.source, language, ids);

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

  // Every video with where it stands, in the list's own order: what Play, Shuffle and Watch's bar go through.
  const watchList: WatchList = { id: list.id, title: list.title, channel: byChannel, videos: list.videos, order: null };
  const queue = useMemo(() => watchQueue(watchList, (id) => shelf.get(id), archived, marked, null), [list, shelf, archived, marked]); // eslint-disable-line react-hooks/exhaustive-deps
  const byId = useMemo(() => new Map(queue.map((v) => [v.id, v])), [queue]);
  const itemOf = (v: PlaylistVideo): QueueItem => byId.get(v.id) ?? { ...v, textId: shelf.get(v.id)?.textId ?? null, preparing: !!shelf.get(v.id)?.preparing, watched: marked.has(v.id) };

  // Opens Watch on the video, handing it the list (watchList.ts) so its bar can go on to the next one.
  // A double tap would open it twice.
  const play = useOpenOnce((item: QueueItem, order: readonly string[] | null = null) => {
    setWatchList({ ...watchList, order });
    router.push({ pathname: '/watch', params: { ...watchTarget(item), language, list: list.id, play: '1' } });
  });
  const start = firstToPlay(queue);
  const shuffle = () => {
    const order = shuffledIds(queue.map((v) => v.id));
    const first = byId.get(order[0]);
    if (first) play(first, order);
  };

  // Checks the picked videos that aren't prepared (a batch at most), then shows what preparing them comes to.
  const readAlong = (picked: readonly string[]) => {
    const wanted = list.videos.filter((v) => picked.includes(v.id) && itemOf(v).textId === null);
    select.stop();
    if (!wanted.length) {
      Alert.alert('Already prepared', 'Every video picked can be read along with already.');
      return;
    }
    if (wanted.length > MAX_BATCH) Alert.alert(`Checking the first ${MAX_BATCH}`, `${MAX_BATCH} is the most to prepare at once. Prepare these, then pick more.`);
    void batch.check(wanted.slice(0, MAX_BATCH).map((v) => {
      const link = youtubeLink(v.id);
      let captions: Awaited<ReturnType<typeof fetchVideoCaptions>> | null = null;
      return {
        key: v.id,
        title: v.title,
        check: async () => {
          captions = await fetchVideoCaptions(youtubeFetch(), v.id, language, name);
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
    await loadShelf().catch(() => undefined);
  };

  const markWatched = (picked: readonly string[], on: boolean) => {
    for (const id of picked) setVideoWatched(id, on);
    haptic.tap();
    // The server's Watched (a finished reading, or a mark made outside the app) can't be taken back from here.
    const kept = on ? 0 : picked.filter((id) => byId.get(id)?.watched && (serverMarked.has(id) || shelf.get(id)?.watched)).length;
    if (kept) Alert.alert(kept === 1 ? '1 video stays watched' : `${kept} videos stay watched`, 'It was finished on Watch or marked outside Franki, which this list can’t take back.');
  };
  const archive = (picked: readonly string[], on: boolean) => { setEpisodesArchived(list.id, picked, on); haptic.tap(); };
  const bulk = (run: (picked: string[]) => void) => () => { const picked = [...select.selected]; select.stop(); run(picked); };
  const more = () => {
    const options = ['Mark as Unwatched', 'Unarchive', 'Cancel'];
    showActionSheet({ title: `${select.selected.size} selected`, options, cancelButtonIndex: 2 }, (i) => {
      if (i === 0) bulk((p) => markWatched(p, false))();
      else if (i === 1) bulk((p) => archive(p, false))();
    });
  };

  // The whole list, whatever the view leaves out, counted as a row's Watched is: finished on Watch, or marked.
  const watchedCount = list.videos.filter((v) => shelf.get(v.id)?.watched || marked.has(v.id)).length;
  const shown = viewVideos(list.videos, view, { shelf: (id) => shelf.get(id), archived, marked });
  const shownIds = shown.map((v) => v.id);
  const newOnes = fresh.size ? shown.filter((v) => fresh.has(v.id)) : [];
  const rest = newOnes.length ? shown.filter((v) => !fresh.has(v.id)) : shown;
  const left = skippedNote(batch.skipped);

  const row = (v: PlaylistVideo & { published?: string }) => {
    const item = itemOf(v);
    const isArchived = archived.has(v.id);
    const canUnmark = phoneMarked.has(v.id) && !serverMarked.has(v.id) && !shelf.get(v.id)?.watched;
    const menu = () => {
      const watchedOption = item.watched ? (canUnmark ? 'Mark as Unwatched' : null) : 'Mark as Watched';
      const readOption = item.textId === null ? 'Read along' : null;
      const options = [...(watchedOption ? [watchedOption] : []), isArchived ? 'Unarchive' : 'Archive', ...(readOption ? [readOption] : []), 'Select', 'Cancel'];
      showActionSheet({ title: v.title, options, cancelButtonIndex: options.length - 1 }, (i) => {
        const picked = options[i];
        if (picked === watchedOption) markWatched([v.id], !item.watched);
        else if (picked === 'Archive' || picked === 'Unarchive') archive([v.id], !isArchived);
        else if (picked === readOption) readAlong([v.id]);
        else if (picked === 'Select') select.start(v.id);
      });
    };
    // Tapping a row that's slid open closes it, rather than playing or picking the video.
    const tap = () => {
      if (openId === v.id) { setOpenId(null); return; }
      if (select.selecting) select.toggle(v.id);
      else play(item);
    };
    const pickThis = () => { setOpenId(null); if (select.selecting) select.toggle(v.id); else select.start(v.id); };
    return (
      <SwipeToReveal
        key={v.id}
        open={openId === v.id}
        onOpenChange={(open) => setOpenId(open ? v.id : null)}
        onFullSwipe={pickThis}
        width={SWIPE_WIDTH}
        action={<SwipeAction icon="checkmark.circle" label="Select" accessibilityLabel={`Select ${v.title}`} onPress={pickThis} />}
      >
        <VideoRow
          video={item}
          // A channel's own videos say when they came out; a playlist's say whose they are.
          byline={v.published || (byChannel ? '' : v.channel)}
          length={v.seconds ? videoLength(v.seconds) : null}
          selecting={select.selecting}
          selected={select.selected.has(v.id)}
          onPress={tap}
          onLongPress={menu}
          onMenu={menu}
        />
      </SwipeToReveal>
    );
  };

  const reviewing = batch.phase !== 'idle';
  const allPicked = shownIds.length > 0 && shownIds.every((id) => select.selected.has(id));
  const toolbar = select.selecting ? selectionToolbar({ allPicked, onDone: select.stop, onAll: () => select.all(shownIds) }) : (
    <Stack.Toolbar placement="right">
      <Stack.Toolbar.Menu icon="ellipsis.circle" accessibilityLabel="More">
        <Stack.Toolbar.MenuAction icon="checkmark.circle" subtitle="Or swipe a video to the left." disabled={!!instead || reviewing} onPress={() => select.start()}>Select videos</Stack.Toolbar.MenuAction>
        <Stack.Toolbar.MenuAction icon="text.badge.plus" isOn={auto.on} hidden={!followed || !auto.available} subtitle="Each new video, when Franki is next open, until this month's limit is reached." onPress={auto.toggle}>Prepare new videos automatically</Stack.Toolbar.MenuAction>
        <Stack.Toolbar.MenuAction icon="play.rectangle" onPress={() => void Linking.openURL(link)}>Open in YouTube</Stack.Toolbar.MenuAction>
        <Stack.Toolbar.MenuAction icon={followed ? 'minus.circle' : 'plus.circle'} destructive={followed} onPress={() => toggleFollow(follows, details, ids)}>{followed ? 'Stop following' : 'Follow'}</Stack.Toolbar.MenuAction>
      </Stack.Toolbar.Menu>
    </Stack.Toolbar>
  );
  const footer = batch.phase === 'review'
    ? <Button label={prepareLabel(batch.checked.length)} onPress={() => void prepare()} />
    : select.selecting
    ? <SelectionBar count={select.selected.size} actions={[
      { icon: 'checkmark', label: 'Watched', onPress: bulk((p) => markWatched(p, true)) },
      { icon: 'archivebox', label: 'Archive', onPress: bulk((p) => archive(p, true)) },
      { icon: 'text.alignleft', label: 'Read along', onPress: () => readAlong([...select.selected]) },
      { icon: 'ellipsis', label: 'More', onPress: more },
    ]} />
    : undefined;

  return (
    <Screen
      title={select.selecting ? `${select.selected.size} selected` : list.title}
      largeTitle={false}
      toolbar={toolbar}
      footer={footer}
      onFooterLayout={setFooterHeight}
    >
      <PaintSelectionProvider enabled={select.selecting} selected={select.selected} setSelected={select.setSelected} onPaintingChange={select.setPainting}>
        <ScrollView scrollEnabled={!select.painting} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingTop: space.m, paddingBottom: space.l + (footer ? footerHeight : 0), gap: space.m }}>
          {batch.phase === 'checking' || batch.phase === 'adding' ? (
            <BatchProgress label={batch.phase === 'checking' ? 'Checking videos' : 'Preparing videos'} done={batch.progress.done} total={batch.progress.total} />
          ) : batch.phase === 'review' ? (
            <>
              <BatchReview checked={batch.checked} skipped={batch.skipped} />
              <TextButton label="Not now" onPress={batch.cancel} />
            </>
          ) : (
            <>
              <View style={{ alignItems: 'center', gap: space.xs }}>
                {cover ? <Image source={{ uri: cover }} accessibilityIgnoresInvertColors style={{ width: kind === 'channel' ? 120 : 240, aspectRatio: kind === 'channel' ? 1 : 16 / 9, borderRadius: kind === 'channel' ? 60 : radius.m, ...smooth, backgroundColor: c.fill }} /> : null}
                <Text style={{ ...type.title, color: c.text, textAlign: 'center' }}>{list.title}</Text>
                {kind === 'playlist' && byChannel ? <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{byChannel}</Text> : null}
                {kind === 'playlist' ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{`${list.videos.length}${list.truncated ? '+' : ''} videos`}</Text> : null}
              </View>
              {above}
              {instead ?? (
                <>
                  {start && !select.selecting ? (
                    <View style={{ flexDirection: 'row', gap: space.s }}>
                      <Button style={{ flex: 1 }} icon="play.fill" label="Play" hint={start.title} onPress={() => play(start)} />
                      <Button variant="secondary" icon="shuffle" label="Shuffle" onPress={shuffle} />
                    </View>
                  ) : null}
                  <EpisodeViewBar sort={view.sort} filter={view.filter} sorts={VIDEO_SORTS} filters={VIDEO_FILTERS} defaultFilter="all" onSort={(sort) => setVideoView(list.id, { ...view, sort })} onFilter={(filter) => setVideoView(list.id, { ...view, filter })} hideWatched={{ on: view.hideWatched, onToggle: () => setVideoView(list.id, { ...view, hideWatched: !view.hideWatched }) }} progress={{ done: watchedCount, total: list.videos.length, verb: 'watched' }} shown={shown.length} total={list.videos.length} noun="videos" />
                  {left ? <Help>{left}</Help> : null}
                  {newOnes.length ? (
                    <View style={{ gap: space.xs }}>
                      <Text style={{ ...type.overline, color: c.textTertiary }}>New since you last looked</Text>
                      <Group>{newOnes.map(row)}</Group>
                    </View>
                  ) : null}
                  {shown.length ? <Group>{rest.map(row)}</Group> : <Help>{emptyLine(view.filter, 'video', view.hideWatched)}</Help>}
                  {list.truncated ? <Help>{`Only the first ${list.videos.length} videos are listed.`}</Help> : null}
                </>
              )}
            </>
          )}
        </ScrollView>
      </PaintSelectionProvider>
    </Screen>
  );
}

/** Follows the channel or playlist, or stops following it, saying so when the server refuses. */
export function toggleFollow(follows: FollowedVideos, details: FollowDetails, ids: readonly string[]) {
  const what = details.kind === 'channel' ? 'channel' : 'playlist';
  const was = !!follows.followOf(details.kind, details.source);
  follows.toggle(details, ids).then(() => haptic.tap(), (e: unknown) => {
    Alert.alert(was ? `Couldn't unfollow the ${what}` : `Couldn't follow the ${what}`, failureText(e, { next: 'Try again.' }));
  });
}
