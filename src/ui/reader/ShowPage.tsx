import { router, Stack } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, Image, ScrollView, View } from 'react-native';
import { type Api, ApiError, type GlossLanguage, type PodcastEpisodes, type PodcastFollow, type PodcastPreview } from '../../reader/api';
import { episodeItem, episodeKey } from '../../reader/audioQueue';
import { isAuto, savedOf } from '../../reader/episodeDownloads';
import { placeOf } from '../../reader/episodePlaces';
import { viewOf } from '../../reader/episodeView';
import { itemState, MAX_BATCH, prepareLabel } from '../../reader/library';
import { coverageNote, costText, moreNewWords, newWordsTitle, percentKnown } from '../../reader/ownText';
import { newEpisodeGuids, newestWithTranscript, readableTextId, rememberShow, showPlayFrom, transcribeAsk } from '../../reader/podcasts';
import { loadShows, saveFollowsCopy, saveShows } from '../../reader/podcastStorage';
import { prefs } from '../../reader/storage';
import { videoLength } from '../../reader/video';
import { failureText } from '../../core/failure';
import { haptic } from '../haptics';
import { Button, Card, ErrorNote, Help, Loading, Meter, Screen, Text } from '../kit';
import { PaintSelectionProvider } from '../PaintSelection';
import { SelectionBar, selectionToolbar } from '../SelectionBar';
import { radius, readable, smooth, space, type, useTheme } from '../theme';
import { useAudioQueue } from '../useAudioQueue';
import { useOpenOnce } from '../useOpenOnce';
import { useQueueMenu } from '../useQueueMenu';
import { useRenderWindow } from '../useRenderWindow';
import { useRowSelection } from '../useRowSelection';
import { showActionSheet } from '../actionSheet';
import { EpisodeDetail } from './EpisodeDetail';
import { episodeDownloads, useEpisodeDownloads } from './episodeDownloadStore';
import { ShowEpisodeList, shownEpisodes, type Episode } from './ShowEpisodeList';
import { UpNextCard } from './UpNextCard';
import { useAutoPrepareSwitch } from './useAutoPrepareSwitch';
import { useEpisodeDownloadActions } from './useEpisodeDownloadActions';
import { useEpisodeKnown } from './useEpisodeKnown';
import { finishEpisode, unfinishEpisode, useEpisodePlaces } from './useEpisodePlaces';
import { setEpisodesArchived, setEpisodeView, useEpisodeListState } from './useEpisodeView';
import { useFollowedShows } from './useFollowedShows';
import { useOpenPlayer } from './useOpenPlayer';
import { usePrepareBatch } from './usePrepareBatch';

/** How often a transcription is asked about while Azure works. */
const TRANSCRIBE_POLL_MS = 4000;
/** How often the list asks which episodes are done while any is being prepared. */
const PREPARING_POLL_MS = 5000;

/** What the page shows: the show's episodes, one episode opened, or an episode checked before it's added. */
type Step = { kind: 'episodes' } | { kind: 'episode'; guid: string } | { kind: 'preview'; guid: string; found: PodcastPreview };

/**
 * A podcast show as a page of its own (the `show` route; docs/read-and-listen/architecture.md, "A show's
 * page"), from Listen's Following, Now Playing, a link or the podcast sheet's search: its episodes, played
 * as a podcast app plays them first (Resume or Play, and each row's play button), with reading along
 * optional: an episode opened (EpisodeDetail) is checked and added to Listen one at a time, and several are
 * picked by swiping one to the left (or Select episodes in the header's menu), with the bar marking them
 * played, archiving or downloading them, or preparing them (checked first, with the price). The header's
 * menu also follows the show and, once followed, downloads or prepares its new episodes. `feed` is its
 * feed or an Apple Podcasts link; `guid` (with `at`) opens that episode as Now Playing's button asks:
 * on Watch if it's on Listen, else its check.
 */
