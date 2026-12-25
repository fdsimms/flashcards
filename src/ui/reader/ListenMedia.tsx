import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { failureText } from '../../core/failure';
import { ghostWords, nothing } from '../../core/ghost';
import type { Api, GlossLanguage, PodcastFollow, Shelf, ShelfText, VideoFollow } from '../../reader/api';
import { glossInfo } from '../../reader/languages';
import { chipLanguages, chipWaits, inChip, shelfLanguagesToRead, shownChip, watchedLanguages, type ListenChip } from '../../reader/listenLanguages';
import { saveFollowsCopy } from '../../reader/podcastStorage';
import { makingByTab, ownByTab, readAlongKeys } from '../../reader/shelf';
import { prefs } from '../../reader/storage';
import { Ghost } from '../Ghost';
import { haptic } from '../haptics';
import { useConnectionProblem } from '../connection';
import { Group, Help, NavRow } from '../kit';
import { SheetBody, TableSheet } from '../TableSheet';
import { space } from '../theme';
import { ArtworkTile, EpisodeRow, FindField, MakingTile, SectionHeader, TileGrid, VideoTile, type LanguageMark } from './ArtworkGrid';
import { AddedEpisode, AddedVideo, FollowTile, ShowTile } from './ListenItems';
import { ListenLanguageChips } from './ListenLanguageChips';
import { useEpisodePlacesRead } from './useEpisodePlaces';
import { useFollowedShows } from './useFollowedShows';
import { useFollowedVideos } from './useFollowedVideos';
import { followKey } from '../../reader/videoFollows';
import { AlsoStarted, ContinueCard, ContinueCardShape, useStartedEpisodes } from './ContinueListening';
import { unfollowShow } from './unfollowShow';
import { toggleFollow } from './VideoList';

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
 *
 * Follows are kept in every language, and the language chips (`chip`, src/reader/listenLanguages.ts)
 * choose which are listed: the flag's language to begin with, again whenever the flag changes, or
 * every language on All. The videos and episodes added are each language's own shelf, so each is
 * asked for by language (`api.shelf(language)`, which writes nothing): the flag's, read again as soon
 * as the flag changes without waiting for the server's language to follow, and the others' beside it.
 */
