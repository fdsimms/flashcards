import { router, Stack } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { useOpenOnce } from '../useOpenOnce';
import { Alert, Keyboard, ScrollView, View } from 'react-native';
import { type Api, ApiError, type GlossLanguage, type PodcastEpisodes, type PodcastFollow, type PodcastPreview, type PodcastShow } from '../../reader/api';
import { flaggedName, glossInfo, TEXT_LANGUAGE_ORDER } from '../../reader/languages';
import { coverageNote, costText, knownTag, moreNewWords, newWordsTitle, percentKnown } from '../../reader/ownText';
import { canPick, episodeRowDetail, followedIn, isLink, newEpisodeGuids, newEpisodesLabel, newestWithTranscript, readableTextId, rememberShow, transcribeAsk, transcriptsLabel, unfollowed, type RememberedShow } from '../../reader/podcasts';
import { loadShows, saveFollowsCopy, saveShows } from '../../reader/podcastStorage';
import { canPick as canSelect, itemState, MAX_BATCH, prepareLabel, skippedNote, toggled } from '../../reader/library';
import { prefs } from '../../reader/storage';
import { videoLength } from '../../reader/video';
import type { SharedItem } from '../../core/shareInbox';
import { failureText } from '../../core/failure';
import { haptic } from '../haptics';
import { Button, Card, CheckboxRow, ErrorNote, Field, Group, Help, Loading, Meter, NavRow, Screen, Select, SwipeAction, SwipeToReveal, Text, TextButton } from '../kit';
import { radius, readable, space, type, useTheme } from '../theme';
import { useKeyboardScroll } from '../useKeyboardScroll';
import { BatchProgress, BatchReview } from './LibraryBatch';
import { useFollowedShows } from './useFollowedShows';
import { usePrepareBatch } from './usePrepareBatch';
import { episodeItem, episodeKey } from '../../reader/audioQueue';
import { placeLabel, placeOf, type EpisodePlace } from '../../reader/episodePlaces';
import { useAudioQueue } from '../useAudioQueue';
import { useQueueMenu } from '../useQueueMenu';
import { finishEpisode, unfinishEpisode, useEpisodePlaces } from './useEpisodePlaces';
import { ShowAutoDownload } from './ShowAutoDownload';
import { AutoPrepareRow } from './AutoPrepareRow';
import { episodeDownloads, useEpisodeDownloads } from './episodeDownloadStore';
import { savedOf } from '../../reader/episodeDownloads';
import { emptyLine, FILTERS, SORTS, viewEpisodes, viewOf, type EpisodeView } from '../../reader/episodeView';
import { EpisodeViewBar } from './EpisodeViewBar';
import { setEpisodesArchived, setEpisodeView, useEpisodeListState } from './useEpisodeView';
import { useEpisodeDownloadActions } from './useEpisodeDownloadActions';
import { EpisodeDetail } from './EpisodeDetail';
import { useEpisodeKnown } from './useEpisodeKnown';

/** How often a transcription is asked about while Azure works. */
const TRANSCRIBE_POLL_MS = 4000;
/** How often the list asks which episodes are done while any is being prepared. */
const PREPARING_POLL_MS = 5000;

type Step =
  | { kind: 'find' }
  | { kind: 'episodes'; listed: PodcastEpisodes }
  | { kind: 'episode'; listed: PodcastEpisodes; guid: string }
  | { kind: 'preview'; listed: PodcastEpisodes; guid: string; found: PodcastPreview };

/**
 * A podcast episode to listen to with its transcript (docs/read-and-listen/architecture.md,
 * "Podcasts"; server/reader podcast.py). Find a show in Apple's directory or paste its feed or an
 * Apple Podcasts link (or share one to Franki: `shared`), pick an episode that has a transcript, and
 * see what adding it would give before Add to Listen puts it on Listen's Podcasts row, where it opens on
 * Watch. `feed` opens a followed show tapped on Listen. A show can be followed (kept on the server, so on every device): followed shows are listed
 * first with a count of the new episodes with a transcript since each was last opened, which opening
 * it clears. Shows used before that aren't followed are kept on the phone (the last few). Off until
 * Settings, Reading and listening, Podcasts turns it on. `toolbar` is the sheet's Cancel.
 *
 * A tap on an episode's row opens it (`EpisodeDetail`). Any episode plays at once from its Play button, in Up Next, whether or not it's prepared ("Playing an
 * episode"); a touch and hold offers Play Next and Play Later. `guid` (with `feed`) opens that episode
 * as Now Playing's Read along asks: on Watch from `at` seconds if it's on Listen, else its check.
 */