export function ShowPage({ api, language, feed, guid, at }: { api: Api; language: GlossLanguage; feed: string; guid?: string; at?: number }) {
  const on = prefs().podcasts;
  const shows = useFollowedShows(api, on);
  const [listed, setListed] = useState<PodcastEpisodes | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asked, setAsked] = useState(0);
  useEffect(() => {
    if (!on || !shows.loaded) return;
    let live = true;
    setError(null);
    api.podcastEpisodes(language, feed).then((got) => { if (live) setListed(got); }, (e: unknown) => {
      if (live) setError(e instanceof ApiError ? e.message : failureText(e, { what: "Couldn't open the podcast.", next: 'Try again.' }));
    });
    return () => { live = false; };
  }, [on, shows.loaded, asked]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!on) {
    return (
      <Screen title="Podcast" largeTitle={false}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingTop: space.m, gap: space.m }}>
          <Help>Listening to podcasts with their transcripts is off. Turn it on in Settings, Reading and listening, Podcasts. Your server then asks Apple's podcast directory and a show's feed when you look for an episode.</Help>
          <Button label="Open Reading and listening" variant="secondary" onPress={() => router.push('/read-listening')} />
        </ScrollView>
      </Screen>
    );
  }
  if (!listed) {
    return (
      <Screen title="Podcast" largeTitle={false}>
        <Loading error={error} onRetry={() => setAsked((n) => n + 1)} />
      </Screen>
    );
  }
  return <ShowBody api={api} language={language} first={listed} shows={shows} guid={guid} at={at} />;
}