export function useListenMedia(api: Api, language: GlossLanguage) {
  const problem = useConnectionProblem();
  const [shelf, setShelf] = useState<Shelf | null>(null);
  // The language whose shelf was asked for and answered last, or couldn't be read: an empty page before that means nothing.
  const [settled, setSettled] = useState<GlossLanguage | null>(null);
  const [visits, setVisits] = useState(0);
  // Read here, each time the tab shows, so turning one on in Settings takes effect on return.
  const [on, setOn] = useState({ videos: prefs().videos, podcasts: prefs().podcasts });
  useFocusEffect(useCallback(() => {
    let live = true;
    setOn({ videos: prefs().videos, podcasts: prefs().podcasts });
    setVisits((v) => v + 1);
    api.shelf(language).then((s) => { if (live) { setShelf(s); setSettled(language); } }, () => { if (live) { setShelf(null); setSettled(language); } });
    return () => { live = false; };
  }, [api, language]));
  // The last flag's shelf is still held until the new one is read, and none of it is listed.
  const own = shelf?.language === language ? shelf : null;
  const making = own ? makingByTab(own) : { videos: [], episodes: [] };
  const busy = making.videos.length + making.episodes.length > 0;
  // Asks again while something is being made. A failed read leaves the shelf as it was and tries again next time.
  useEffect(() => {
    if (!busy) return;
    let live = true;
    const id = setTimeout(() => { api.shelf(language).then((s) => { if (live) setShelf(s); }, () => undefined); }, MAKING_POLL_MS);
    return () => { live = false; clearTimeout(id); };
  }, [api, language, shelf, busy]);
  const { followed: allFollowed, setFollowed, counts, newest: newestEpisodes, loaded: showsLoaded } = useFollowedShows(api, on.podcasts, visits);
  const videoFollowing = useFollowedVideos(api, on.videos, visits);
  const { follows: allVideoFollows, counts: videoCounts, newest: newestVideos } = videoFollowing;
  const followedLanguages = [...(on.podcasts ? allFollowed : []), ...(on.videos ? allVideoFollows : [])].map((f) => f.language);
  // The other languages' shelves, read each time the tab shows, for what was added in a language nothing is followed in. One that can't be read (null) leaves its rows out.
  const [others, setOthers] = useState<Partial<Record<GlossLanguage, Shelf | null>>>({});
  const otherLanguages = shelfLanguagesToRead(language, followedLanguages, shelf?.languages ?? []);
  const toRead = otherLanguages.join(',');
  useEffect(() => {
    if (!toRead) return;
    let live = true;
    for (const l of toRead.split(',') as GlossLanguage[]) {
      api.shelf(l).then((s) => { if (live) setOthers((o) => ({ ...o, [l]: s })); }, () => { if (live) setOthers((o) => ({ ...o, [l]: null })); });
    }
    return () => { live = false; };
  }, [api, toRead, visits]);
  const shelves = [...(own ? [{ language, shelf: own }] : []), ...otherLanguages.flatMap((l) => (others[l] ? [{ language: l, shelf: others[l]! }] : []))];
  const languages = chipLanguages(language, [...followedLanguages, ...watchedLanguages(shelves, on)]);
  // The chip picked, for the flag it was picked under: a new flag starts on its own language, and so
  // does going back to an earlier one.
  const [picked, setPicked] = useState<{ flag: GlossLanguage; chip: ListenChip } | null>(null);
  if (picked && picked.flag !== language) setPicked(null);
  const chip = shownChip(picked?.flag === language ? picked.chip : null, languages, language);
  const pickChip = (next: ListenChip) => setPicked({ flag: language, chip: next });
  // Listen lists the shows of the chip's languages; moving one (`moveShow`) sends it to another language.
  const followed = inChip(allFollowed, chip);
  const moveShow = (moved: PodcastFollow) => {
    const next = allFollowed.map((f) => (f.feed === moved.feed ? moved : f));
    setFollowed(next);
    saveFollowsCopy(next);
  };
  const unfollow = (show: PodcastFollow) => {
    unfollowShow(api, allFollowed, show).then((next) => { setFollowed(next); haptic.tap(); }, (e) => {
      Alert.alert("Couldn't unfollow the show", failureText(e, { next: 'Try again.' }));
    });
  };
  const unfollowVideos = (f: VideoFollow) => {
    toggleFollow(videoFollowing, { kind: f.kind, source: f.source, language: f.language, title: f.title, author: f.author, thumbnail: f.thumbnail }, []);
  };
  // Videos and episodes removed here, gone from the page before the shelves are read again.
  const [removed, setRemoved] = useState<ReadonlySet<number>>(new Set());
  const removeText = (text: ShelfText) => {
    api.skip(text.id).then(() => { haptic.tap(); setRemoved((r) => new Set([...r, text.id])); }, (e) => {
      Alert.alert(`Couldn't remove "${text.title}"`, failureText(e, { next: 'Check your connection, then try again.' }));
    });
  };
  const videoFollows = inChip(allVideoFollows, chip);
  // The videos and episodes added and still being made in the chip's languages, each with its language.
  const shown = shelves.filter((x) => chip === 'all' || x.language === chip);
  const videos = shown.flatMap(({ language: l, shelf: s }) => ownByTab(s).videos.map((t) => ({ ...t, language: l }))).filter((t) => !removed.has(t.id));
  const episodes = shown.flatMap(({ language: l, shelf: s }) => ownByTab(s).episodes.map((t) => ({ ...t, language: l }))).filter((t) => !removed.has(t.id));
  // Adding needs the server, so offline there's no Add and no empty row offering one.
  const canAdd = !problem && shelf !== null;
  // What is being made is the flag's own shelf's, and shows only where that language is listed.
  const makingShown = shown.some((x) => x.language === language);
  const makingVideos = makingShown ? making.videos : [];
  const makingEpisodes = makingShown ? making.episodes : [];
  // A page with nothing on it yet, while what would be on it is still being read.
  const read = new Set([...(settled === language ? [language] : []), ...otherLanguages.filter((l) => others[l] !== undefined)]);
  const waits = {
    videos: chipWaits(chip, language, { follows: !on.videos || videoFollowing.loaded, toRead: otherLanguages, read }),
    podcasts: chipWaits(chip, language, { follows: !on.podcasts || showsLoaded, toRead: otherLanguages, read }),
  };
  // What is followed is known before any shelf is read.
  const followsRead = { videos: videoFollowing.loaded, podcasts: showsLoaded };
  return { api, on, waits, followsRead, followed, moveShow, unfollow, counts, newestEpisodes, videoFollows, unfollowVideos, videoCounts, newestVideos, removeText, videos, episodes, makingVideos, makingEpisodes, canAdd, problem, languages, chip, pickChip };
}
export type ListenMediaState = ReturnType<typeof useListenMedia>;