export function ReadPodcast({ api, language: readerLanguage, shared, feed, guid, at, toolbar, onDone }: { api: Api; language: GlossLanguage; shared?: SharedItem; feed?: string; guid?: string; at?: number; toolbar: React.ReactNode; onDone: () => void }) {
  const c = useTheme();
  // Leaves this screen, then opens the text: a double tap would leave twice, closing the screen under it too.
  const openText = useOpenOnce((id: number, from?: number) => { onDone(); router.push({ pathname: '/watch', params: { text: String(id), ...(from ? { at: String(Math.round(from)) } : {}) } }); });
  const queue = useAudioQueue();
  const queueMenu = useQueueMenu();
  const places = useEpisodePlaces();
  const downloadActions = useEpisodeDownloadActions();
  const downloads = useEpisodeDownloads();
  const listState = useEpisodeListState();
  const [language, setLanguage] = useState<GlossLanguage>(readerLanguage);
  const [query, setQuery] = useState(shared?.url ?? shared?.text ?? '');
  const [step, setStep] = useState<Step>({ kind: 'find' });
  const [results, setResults] = useState<PodcastShow[] | null>(null);
  const [remembered, setRemembered] = useState<RememberedShow[]>([]);
  // The open show's episodes that were new when it was opened: listed apart, since opening clears its count.
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const following = useRef(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [footerHeight, setFooterHeight] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<ReadonlySet<string> | null>(null);
  const batch = usePrepareBatch();
  const { scrollProps, bottomPadding } = useKeyboardScroll();
  const name = glossInfo(language).name;
  const on = prefs().podcasts;

  // Shows used before, and the followed ones with how many new episodes with a transcript each has (useFollowedShows).
  const { followed, setFollowed, counts, setCounts, loaded } = useFollowedShows(api, on);
  useEffect(() => {
    if (!on) return;
    let live = true;
    void loadShows().then((list) => { if (live) setRemembered(list); });
    return () => { live = false; };
  }, [on]);

  // An ApiError's message is written for a person (a failed connection is one); anything else is a bug, so its text goes last.
  const fail = (e: unknown, fallback: string) => setError(e instanceof ApiError ? e.message : failureText(e, { next: fallback }));

  // Opening a followed show lists its new episodes apart and clears its count: its new ones are counted
  // from the newest episode with a transcript it has now.
  const openedFollowed = (listed: PodcastEpisodes) => {
    const feed = listed.show.feed;
    const follow = followed.find((f) => f.feed === feed);
    setFresh(new Set(follow ? newEpisodeGuids(listed.episodes, follow.seen_guid) : []));
    const newest = newestWithTranscript(listed.episodes);
    if (!follow || newest === undefined || newest === follow.seen_guid) return;
    setCounts((c) => ({ ...c, [feed]: 0 }));
    const next = followed.map((f) => (f.feed === feed ? { ...f, seen_guid: newest } : f));
    setFollowed(next);
    saveFollowsCopy(next);
    // A count that isn't cleared on the server comes back next time, which says nothing is lost.
    api.podcastSeen(feed, newest).catch(() => undefined);
  };

  const toggleFollow = async (listed: PodcastEpisodes) => {
    if (following.current) return;
    following.current = true;
    setError(null);
    const feed = listed.show.feed;
    const was = followed.some((f) => f.feed === feed);
    try {
      let next: PodcastFollow[];
      if (was) {
        await api.unfollowPodcast(feed);
        next = followed.filter((f) => f.feed !== feed);
        // Only a followed show downloads its new episodes; what's downloaded stays.
        episodeDownloads.setAuto({ feed, title: listed.show.title, artwork: listed.show.artwork, language }, false);
      } else {
        const got = await api.followPodcast(feed, newestWithTranscript(listed.episodes) ?? '', language);
        next = [...followed, got];
      }
      setFollowed(next);
      saveFollowsCopy(next);
      haptic.tap();
    } catch (e) {
      fail(e, was ? "Couldn't unfollow the show. Try again." : "Couldn't follow the show. Try again.");
    } finally {
      following.current = false;
    }
  };

  const openedEpisode = useRef(false);
  const openShow = async (link: string) => {
    if (busy) return;
    Keyboard.dismiss();
    setBusy('show');
    setError(null);
    try {
      const listed = await api.podcastEpisodes(language, link);
      openedFollowed(listed);
      // An Apple Podcasts link to an episode goes straight to its check, and Read along from Now Playing to its episode.
      // Read along's episode is opened once: the same show opened again later lists it as usual.
      const asked = guid && link === feed && !openedEpisode.current ? guid : null;
      if (asked) openedEpisode.current = true;
      const target = listed.picked ?? asked;
      const episode = target ? listed.episodes.find((e) => e.guid === target) : undefined;
      const readable = readableTextId(episode);
      if (readable != null) openText(readable, at);
      else if (target && (!episode || episode.transcript)) await check(listed, target);
      else {
        setStep({ kind: 'episodes', listed });
        if (episode && episode.transcribe_usd != null) askTranscribe(listed, episode);
      }
    } catch (e) {
      fail(e, "Couldn't open the podcast. Try again.");
    } finally {
      setBusy(null);
    }
  };

  // A link pasted in the field (or shared) opens its show at once.
  useEffect(() => { if (on && shared && isLink(query)) void openShow(query.trim()); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // A followed show tapped on Listen opens once the follows are read, so opening it clears its count.
  const openedFeed = useRef(false);
  useEffect(() => {
    if (!on || !feed || !loaded || openedFeed.current) return;
    openedFeed.current = true;
    void openShow(feed);
  }, [on, feed, loaded]); // eslint-disable-line react-hooks/exhaustive-deps

  const search = async () => {
    const term = query.trim();
    if (!term || busy) return;
    if (isLink(term)) { await openShow(term); return; }
    Keyboard.dismiss();
    setBusy('search');
    setError(null);
    try {
      setResults((await api.podcastSearch(language, term)).shows);
    } catch (e) {
      fail(e, "Couldn't search for podcasts. Try again.");
    } finally {
      setBusy(null);
    }
  };

  const check = async (listed: PodcastEpisodes, guid: string) => {
    setBusy('check');
    setError(null);
    try {
      const found = await api.podcastPreview(language, listed.show.feed, guid);
      setStep({ kind: 'preview', listed, guid, found });
    } catch (e) {
      setStep({ kind: 'episodes', listed });
      fail(e, "Couldn't check the episode. Try again.");
    } finally {
      setBusy(null);
    }
  };

  // Azure transcribes the episode in the background; the screen asks until it's ready, then checks
  // it as any episode. A screen left meanwhile stops asking (the server carries on).
  const opening = useRef(0);
  useEffect(() => () => { opening.current++; }, []);
  const transcribe = async (listed: PodcastEpisodes, guid: string) => {
    const mine = ++opening.current;
    setBusy('transcribe');
    setError(null);
    try {
      let state = await api.transcribePodcast(language, listed.show.feed, guid);
      while (state.state === 'transcribing') {
        await new Promise((resolve) => setTimeout(resolve, TRANSCRIBE_POLL_MS));
        if (opening.current !== mine) return;
        state = await api.podcastTranscript(listed.show.feed, guid);
      }
      if (opening.current !== mine) return;
      if (state.state !== 'ready') {
        setBusy(null);
        // "none" means the server no longer knows this job, which happens when it restarted meanwhile.
        setError(state.error ?? "Couldn't transcribe the episode. The server lost track of it, probably because it restarted. Try again.");
        return;
      }
      await check(listed, guid);
    } catch (e) {
      if (opening.current !== mine) return;
      setBusy(null);
      fail(e, "Couldn't transcribe the episode. Try again.");
    }
  };
  const askTranscribe = (listed: PodcastEpisodes, e: PodcastEpisodes['episodes'][number]) => {
    if (busy || e.transcribe_usd == null) return;
    Alert.alert('Transcribe this episode?', transcribeAsk(e), [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Transcribe', onPress: () => void transcribe(listed, e.guid) },
    ]);
  };

  const add = async () => {
    if (step.kind !== 'preview' || busy) return;
    setBusy('add');
    setError(null);
    try {
      await api.addPodcast(language, step.listed.show.feed, step.guid);
      const { show } = step.listed;
      saveShows(rememberShow(remembered, { title: show.title, author: show.author, feed: show.feed, artwork: show.artwork, usedAt: Date.now() }));
      haptic.success();
      onDone();
    } catch (e) {
      fail(e, "Couldn't add the episode. Try again.");
      setBusy(null);
    }
  };

  // While an episode is being translated and glossed, its row asks again for whether it's ready.
  const listedShow = step.kind === 'episodes' ? step.listed : null;
  const anyPreparing = !!listedShow?.episodes.some((e) => e.preparing);
  useEffect(() => {
    if (!listedShow || !anyPreparing) return;
    const feed = listedShow.show.feed;
    const timer = setInterval(() => {
      api.podcastEpisodes(language, feed).then((got) => setStep((now) => (now.kind === 'episodes' && now.listed.show.feed === feed ? { kind: 'episodes', listed: got } : now)), () => undefined);
    }, PREPARING_POLL_MS);
    return () => clearInterval(timer);
  }, [api, language, listedShow?.show.feed, anyPreparing]); // eslint-disable-line react-hooks/exhaustive-deps

  // Archiving hides an episode from its show's list (on this phone only). A downloaded one asks whether its file goes too.
  const archive = (listed: PodcastEpisodes, e: PodcastEpisodes['episodes'][number], on: boolean) => {
    const feed = listed.show.feed;
    if (!on || !savedOf(downloads, feed, e.guid)) {
      setEpisodesArchived(feed, [e.guid], on);
      haptic.tap();
      return;
    }
    Alert.alert('Remove the download too?', `"${e.title}" is downloaded to this iPhone.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Keep Download', onPress: () => setEpisodesArchived(feed, [e.guid], true) },
      { text: 'Remove Download', style: 'destructive', onPress: () => { setEpisodesArchived(feed, [e.guid], true); episodeDownloads.remove([episodeKey(feed, e.guid)]); } },
    ]);
  };

  // Played is a mark on the phone (its place), from the row's menu or its swipe.
  const setPlayed = (e: PodcastEpisodes['episodes'][number], played: boolean) => {
    if (step.kind !== 'episodes') return;
    const item = episodeItem(step.listed.show, e, language);
    if (played) finishEpisode(item, null); else unfinishEpisode(item);
    haptic.tap();
  };

  const checkPicked = (listed: PodcastEpisodes) => {
    if (!picked?.size || batch.phase !== 'idle') return;
    setError(null);
    const feed = listed.show.feed;
    void batch.check(listed.episodes.filter((e) => picked.has(e.guid)).map((e) => ({
      key: e.guid,
      title: e.title,
      check: async () => {
        const found = await api.podcastPreview(language, feed, e.guid);
        return { seconds: found.seconds, cost_usd: found.cost_usd, coverage: found.coverage };
      },
      add: async () => { await api.addPodcast(language, feed, e.guid); },
    })));
  };

  const preparePicked = async (listed: PodcastEpisodes) => {
    const added = await batch.prepare();
    if (added) {
      const { show } = listed;
      saveShows(rememberShow(remembered, { title: show.title, author: show.author, feed: show.feed, artwork: show.artwork, usedAt: Date.now() }));
      haptic.success();
    }
    setPicked(null);
    try {
      setStep({ kind: 'episodes', listed: await api.podcastEpisodes(language, listed.show.feed) });
    } catch {
      // The rows keep their old state until the next poll or visit.
    }
  };

  if (!on) {
    return (
      <Screen title="A podcast" largeTitle={false} toolbar={toolbar}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingTop: space.m, gap: space.m }}>
          <Help>Listening to podcasts with their transcripts is off. Turn it on in Settings, Reading and listening, Podcasts. Your server then asks Apple's podcast directory and a show's feed when you look for an episode.</Help>
          <Button label="Open Reading and listening" variant="secondary" onPress={() => router.push('/read-listening')} />
        </ScrollView>
      </Screen>
    );
  }

  const detailOf = (s: Extract<Step, { kind: 'episode' }>) => s.listed.episodes.find((e) => e.guid === s.guid);
    // An episode on this iPhone: Remove Download is in the header's ⋯ menu, out of the way of Play and Read along.
  const opened = step.kind === 'episode' ? detailOf(step) : undefined;
  const removal = step.kind === 'episode' && opened?.audio ? downloadActions.extras(episodeItem(step.listed.show, { ...opened, audio: opened.audio }, language))[0] : undefined;
  const archivedSet = new Set(step.kind === 'episodes' ? listState.archived[step.listed.show.feed] ?? [] : []);

  const footer = step.kind === 'preview'
    ? <Button label="Add to Listen" onPress={add} busy={busy === 'add'} busyLabel="Adding" />
    : step.kind === 'episode'
      ? <Button label="Back to episodes" variant="secondary" onPress={() => { setError(null); setStep({ kind: 'episodes', listed: step.listed }); }} disabled={busy !== null} />
    : step.kind === 'episodes'
      ? picked
        ? batch.phase === 'review'
          ? <Button label={prepareLabel(batch.checked.length)} onPress={() => void preparePicked(step.listed)} />
          : <Button label={picked.size ? `Check ${picked.size}` : 'Pick episodes'} onPress={() => checkPicked(step.listed)} busy={batch.phase !== 'idle'} busyLabel={batch.phase === 'adding' ? 'Preparing' : 'Checking'} disabled={!picked.size || batch.phase !== 'idle'} />
        : <Button label="Back to search" variant="secondary" onPress={() => { setError(null); setFresh(new Set()); setStep({ kind: 'find' }); }} />
      : <Button label={isLink(query) ? 'Open' : 'Search'} onPress={search} busy={busy === 'search' || busy === 'show'} busyLabel={isLink(query) ? 'Opening' : 'Searching'} disabled={!query.trim() || busy !== null} />;

  return (
    <Screen title={step.kind === 'find' ? `A ${name} podcast` : step.listed.show.title} largeTitle={false} toolbar={step.kind === 'episodes' ? <>{toolbar}{followButton(followed.some((f) => f.feed === step.listed.show.feed), () => void toggleFollow(step.listed))}</> : removal?.destructive ? <>{toolbar}{episodeMenu(removal.label, removal.onPress)}</> : toolbar} footer={footer} onFooterLayout={setFooterHeight}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingTop: space.m, paddingBottom: space.l + footerHeight + bottomPadding, gap: space.m }}
        keyboardShouldPersistTaps="handled"
        {...scrollProps}
      >
        {error ? <ErrorNote message={error} /> : null}
        {step.kind === 'find' ? (
          <>
            <Select
              label="Language"
              options={TEXT_LANGUAGE_ORDER.map(flaggedName)}
              value={flaggedName(language)}
              onChange={(v) => { const picked = TEXT_LANGUAGE_ORDER.find((l) => flaggedName(l) === v); if (picked) setLanguage(picked); }}
            />
            <Field
              label="Find a show"
              placeholder="e.g. a show's name, or a link"
              value={query}
              onChangeText={setQuery}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              onSubmitEditing={search}
            />
            <Help>{`Search Apple's podcast directory, or paste a show's feed or an Apple Podcasts link. An episode with no transcript of its own can be transcribed by Azure, for its price.`}</Help>
            {results ? (
              results.length
                ? <ShowList title={`Results for "${query.trim()}"`} shows={results.map((s) => ({ ...s, detail: transcriptsLabel(s.transcripts) ?? s.author }))} onPick={(feed) => void openShow(feed)} />
                : <Help>No shows matched. Try another name, or paste the show's feed.</Help>
            ) : null}
            {followedIn(followed, language).length ? (
              <ShowList title="Following" shows={followedIn(followed, language).map((s) => ({ ...s, detail: newEpisodesLabel(counts[s.feed] ?? 0) ?? s.author }))} onPick={(feed) => void openShow(feed)} />
            ) : null}
            {unfollowed(remembered, followed).length ? (
              <ShowList title="Used before" shows={unfollowed(remembered, followed).map((s) => ({ ...s, detail: s.author }))} onPick={(feed) => void openShow(feed)} />
            ) : null}
          </>
        ) : step.kind === 'episode' ? (
          busy === 'check' ? <Loading /> : busy === 'transcribe' ? (
            <Card style={{ gap: space.s }}>
              <Text style={{ ...type.overline, color: c.textTertiary }}>Transcribing</Text>
              <Help>About a minute for a half-hour episode. You can leave this screen: it carries on, and the episode shows as transcribed next time.</Help>
              <Loading />
            </Card>
          ) : detailOf(step) ? (
            <EpisodeDetail
              listed={step.listed}
              episode={detailOf(step)!}
              language={language}
              onPlay={() => { queue.playNow(episodeItem(step.listed.show, detailOf(step)!, language)); router.push('/now-playing'); }}
              onTranscribe={() => askTranscribe(step.listed, detailOf(step)!)}
              onCheck={() => void check(step.listed, step.guid)}
              onOpenText={openText}
            />
          ) : <Help>This episode isn't in the show's list any more.</Help>
        ) : step.kind === 'episodes' ? (
          busy === 'check' ? <Loading /> : (
            busy === 'transcribe' ? (
              <Card style={{ gap: space.s }}>
                <Text style={{ ...type.overline, color: c.textTertiary }}>Transcribing</Text>
                <Help>About a minute for a half-hour episode. You can leave this screen: it carries on, and the episode shows as transcribed next time.</Help>
                <Loading />
              </Card>
            ) : (
              <>
              {!picked && followed.some((f) => f.feed === step.listed.show.feed) ? (
                <ShowAutoDownload show={{ feed: step.listed.show.feed, title: step.listed.show.title, artwork: step.listed.show.artwork, language }}>
                  <AutoPrepareRow kind="podcast" source={step.listed.show.feed} language={language} />
                </ShowAutoDownload>
              ) : null}
              <EpisodeList
                api={api}
                language={language}
                listed={step.listed}
                fresh={fresh}
                picked={picked}
                batch={batch}
                busy={busy !== null}
                onPick={(guid) => setPicked((p) => (p ? toggled(p, guid) : p))}
                onSelect={() => { setError(null); setPicked(new Set()); }}
                onStopSelecting={() => { batch.cancel(); setPicked(null); }}
                onOpen={(e) => setStep({ kind: 'episode', listed: step.listed, guid: e.guid })}
                onOpenText={(id) => { const e = step.listed.episodes.find((x) => x.text_id === id); if (e) setStep({ kind: 'episode', listed: step.listed, guid: e.guid }); }}
                places={places}
                onPlay={(e) => { queue.playNow(episodeItem(step.listed.show, e, language)); router.push('/now-playing'); }}
                onMenu={(e) => {
                  const item = episodeItem(step.listed.show, e, language);
                  const archived = archivedSet.has(e.guid);
                  const played = placeOf(places, item.feed, item.guid)?.finished;
                  queueMenu(item, [
                    ...downloadActions.extras(item),
                    { label: played ? 'Mark as Unplayed' : 'Mark as Played', onPress: () => setPlayed(e, !played) },
                    { label: archived ? 'Unarchive' : 'Archive', onPress: () => archive(step.listed, e, !archived) },
                  ]);
                }}
                view={viewOf(listState, step.listed.show.feed)}
                onView={(v) => setEpisodeView(step.listed.show.feed, v)}
                archived={archivedSet}
                isDownloaded={(guid) => !!savedOf(downloads, step.listed.show.feed, guid)}
                onArchive={(e, on) => archive(step.listed, e, on)}
                onSetPlayed={setPlayed}
                markOf={downloadActions.mark}
              />
              </>
            )
          )
        ) : (
          <PodcastPreviewCards preview={step.found} />
        )}
      </ScrollView>
    </Screen>
  );
}

type BatchState = ReturnType<typeof usePrepareBatch>;

/** The Follow button in the header of a show's episode list; it reads Following once the show is followed, and a tap undoes it. */
/** An opened episode's ⋯ menu, holding its Remove Download. */
function episodeMenu(label: string, onPress: () => void) {
  return (
    <Stack.Toolbar placement="right">
      <Stack.Toolbar.Menu icon="ellipsis" accessibilityLabel="Episode options">
        <Stack.Toolbar.MenuAction destructive icon="trash" onPress={onPress}>{label}</Stack.Toolbar.MenuAction>
      </Stack.Toolbar.Menu>
    </Stack.Toolbar>
  );
}

function followButton(isFollowed: boolean, onPress: () => void) {
  return (
    <Stack.Toolbar placement="right">
      <Stack.Toolbar.Button accessibilityLabel={isFollowed ? 'Stop following this show' : 'Follow this show'} onPress={onPress}>{isFollowed ? 'Following' : 'Follow'}</Stack.Toolbar.Button>
    </Stack.Toolbar>
  );
}

/**
 * A show's episodes (docs/read-and-listen/architecture.md, "Playlists"): each says whether it's on the
 * shelf, being prepared, or not asked for yet, and a tap on one that isn't opens its check as before.
 * Select several picks up to `MAX_BATCH` with a transcript, checks them all for a total price, then
 * prepares them one after another.
 */
/** A "% known" tag's colors: green at a level Read & Listen writes for you, amber under what it writes at all, plain between. */
function knownLook(tag: ReturnType<typeof knownTag>, c: ReturnType<typeof useTheme>) {
  const [color, fill] = tag.band === 'easy' ? [c.goodInk, c.goodFill] : tag.band === 'hard' ? [c.warningInk, c.warningFill] : [c.text, c.fill];
  return { text: tag.text, color, fill };
}

function EpisodeList({ api, language, listed, fresh, picked, batch, busy, onPick, onSelect, onStopSelecting, onOpen, onOpenText, places, onPlay, onMenu, markOf, view, onView, archived, isDownloaded, onArchive, onSetPlayed }: {
  api: Api;
  /** The language the show is read in, which its "% known" tags are scored against. */
  language: GlossLanguage;
  listed: PodcastEpisodes;
  /** The episodes that were new when the show was opened (a followed show), listed apart from the rest. */
  fresh: ReadonlySet<string>;
  picked: ReadonlySet<string> | null;
  batch: BatchState;
  busy: boolean;
  onPick: (guid: string) => void;
  onSelect: () => void;
  onStopSelecting: () => void;
  onOpen: (e: PodcastEpisodes['episodes'][number]) => void;
  onOpenText: (id: number) => void;
  /** Where each episode stopped, for its row's Played or time left. */
  places: readonly EpisodePlace[];
  /** Plays it now in Up Next, prepared or not; the menu offers Play Next and Play Later too. */
  onPlay: (e: PodcastEpisodes['episodes'][number]) => void;
  onMenu: (e: PodcastEpisodes['episodes'][number]) => void;
  /** Its row's tag: downloaded or downloading, and where it stopped (useEpisodeDownloadActions). */
  markOf: ReturnType<typeof useEpisodeDownloadActions>['mark'];
  /** The show's sort and filter, and what changes them (kept on the phone, per show). */
  view: EpisodeView;
  onView: (view: EpisodeView) => void;
  /** The episodes archived out of the list: shown only under the Archived filter. */
  archived: ReadonlySet<string>;
  /** Marks an episode played or not played, from its row's swipe. */
  onSetPlayed: (e: PodcastEpisodes['episodes'][number], played: boolean) => void;
  isDownloaded: (guid: string) => boolean;
  onArchive: (e: PodcastEpisodes['episodes'][number], on: boolean) => void;
}) {
  const c = useTheme();
  // The row slid open to Archive; only one at a time.
  const [openGuid, setOpenGuid] = useState<string | null>(null);
  const known = useEpisodeKnown(api, language, listed.show.feed, listed.episodes);
  if (batch.phase === 'checking' || batch.phase === 'adding') {
    return <BatchProgress label={batch.phase === 'checking' ? 'Checking episodes' : 'Preparing episodes'} done={batch.progress.done} total={batch.progress.total} />;
  }
  if (batch.phase === 'review') {
    return (
      <>
        <BatchReview checked={batch.checked} skipped={batch.skipped} />
        <TextButton label="Not now" onPress={batch.cancel} />
      </>
    );
  }
  const now = new Date();
  const left = skippedNote(batch.skipped);
  const rows = (items: PodcastEpisodes['episodes']) => (
    <Group>
      {items.map((e, i) => {
        const state = itemState({ textId: e.text_id, preparing: e.preparing });
        const detail = episodeRowDetail(e, now);
        if (picked) {
          const can = e.transcript && canSelect(state, picked, e.guid);
          const note = state === 'ready' ? 'On Listen' : state === 'preparing' ? 'Being prepared' : !e.transcript ? 'Transcribe it first' : null;
          // An episode with no transcript can't be checked in a batch, but it can be transcribed: tapping it opens its page, where Transcribe is, rather than doing nothing.
          const transcribable = state === 'idle' && !e.transcript && canPick(e);
          return <CheckboxRow key={e.guid} first={i === 0} label={e.title} detail={[note, detail].filter(Boolean).join('\n')} checked={picked.has(e.guid)} disabled={!can && !transcribable} onPress={() => (transcribable ? onOpen(e) : onPick(e.guid))} />;
        }
        // Downloaded, Played, or how much is left, as its own tag rather than one more part of the detail line.
        const mark = markOf(listed.show.feed, e.guid, e.marked ? 'Played' : placeLabel(placeOf(places, listed.show.feed, e.guid)));
        const markTag = mark ? [{ text: mark.text, accessibilityLabel: mark.spoken, icon: mark.icon, color: mark.quiet ? c.textSecondary : c.accentInk, fill: mark.quiet ? c.fill : c.accentFill }] : [];
        // How much of it the deck knows, first, once the server has scored it.
        const share = known.get(e.guid);
        const knownTags = share == null ? [] : [knownLook(knownTag(share), c)];
        const badge = [...knownTags, ...markTag];
        const play = e.audio ? { action: { icon: 'play.fill' as const, label: `Play ${e.title}`, onPress: () => onPlay(e) }, onLongPress: () => onMenu(e) } : {};
        const isArchived = archived.has(e.guid);
        const isPlayed = !!placeOf(places, listed.show.feed, e.guid)?.finished;
        // Tapping a row that's slid open closes it, rather than opening the episode.
        const tap = (go: () => void) => () => (openGuid === e.guid ? setOpenGuid(null) : go());
        const row = state === 'preparing'
          ? <NavRow first={i === 0} label={e.title} badge={badge} detail={`Being prepared\n${detail}`} working disabled onPress={() => undefined} {...play} />
          : state === 'ready' && e.text_id != null
            ? <NavRow first={i === 0} label={e.title} badge={badge} detail={`On Listen\n${detail}`} onPress={tap(() => onOpenText(e.text_id as number))} {...play} />
            : <NavRow first={i === 0} label={e.title} badge={badge} detail={detail} disabled={!canPick(e)} onPress={tap(() => onOpen(e))} {...play} />;
        return (
          <View key={e.guid}>
            <SwipeToReveal
              open={openGuid === e.guid}
              onOpenChange={(open) => setOpenGuid(open ? e.guid : null)}
              onFullSwipe={() => onArchive(e, !isArchived)}
              width={184}
              action={(
                <View style={{ flex: 1, flexDirection: 'row' }}>
                  <SwipeAction icon={isPlayed ? 'arrow.counterclockwise' : 'checkmark'} label={isPlayed ? 'Unplayed' : 'Played'} accessibilityLabel={`Mark ${e.title} as ${isPlayed ? 'unplayed' : 'played'}`} onPress={() => { setOpenGuid(null); onSetPlayed(e, !isPlayed); }} />
                  <SwipeAction icon={isArchived ? 'tray.and.arrow.up' : 'archivebox'} label={isArchived ? 'Unarchive' : 'Archive'} accessibilityLabel={`${isArchived ? 'Unarchive' : 'Archive'} ${e.title}`} onPress={() => { setOpenGuid(null); onArchive(e, !isArchived); }} />
                </View>
              )}
            >
              {row}
            </SwipeToReveal>
          </View>
        );
      })}
    </Group>
  );
  // The whole list, whatever the view leaves out: Played is a mark or a finished listen, as in `rows`.
  const playedCount = listed.episodes.filter((e) => e.marked || placeOf(places, listed.show.feed, e.guid)?.finished).length;
  const shown = viewEpisodes(listed.episodes, view, { place: (guid) => placeOf(places, listed.show.feed, guid), downloaded: isDownloaded, archived, marked: (guid) => listed.episodes.some((x) => x.guid === guid && x.marked), known: (guid) => known.get(guid) ?? undefined });
  const newOnes = shown.filter((e) => fresh.has(e.guid));
  const earlier = shown.filter((e) => !fresh.has(e.guid));
  return (
    <>
      {picked ? (
        <>
          <Help>{`Pick up to ${MAX_BATCH} episodes. Nothing is translated until you've seen the price.`}</Help>
          <TextButton label="Cancel" onPress={onStopSelecting} />
        </>
      ) : (
        <EpisodeViewBar sort={view.sort} filter={view.filter} sorts={SORTS} filters={FILTERS} defaultFilter="all" onSort={(sort) => onView({ ...view, sort })} onFilter={(filter) => onView({ ...view, filter })} progress={{ done: playedCount, total: listed.episodes.length, verb: 'played' }} shown={shown.length} total={listed.episodes.length} selectDisabled={busy} onSelect={onSelect} />
      )}
      {left ? <Help>{left}</Help> : null}
      {newOnes.length ? (
        <>
          <View style={{ gap: space.xs }}>
            <Text style={{ ...type.overline, color: c.textTertiary }}>New since you last looked</Text>
            {rows(newOnes)}
          </View>
          {earlier.length ? (
            <View style={{ gap: space.xs }}>
              <Text style={{ ...type.overline, color: c.textTertiary }}>Earlier</Text>
              {rows(earlier)}
            </View>
          ) : null}
        </>
      ) : shown.length ? rows(shown) : <Help>{emptyLine(view.filter)}</Help>}
    </>
  );
}

function ShowList({ title, shows, onPick }: { title: string; shows: { feed: string; title: string; detail: string; artwork: string }[]; onPick: (feed: string) => void }) {
  const c = useTheme();
  return (
    <View style={{ gap: space.xs }}>
      <Text style={{ ...type.overline, color: c.textTertiary }}>{title}</Text>
      <Group>
        {shows.map((s, i) => (
          <NavRow
            key={s.feed}
            first={i === 0}
            label={s.title}
            detail={s.detail}
            artwork={s.artwork}
            onPress={() => onPick(s.feed)}
          />
        ))}
      </Group>
    </View>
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