function ShowBody({ api, language, first, shows, guid, at }: { api: Api; language: GlossLanguage; first: PodcastEpisodes; shows: ReturnType<typeof useFollowedShows>; guid?: string; at?: number }) {
  const c = useTheme();
  const [listed, setListed] = useState(first);
  const feed = listed.show.feed;
  const [step, setStep] = useState<Step>({ kind: 'episodes' });
  const [busy, setBusy] = useState<'check' | 'transcribe' | 'add' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [footerHeight, setFooterHeight] = useState(0);
  const queue = useAudioQueue();
  const queueMenu = useQueueMenu();
  const openPlayer = useOpenPlayer();
  const places = useEpisodePlaces();
  const downloadActions = useEpisodeDownloadActions();
  const downloads = useEpisodeDownloads();
  const listState = useEpisodeListState();
  const batch = usePrepareBatch();
  const select = useRowSelection();
  const drawn = useRenderWindow();
  const known = useEpisodeKnown(api, language, feed, listed.episodes);
  const { followed, setFollowed, setCounts } = shows;
  const isFollowed = followed.some((f) => f.feed === feed);
  const autoShow = { feed, title: listed.show.title, artwork: listed.show.artwork, language };
  const autoDownload = isAuto(downloads, feed);
  const autoPrepare = useAutoPrepareSwitch('podcast', feed, language);
  const archived = new Set(listState.archived[feed] ?? []);
  const view = viewOf(listState, feed);
  const isDownloaded = (g: string) => !!savedOf(downloads, feed, g);
  const openText = useOpenOnce((id: number, from?: number) => router.push({ pathname: '/watch', params: { text: String(id), ...(from ? { at: String(Math.round(from)) } : {}) } }));

  // An ApiError's message is written for a person (a failed connection is one); anything else is a bug, so its text goes last.
  const fail = (e: unknown, fallback: string) => setError(e instanceof ApiError ? e.message : failureText(e, { next: fallback }));
  const reload = async () => {
    try {
      setListed(await api.podcastEpisodes(language, feed));
    } catch {
      // The rows keep their old state until the next poll or visit.
    }
  };
  const remember = () => {
    const { show } = listed;
    void loadShows().then((list) => saveShows(rememberShow(list, { title: show.title, author: show.author, feed: show.feed, artwork: show.artwork, usedAt: Date.now() })));
  };

  // Opening a followed show lists its new episodes apart and clears its count: its new ones are counted
  // from the newest episode with a transcript it has now. Once, as it opens.
  const [fresh] = useState<ReadonlySet<string>>(() => {
    const follow = followed.find((f) => f.feed === first.show.feed);
    return new Set(follow ? newEpisodeGuids(first.episodes, follow.seen_guid) : []);
  });
  useEffect(() => {
    const follow = followed.find((f) => f.feed === feed);
    const newest = newestWithTranscript(first.episodes);
    if (!follow || newest === undefined || newest === follow.seen_guid) return;
    setCounts((n) => ({ ...n, [feed]: 0 }));
    const next = followed.map((f) => (f.feed === feed ? { ...f, seen_guid: newest } : f));
    setFollowed(next);
    saveFollowsCopy(next);
    // A count that isn't cleared on the server comes back next time, which says nothing is lost.
    api.podcastSeen(feed, newest).catch(() => undefined);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const following = useRef(false);
  const toggleFollow = async () => {
    if (following.current) return;
    following.current = true;
    setError(null);
    const was = isFollowed;
    try {
      let next: PodcastFollow[];
      if (was) {
        await api.unfollowPodcast(feed);
        next = followed.filter((f) => f.feed !== feed);
        // Only a followed show downloads its new episodes; what's downloaded stays.
        episodeDownloads.setAuto(autoShow, false);
      } else {
        const got = await api.followPodcast(feed, newestWithTranscript(listed.episodes) ?? '', language);
        next = [...followed, got];
      }
      setFollowed(next);
      saveFollowsCopy(next);
      haptic.tap();
    } catch (e) {
      Alert.alert(was ? "Couldn't unfollow the show" : "Couldn't follow the show", e instanceof ApiError ? e.message : failureText(e, { next: 'Try again.' }));
    } finally {
      following.current = false;
    }
  };

  const check = async (g: string) => {
    setBusy('check');
    setError(null);
    try {
      const found = await api.podcastPreview(language, feed, g);
      setStep({ kind: 'preview', guid: g, found });
    } catch (e) {
      fail(e, "Couldn't check the episode. Try again.");
    } finally {
      setBusy(null);
    }
  };

  // Azure transcribes the episode in the background; the page asks until it's ready, then checks
  // it as any episode. A page left meanwhile stops asking (the server carries on).
  const opening = useRef(0);
  useEffect(() => () => { opening.current++; }, []);
  const transcribe = async (g: string) => {
    const mine = ++opening.current;
    setStep({ kind: 'episode', guid: g });
    setBusy('transcribe');
    setError(null);
    try {
      let state = await api.transcribePodcast(language, feed, g);
      while (state.state === 'transcribing') {
        await new Promise((resolve) => setTimeout(resolve, TRANSCRIBE_POLL_MS));
        if (opening.current !== mine) return;
        state = await api.podcastTranscript(feed, g);
      }
      if (opening.current !== mine) return;
      if (state.state !== 'ready') {
        setBusy(null);
        // "none" means the server no longer knows this job, which happens when it restarted meanwhile.
        setError(state.error ?? "Couldn't transcribe the episode. The server lost track of it, probably because it restarted. Try again.");
        return;
      }
      await check(g);
    } catch (e) {
      if (opening.current !== mine) return;
      setBusy(null);
      fail(e, "Couldn't transcribe the episode. Try again.");
    }
  };
  const askTranscribe = (e: Episode) => {
    if (busy || e.transcribe_usd == null) return;
    Alert.alert('Transcribe this episode?', transcribeAsk(e), [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Transcribe', onPress: () => void transcribe(e.guid) },
    ]);
  };

  // An Apple Podcasts link to an episode goes straight to its check, and Now Playing's button to its episode.
  useEffect(() => {
    const target = first.picked ?? guid;
    if (!target) return;
    const episode = first.episodes.find((e) => e.guid === target);
    const readable = readableTextId(episode);
    if (readable != null) router.replace({ pathname: '/watch', params: { text: String(readable), ...(at ? { at: String(Math.round(at)) } : {}) } });
    else if (!episode || episode.transcript) void check(target);
    else {
      setStep({ kind: 'episode', guid: target });
      if (episode.transcribe_usd != null) askTranscribe(episode);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const add = async () => {
    if (step.kind !== 'preview' || busy) return;
    setBusy('add');
    setError(null);
    try {
      await api.addPodcast(language, feed, step.guid);
      remember();
      haptic.success();
      setStep({ kind: 'episodes' });
      await reload();
    } catch (e) {
      fail(e, "Couldn't add the episode. Try again.");
    } finally {
      setBusy(null);
    }
  };

  // While an episode is being translated and glossed, the list asks again for whether it's ready.
  const anyPreparing = listed.episodes.some((e) => e.preparing);
  useEffect(() => {
    if (!anyPreparing) return;
    const timer = setInterval(() => { void reload(); }, PREPARING_POLL_MS);
    return () => clearInterval(timer);
  }, [anyPreparing]); // eslint-disable-line react-hooks/exhaustive-deps

  const itemOf = (e: Episode) => episodeItem(listed.show, e, language);
  const episodesOf = (guids: readonly string[]) => listed.episodes.filter((e) => guids.includes(e.guid));

  // Archiving hides episodes from the show's list (on this phone only). Downloaded ones ask whether their files go too.
  const archive = (guids: readonly string[], on: boolean) => {
    const kept = on ? episodesOf(guids).filter((e) => isDownloaded(e.guid)) : [];
    if (!kept.length) { setEpisodesArchived(feed, guids, on); haptic.tap(); return; }
    Alert.alert(kept.length === 1 ? 'Remove the download too?' : 'Remove the downloads too?', kept.length === 1 ? `"${kept[0].title}" is downloaded to this iPhone.` : `${kept.length} of them are downloaded to this iPhone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: kept.length === 1 ? 'Keep Download' : 'Keep Downloads', onPress: () => setEpisodesArchived(feed, guids, true) },
      { text: kept.length === 1 ? 'Remove Download' : 'Remove Downloads', style: 'destructive', onPress: () => { setEpisodesArchived(feed, guids, true); episodeDownloads.remove(kept.map((e) => episodeKey(feed, e.guid))); } },
    ]);
  };

  // Played is a mark on the phone (its place).
  const setPlayed = (guids: readonly string[], played: boolean) => {
    for (const e of episodesOf(guids)) {
      const item = itemOf(e);
      if (played) finishEpisode(item, null); else unfinishEpisode(item);
    }
    haptic.tap();
  };

  // Checks the picked episodes that aren't on Listen and have a transcript (a batch at most), then shows the
  // price. A single one without a transcript asks to transcribe it; several leave those out, and say so.
  const readAlong = (guids: readonly string[]) => {
    select.stop();
    const idle = episodesOf(guids).filter((e) => itemState({ textId: e.text_id, preparing: e.preparing }) === 'idle');
    if (!idle.length) { Alert.alert('Already on Listen', 'Every episode picked can be read along with already, or is being prepared.'); return; }
    if (idle.length === 1 && !idle[0].transcript) {
      if (idle[0].transcribe_usd != null) askTranscribe(idle[0]);
      else Alert.alert("Can't read along", `"${idle[0].title}" has no transcript, and can't be transcribed.`);
      return;
    }
    const ready = idle.filter((e) => e.transcript);
    const notes = [
      ...(idle.length > ready.length ? [`${idle.length - ready.length} with no transcript ${idle.length - ready.length === 1 ? 'is' : 'are'} left out. Open one to have it transcribed.`] : []),
      ...(ready.length > MAX_BATCH ? [`${MAX_BATCH} is the most to prepare at once, so the first ${MAX_BATCH} are checked.`] : []),
    ];
    if (notes.length) Alert.alert(ready.length ? 'Some are left out' : 'No transcripts', notes.join('\n\n'));
    if (!ready.length) return;
    void batch.check(ready.slice(0, MAX_BATCH).map((e) => ({
      key: e.guid,
      title: e.title,
      check: async () => {
        const found = await api.podcastPreview(language, feed, e.guid);
        return { seconds: found.seconds, cost_usd: found.cost_usd, coverage: found.coverage };
      },
      add: async () => { await api.addPodcast(language, feed, e.guid); },
    })));
  };
  const prepare = async () => {
    const added = await batch.prepare();
    if (added) { remember(); haptic.success(); }
    await reload();
  };

  const bulk = (run: (picked: string[]) => void) => () => { const picked = [...select.selected]; select.stop(); run(picked); };
  const playable = (guids: readonly string[]) => episodesOf(guids).filter((e) => e.audio).map(itemOf);
  const more = () => {
    const options = ['Remove Download', 'Mark as Unplayed', 'Unarchive', 'Cancel'];
    showActionSheet({ title: `${select.selected.size} selected`, options, cancelButtonIndex: 3, destructiveButtonIndex: 0 }, (i) => {
      if (i === 0) bulk((p) => downloadActions.removeMany(playable(p)))();
      else if (i === 1) bulk((p) => setPlayed(p, false))();
      else if (i === 2) bulk((p) => archive(p, false))();
    });
  };

  const opened = step.kind === 'episode' ? listed.episodes.find((e) => e.guid === step.guid) : undefined;
  // An episode on this iPhone: Remove Download is in the header's ⋯ menu, out of the way of Play and Read along.
  const removal = opened?.audio ? downloadActions.extras(episodeItem(listed.show, { ...opened, audio: opened.audio }, language))[0] : undefined;
  const shownGuids = shownEpisodes(listed, view, places, archived, isDownloaded, known).map((e) => e.guid);
  const allPicked = shownGuids.length > 0 && shownGuids.every((g) => select.selected.has(g));
  // The whole list, whatever the view leaves out: Played is a mark or a finished listen, as in each row's tag.
  const playedCount = listed.episodes.filter((e) => e.marked || placeOf(places, feed, e.guid)?.finished).length;
  const start = showPlayFrom(listed.episodes.filter((e) => !archived.has(e.guid)), (g) => placeOf(places, feed, g));
  const play = (e: Episode) => { queue.playNow(itemOf(e)); openPlayer(itemOf(e)); };

  const toolbar = step.kind !== 'episodes'
    ? (removal?.destructive ? (
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Menu icon="ellipsis" accessibilityLabel="Episode options">
          <Stack.Toolbar.MenuAction destructive icon="trash" onPress={removal.onPress}>{removal.label}</Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
      </Stack.Toolbar>
    ) : null)
    : select.selecting ? selectionToolbar({ allPicked, onDone: select.stop, onAll: () => select.all(shownGuids) }) : (
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Menu icon="ellipsis.circle" accessibilityLabel="More">
          <Stack.Toolbar.MenuAction icon="checkmark.circle" subtitle="Or swipe an episode to the left." disabled={batch.phase !== 'idle'} onPress={() => select.start()}>Select episodes</Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction icon="arrow.down.circle" isOn={autoDownload} hidden={!isFollowed} subtitle="Free. Keeps the newest few on this iPhone." onPress={() => episodeDownloads.setAuto(autoShow, !autoDownload)}>Download new episodes</Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction icon="text.badge.plus" isOn={autoPrepare.on} hidden={!isFollowed || !autoPrepare.available} subtitle="Each new episode, until this month's limit is reached." onPress={autoPrepare.toggle}>Prepare new episodes automatically</Stack.Toolbar.MenuAction>
          <Stack.Toolbar.MenuAction icon={isFollowed ? 'minus.circle' : 'plus.circle'} destructive={isFollowed} onPress={() => void toggleFollow()}>{isFollowed ? 'Stop following' : 'Follow'}</Stack.Toolbar.MenuAction>
        </Stack.Toolbar.Menu>
      </Stack.Toolbar>
    );

  const footer = step.kind === 'preview'
    ? <Button label="Add to Listen" onPress={() => void add()} busy={busy === 'add'} busyLabel="Adding" />
    : step.kind === 'episode'
      ? <Button label="Back to episodes" variant="secondary" onPress={() => { setError(null); setStep({ kind: 'episodes' }); }} disabled={busy === 'check'} />
    : batch.phase === 'review'
      ? <Button label={prepareLabel(batch.checked.length)} onPress={() => void prepare()} />
    : select.selecting
      ? <SelectionBar count={select.selected.size} actions={[
        { icon: 'checkmark', label: 'Played', onPress: bulk((p) => setPlayed(p, true)) },
        { icon: 'archivebox', label: 'Archive', onPress: bulk((p) => archive(p, true)) },
        { icon: 'arrow.down.circle', label: 'Download', onPress: bulk((p) => downloadActions.downloadMany(playable(p))) },
        { icon: 'text.alignleft', label: 'Read along', onPress: () => readAlong([...select.selected]) },
        { icon: 'ellipsis', label: 'More', onPress: more },
      ]} />
    : undefined;

  const transcribing = (
    <Card style={{ gap: space.s }}>
      <Text style={{ ...type.overline, color: c.textTertiary }}>Transcribing</Text>
      <Help>About a minute for a half-hour episode. You can leave this page: it carries on, and the episode shows as transcribed next time.</Help>
      <Loading />
    </Card>
  );

  return (
    <Screen
      title={select.selecting ? `${select.selected.size} selected` : step.kind === 'episodes' ? listed.show.title : opened?.title ?? listed.show.title}
      largeTitle={false}
      toolbar={toolbar}
      footer={footer}
      onFooterLayout={setFooterHeight}
    >
      <PaintSelectionProvider enabled={select.selecting} selected={select.selected} setSelected={select.setSelected} onPaintingChange={select.setPainting}>
        <ScrollView scrollEnabled={!select.painting} onScroll={drawn.onScroll} scrollEventThrottle={64} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingTop: space.m, paddingBottom: space.l + (footer ? footerHeight : 0), gap: space.m }}>
          {error ? <ErrorNote message={error} /> : null}
          {busy === 'check' ? <Loading /> : busy === 'transcribe' ? transcribing : step.kind === 'preview' ? (
            <PodcastPreviewCards preview={step.found} />
          ) : step.kind === 'episode' ? (
            opened ? (
              <EpisodeDetail
                listed={listed}
                episode={opened}
                language={language}
                onPlay={() => play(opened)}
                onTranscribe={() => askTranscribe(opened)}
                onCheck={() => void check(opened.guid)}
                onOpenText={openText}
              />
            ) : <Help>This episode isn't in the show's list any more.</Help>
          ) : (
            <>
              {batch.phase === 'idle' ? (
                <View style={{ alignItems: 'center', gap: space.xs }}>
                  {listed.show.artwork ? <Image source={{ uri: listed.show.artwork }} accessibilityIgnoresInvertColors style={{ width: 160, height: 160, borderRadius: radius.l, ...smooth, backgroundColor: c.fill }} /> : null}
                  <Text style={{ ...type.title, color: c.text, textAlign: 'center' }}>{listed.show.title}</Text>
                  {listed.show.author ? <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{listed.show.author}</Text> : null}
                  <Text style={{ ...type.footnote, color: c.textSecondary }}>{`${listed.episodes.length} episodes`}</Text>
                </View>
              ) : null}
              {batch.phase === 'idle' ? (
                <UpNextCard next={start && !select.selecting ? { title: start.episode.title, playLabel: start.resume ? 'Resume' : 'Play', onPlay: () => play(start.episode) } : undefined} progress={{ done: playedCount, total: listed.episodes.length, verb: 'played' }} />
              ) : null}
              <ShowEpisodeList
                listed={listed}
                known={known}
                fresh={fresh}
                batch={batch}
                select={select}
                limit={drawn.limit}
                onOpen={(e) => { setError(null); setStep({ kind: 'episode', guid: e.guid }); }}
                places={places}
                onPlay={play}
                onMenu={(e) => {
                  const item = itemOf(e);
                  const isArchived = archived.has(e.guid);
                  const played = placeOf(places, item.feed, item.guid)?.finished;
                  queueMenu(item, [
                    ...downloadActions.extras(item),
                    { label: played ? 'Mark as Unplayed' : 'Mark as Played', onPress: () => setPlayed([e.guid], !played) },
                    { label: isArchived ? 'Unarchive' : 'Archive', onPress: () => archive([e.guid], !isArchived) },
                    { label: 'Select', onPress: () => select.start(e.guid) },
                  ]);
                }}
                markOf={downloadActions.mark}
                view={view}
                onView={(v) => setEpisodeView(feed, v)}
                archived={archived}
                isDownloaded={isDownloaded}
              />
            </>
          )}
        </ScrollView>
      </PaintSelectionProvider>
    </Screen>
  );
}

/** What adding it would give: the episode, how much is known, the new words, and the cost. */
function PodcastPreviewCards({ preview }: { preview: PodcastPreview }) {
  const c = useTheme();
  const note = coverageNote(preview);
  const more = moreNewWords(preview);
  return (
    <>
      <Card style={{ gap: space.xs }}>
        <Text style={{ ...type.headline, color: c.text }}>{preview.title}</Text>
        <Text style={{ ...type.footnote, color: c.textSecondary }}>{`${preview.show}\n${videoLength(preview.seconds)}`}</Text>
      </Card>
      <Card style={{ gap: space.s }}>
        <Text style={{ ...type.overline, color: c.textSecondary }}>Words you know</Text>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.s }} accessible accessibilityLabel={`${percentKnown(preview)} of the words in it`}>
          <Text style={{ ...type.title, fontSize: 30, color: c.text, fontVariant: ['tabular-nums'] }}>{percentKnown(preview)}</Text>
          <Text style={{ ...type.subhead, color: c.textSecondary }}>of the words in it</Text>
        </View>
        <Meter value={preview.coverage} color={c.accent} />
        {note ? <Help>{note}</Help> : null}
      </Card>
      <Card style={{ gap: space.s }}>
        <Text style={{ ...type.overline, color: c.textSecondary }}>{newWordsTitle(preview)}</Text>
        {preview.new_words.length ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs + 2 }}>
            {preview.new_words.map((w) => (
              <Text key={w} style={{ ...type.subhead, color: c.text, backgroundColor: c.fill, borderRadius: radius.s, overflow: 'hidden', paddingHorizontal: space.s, paddingVertical: 3 }}>{w}</Text>
            ))}
            {more ? <Text style={{ ...type.subhead, color: c.textSecondary, paddingHorizontal: space.s, paddingVertical: 3 }}>{`+${more}`}</Text> : null}
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m }}>
          <Text style={{ ...type.subhead, color: c.text, flex: 1 }}>{`${preview.lines} lines, translating`}</Text>
          <Text style={{ ...type.subhead, color: c.textSecondary, fontVariant: ['tabular-nums'] }}>{costText(preview.cost_usd)}</Text>
        </View>
      </Card>
    </>
  );
}