/**
 * The Videos page (a search field, the channels and playlists followed as a grid of their pictures, then
 * the videos added) or the Podcasts page (a search field, the episode to continue on a card, the others started,
 * the shows followed as a grid of artwork, then the episodes added as rows). What finds more and what to continue
 * lie on the table, and the rest on the sheet. Downloads isn't here: it is in Settings, Reading and listening, Texts, videos and podcasts.
 */
export function ListenWatch({ media, only, note }: { media: ListenMediaState; only: 'videos' | 'podcasts'; /** A line at the end of the sheet. */ note?: React.ReactNode }) {
  const router = useRouter();
  const { api, followed, moveShow, counts, canAdd, problem, chip } = media;
  const videos = only === 'videos';
  const started = useStartedEpisodes(chip, readAlongKeys(media.episodes));
  const [next, ...others] = videos ? [] : started;
  // The flags show when the page lists every language together.
  const markOf = (language: GlossLanguage): LanguageMark | undefined => (chip === 'all' ? { language, name: glossInfo(language).name } : undefined);
  // Removing needs the server, so offline the menus leave it out.
  const remover = (t: ShelfText) => (problem ? undefined : () => media.removeText(t));
  // Adding starts in the chip's language, or the flag's on All.
  const kind = videos ? 'video' : 'podcast';
  const add = () => router.push({ pathname: '/read-write', params: { kind, ...(chip === 'all' ? {} : { language: chip }) } });
  const added = videos ? media.videos : media.episodes;
  const making = videos ? media.makingVideos : media.makingEpisodes;
  const shows = videos ? media.videoFollows.length > 0 : followed.length > 0;
  // Until everything it lists has been read, a page with nothing on it isn't one to offer the first video on.
  const waiting = media.waits[only] && !added.length && !making.length;
  const row = !waiting && (added.length > 0 || making.length > 0 || canAdd);
  const chips = media.languages.length > 1;
  // What this phone keeps itself shows at once, and a gray one stands in for the rest until it's read.
  const placesRead = useEpisodePlacesRead();
  const nextShape = waiting && !videos && !placesRead;
  const showsShape = waiting && !media.followsRead[only];
  const canFind = canAdd || (waiting && !problem);
  const what = videos ? 'videos' : 'podcasts';
  return (
    <>
      {chips || canFind || next || nextShape ? (
        <View style={{ gap: space.m, paddingBottom: space.l }}>
          {chips ? <ListenLanguageChips languages={media.languages} chip={chip} onPick={media.pickChip} /> : null}
          {canFind || next || nextShape ? (
            <View style={{ paddingHorizontal: space.l, gap: space.m }}>
              {canFind ? <FindField label={`${videos ? 'Find a channel or playlist' : 'Find a podcast'}${chip === 'all' ? '' : ` in ${glossInfo(chip).name}`}`} onPress={add} /> : null}
              {next ? <ContinueCard episode={next} /> : nextShape ? <Ghost quiet><ContinueCardShape /></Ghost> : null}
            </View>
          ) : null}
        </View>
      ) : null}
      <TableSheet>
        <View style={{ gap: space.xl }}>
          <AlsoStarted episodes={others} />
          {shows ? (
            <View style={{ gap: space.m }}>
              <SectionHeader title={videos ? 'Following' : 'Shows you follow'} />
              <TileGrid>
                {videos ? media.videoFollows.map((f) => {
                  const key = followKey(f.kind, f.source);
                  return <FollowTile key={key} api={api} follow={f} count={media.videoCounts[key] ?? 0} newest={media.newestVideos[key] ?? []} flag={markOf(f.language)} onUnfollow={() => media.unfollowVideos(f)} />;
                }) : followed.map((s) => <ShowTile key={s.feed} api={api} show={s} count={counts[s.feed] ?? 0} newest={media.newestEpisodes[s.feed] ?? []} flag={markOf(s.language)} onMoved={moveShow} onUnfollow={() => media.unfollow(s)} />)}
              </TileGrid>
            </View>
          ) : null}

          {row ? (
            // On the Podcasts page under Shows you follow, the episodes' row is Episodes rather than a second "Podcasts".
            <View style={{ gap: videos ? space.m : space.xs }}>
              <SectionHeader
                title={videos ? 'Videos' : shows ? 'Episodes' : 'Podcasts'}
                action={canAdd && added.length + making.length > 0 ? { label: 'Add', accessibilityLabel: videos ? 'Add a video' : 'Add a podcast episode', onPress: add } : null}
              />
              {videos ? (
                <TileGrid>
                  {added.map((t) => <AddedVideo key={t.id} text={t} flag={markOf(t.language)} onRemove={remover(t)} />)}
                </TileGrid>
              ) : (
                <View>
                  {added.map((t, i) => <AddedEpisode key={t.id} first={i === 0} text={t} language={t.language} flag={markOf(t.language)} onRemove={remover(t)} />)}
                </View>
              )}
              {making.map((w, i) => <MakingTile key={`${w.topic}:${i}`} title={w.topic} stage={w.stage ?? 'translating'} />)}
              {added.length + making.length === 0 ? (
                <SheetBody>
                  <Group>
                    <NavRow
                      first
                      icon={{ name: 'plus' }}
                      label={videos ? 'Add a video' : 'Add a podcast episode'}
                      detail={videos ? 'Watch a YouTube video with its subtitles.' : 'Listen to an episode with its transcript.'}
                      onPress={add}
                    />
                  </Group>
                </SheetBody>
              ) : null}
            </View>
          ) : null}
          {waiting ? <ListenShape videos={videos} follows={showsShape} title={videos ? 'Videos' : shows || showsShape ? 'Episodes' : 'Podcasts'} /> : null}
          {/* Nothing to show and no way to add (offline, or the server out of reach): say why, rather than an empty page. */}
          {!shows && !row && !waiting ? (
            <SheetBody>
              <Help>{problem === 'offline' ? `You're offline, so ${what} can't be added right now.` : `Couldn't reach your server, so ${what} can't be added right now.`}</Help>
            </SheetBody>
          ) : null}
          {note ? <SheetBody>{note}</SheetBody> : null}
        </View>
      </TableSheet>
    </>
  );
}

/** What the page lists while it's being read: the shows or channels followed, unless those are known, and what was added under them. */
function ListenShape({ videos, follows, title }: { videos: boolean; follows: boolean; title: string }) {
  return (
    <Ghost style={{ gap: space.xl }}>
      {follows ? (
        <View style={{ gap: space.m }}>
          <SectionHeader title={videos ? 'Following' : 'Shows you follow'} />
          <TileGrid>
            {[18, 13, 20, 12, 19, 14].map((n, i) => <ArtworkTile key={i} uri="" icon="mic.fill" title={ghostWords(n)} of="" fresh={false} accessibilityLabel="" onPress={nothing} />)}
          </TileGrid>
        </View>
      ) : null}
      <View style={{ gap: videos ? space.m : space.xs }}>
        <SectionHeader title={title} action={{ label: 'Add', onPress: nothing }} />
        {videos ? (
          <TileGrid>{[34, 18, 30, 22].map((n, i) => <VideoTile key={i} uri="" title={ghostWords(n)} subtitle={ghostWords(14)} of={i} onPress={nothing} />)}</TileGrid>
        ) : (
          <View>{[44, 22, 38, 26].map((n, i) => <EpisodeRow key={i} first={i === 0} uri="" title={ghostWords(n)} show={ghostWords(18)} length="24 min" of={i} onPress={nothing} />)}</View>
        )}
      </View>
    </Ghost>
  );
}
