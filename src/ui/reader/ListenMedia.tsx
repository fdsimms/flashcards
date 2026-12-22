import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import type { Api, GlossLanguage, PodcastFollow, Shelf, ShelfText, VideoFollow } from '../../reader/api';
import { glossInfo, TEXT_LANGUAGE_ORDER } from '../../reader/languages';
import { chipLanguages, inChip, shelfLanguagesToRead, shownChip, watchedLanguages, type ListenChip } from '../../reader/listenLanguages';
import { newEpisodesLabel } from '../../reader/podcasts';
import { videoThumbnailUrl } from '../../reader/video';
import { saveFollowsCopy } from '../../reader/podcastStorage';
import { makingByTab, minutesFor, ownByTab, readAlongKeys } from '../../reader/shelf';
import { prefs } from '../../reader/storage';
import { useConnectionProblem } from '../connection';
import { Group, Help, NavRow } from '../kit';
import { space, useTheme } from '../theme';
import { useCoverTint } from './Cover';
import { ArtworkTile, EpisodeRow, FindField, MakingTile, SectionHeader, TileGrid, VideoTile, type LanguageMark } from './ArtworkGrid';
import { ListenLanguageChips } from './ListenLanguageChips';
import { useShowEpisodesMenu } from './useShowEpisodesMenu';
import { useFollowedShows } from './useFollowedShows';
import { useFollowedVideos } from './useFollowedVideos';
import { followKey, followKindLabel } from '../../reader/videoFollows';
import { newVideosLabel } from '../../reader/youtubeChannel';
import { ContinueListening } from './ContinueListening';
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
  const [visits, setVisits] = useState(0);
  // Read here, each time the tab shows, so turning one on in Settings takes effect on return.
  const [on, setOn] = useState({ videos: prefs().videos, podcasts: prefs().podcasts });
  useFocusEffect(useCallback(() => {
    let live = true;
    setOn({ videos: prefs().videos, podcasts: prefs().podcasts });
    setVisits((v) => v + 1);
    api.shelf(language).then((s) => { if (live) setShelf(s); }, () => { if (live) setShelf(null); });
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
  const { followed: allFollowed, setFollowed, counts } = useFollowedShows(api, on.podcasts, visits);
  const { follows: allVideoFollows, counts: videoCounts } = useFollowedVideos(api, on.videos, visits);
  const followedLanguages = [...(on.podcasts ? allFollowed : []), ...(on.videos ? allVideoFollows : [])].map((f) => f.language);
  // The other languages' shelves, read each time the tab shows, for what was added in a language nothing is followed in. One that can't be read leaves its rows out.
  const [others, setOthers] = useState<Partial<Record<GlossLanguage, Shelf>>>({});
  const toRead = shelfLanguagesToRead(language, followedLanguages, shelf?.languages ?? []).join(',');
  useEffect(() => {
    setOthers({});
    if (!toRead) return;
    let live = true;
    for (const l of toRead.split(',') as GlossLanguage[]) {
      api.shelf(l).then((s) => { if (live) setOthers((o) => ({ ...o, [l]: s })); }, () => undefined);
    }
    return () => { live = false; };
  }, [api, toRead, visits]);
  const shelves = [...(own ? [{ language, shelf: own }] : []), ...TEXT_LANGUAGE_ORDER.flatMap((l) => (others[l] && l !== language ? [{ language: l, shelf: others[l]! }] : []))];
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
  const videoFollows = inChip(allVideoFollows, chip);
  // The videos and episodes added and still being made in the chip's languages, each with its language.
  const shown = shelves.filter((x) => chip === 'all' || x.language === chip);
  const videos = shown.flatMap(({ language: l, shelf: s }) => ownByTab(s).videos.map((t) => ({ ...t, language: l })));
  const episodes = shown.flatMap(({ language: l, shelf: s }) => ownByTab(s).episodes.map((t) => ({ ...t, language: l })));
  // Adding needs the server, so offline there's no Add and no empty row offering one.
  const canAdd = !problem && shelf !== null;
  // What is being made is the flag's own shelf's, and shows only where that language is listed.
  const makingShown = shown.some((x) => x.language === language);
  const makingVideos = makingShown ? making.videos : [];
  const makingEpisodes = makingShown ? making.episodes : [];
  return { on, followed, moveShow, counts, videoFollows, videoCounts, videos, episodes, makingVideos, makingEpisodes, canAdd, problem, languages, chip, pickChip };
}
export type ListenMediaState = ReturnType<typeof useListenMedia>;

/**
 * The Videos page (a search field, the channels and playlists followed as a grid of thumbnails, then
 * the videos added) or the Podcasts page (a search field, Continue listening, the shows followed as a
 * grid of artwork, then the episodes added as rows). Downloads isn't here: it is in Settings, Reading
 * and listening.
 */
export function ListenWatch({ api, media, only }: { api: Api; media: ListenMediaState; only: 'videos' | 'podcasts' }) {
  const c = useTheme();
  const router = useRouter();
  const { followed, moveShow, counts, canAdd, problem, chip } = media;
  // The flags show when the page lists every language together.
  const markOf = (language: GlossLanguage): LanguageMark | undefined => (chip === 'all' ? { language, name: glossInfo(language).name } : undefined);
  const queueMenu = useQueueMenu();
  const downloadActions = useEpisodeDownloadActions();
  const showMenu = useShowEpisodesMenu(api, moveShow);
  // A prepared episode can be queued as any episode is: Play Now, Play Next or Play Later ("Playing an episode").
  const episodeMenu = (t: ShelfText & { language: GlossLanguage }) => {
    const item = watchedEpisode({ title: t.title, language: t.language, podcast: t.podcast ? { ...t.podcast, audio: t.podcast.audio ?? '' } : undefined });
    return item ? () => queueMenu(item, downloadActions.extras(item)) : undefined;
  };
  // Adding starts in the chip's language, or the flag's on All.
  const add = (kind: 'video' | 'podcast') => router.push({ pathname: '/read-write', params: { kind, ...(chip === 'all' ? {} : { language: chip }) } });
  // A followed show, channel or playlist opens as a page of its own, in the language it was followed in.
  const openShow = (s: PodcastFollow) => router.push({ pathname: '/show', params: { feed: s.feed, language: s.language } });
  const openFollow = (f: VideoFollow) => router.push({ pathname: f.kind === 'channel' ? '/channel' : '/playlist', params: { id: f.source, language: f.language } });
  const watch = (id: number) => router.push({ pathname: '/watch', params: { text: String(id) } });

  const videos = only === 'videos';
  const added = videos ? media.videos : media.episodes;
  const making = videos ? media.makingVideos : media.makingEpisodes;
  const shows = videos ? media.videoFollows.length > 0 : followed.length > 0;
  const row = added.length > 0 || making.length > 0 || canAdd;
  const readAlong = readAlongKeys(media.episodes);
  // Nothing to show and no way to add (offline, or the server out of reach): say why, rather than an empty page.
  if (!shows && !row) {
    const what = videos ? 'videos' : 'podcasts';
    return (
      <View style={{ gap: space.l }}>
        {videos ? null : <ContinueListening chip={chip} readAlong={readAlong} />}
        {problem ? (
          <View style={{ paddingHorizontal: space.l }}>
            <Help>{problem === 'offline' ? `You're offline, so ${what} can't be added right now.` : `Couldn't reach your server, so ${what} can't be added right now.`}</Help>
          </View>
        ) : null}
      </View>
    );
  }
  const kind = videos ? 'video' : 'podcast';
  const findLabel = `${videos ? 'Find a channel or playlist' : 'Find a podcast'}${chip === 'all' ? '' : ` in ${glossInfo(chip).name}`}`;
  return (
    <View style={{ gap: space.l }}>
      <ListenLanguageChips languages={media.languages} chip={chip} onPick={media.pickChip} />
      {canAdd ? (
        <FindField
          label={findLabel}
          accessibilityLabel={findLabel}
          onPress={() => add(kind)}
        />
      ) : null}
      {videos ? null : <ContinueListening chip={chip} readAlong={readAlong} />}
      {shows && videos ? (
        <View style={{ gap: space.s }}>
          <SectionHeader title="Following" />
          <TileGrid>
            {media.videoFollows.map((f) => <FollowTile key={followKey(f.kind, f.source)} follow={f} count={media.videoCounts[followKey(f.kind, f.source)] ?? 0} flag={markOf(f.language)} onPress={() => openFollow(f)} />)}
          </TileGrid>
        </View>
      ) : null}
      {shows && !videos ? (
        <View style={{ gap: space.s }}>
          <SectionHeader title="Shows you follow" />
          <TileGrid>
            {followed.map((s) => <ShowTile key={s.feed} show={s} count={counts[s.feed] ?? 0} flag={markOf(s.language)} onPress={() => openShow(s)} onLongPress={() => { void showMenu(s); }} />)}
          </TileGrid>
        </View>
      ) : null}

      {row ? (
        // On the Podcasts page under Shows you follow, the episodes' row is Episodes rather than a second "Podcasts".
        <View style={{ gap: space.s }}>
          <SectionHeader
            title={videos ? 'Videos' : shows ? 'Episodes' : 'Podcasts'}
            action={canAdd && added.length + making.length > 0 ? { label: 'Add', accessibilityLabel: videos ? 'Add a video' : 'Add a podcast episode', onPress: () => add(kind) } : null}
          />
          {videos ? (
            <TileGrid>
              {added.map((t) => <WatchedVideo key={t.id} text={t} flag={markOf(t.language)} onPress={() => watch(t.id)} />)}
            </TileGrid>
          ) : (
            <View>
              {added.map((t) => <WatchedEpisode key={t.id} text={t} flag={markOf(t.language)} onPress={() => watch(t.id)} onLongPress={episodeMenu(t)} />)}
            </View>
          )}
          {making.map((w, i) => <MakingTile key={`${w.topic}:${i}`} title={w.topic} stage={w.stage ?? 'translating'} />)}
          {added.length + making.length === 0 ? (
            <View style={{ paddingHorizontal: space.l }}>
              <Group>
                <NavRow
                  first
                  icon={{ name: 'plus.circle.fill', color: c.accent }}
                  label={videos ? 'Add a video' : 'Add a podcast episode'}
                  detail={videos ? 'Watch a YouTube video with its subtitles.' : 'Listen to an episode with its transcript.'}
                  onPress={() => add(kind)}
                />
              </Group>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** A video added: its YouTube thumbnail and title, with its channel under it. */
function WatchedVideo({ text, flag, onPress }: { text: ShelfText; flag?: LanguageMark; onPress: () => void }) {
  return <VideoTile flag={flag} tint={useCoverTint(text.id)} uri={text.video ? videoThumbnailUrl(text.video.id) : ''} title={text.title} subtitle={text.video?.channel ?? ''} onPress={onPress} />;
}

/** An episode added, which opens on Watch; a touch and hold queues the episode itself in Up Next (`onLongPress`). */
function WatchedEpisode({ text, flag, onPress, onLongPress }: { text: ShelfText; flag?: LanguageMark; onPress: () => void; onLongPress?: () => void }) {
  return <EpisodeRow flag={flag} tint={useCoverTint(text.id)} uri={text.podcast?.artwork ?? ''} title={text.title} show={text.podcast?.show ?? ''} length={`${minutesFor(text.lines)} min`} onPress={onPress} onLongPress={onLongPress} />;
}

/** A followed show's artwork, with a dot when it has new episodes with a transcript since it was last opened. */
function ShowTile({ show, count, flag, onPress, onLongPress }: { show: PodcastFollow; count: number; flag?: LanguageMark; onPress: () => void; onLongPress: () => void }) {
  const fresh = newEpisodesLabel(count);
  return (
    <ArtworkTile
      tint={useCoverTint(`show:${show.feed}`)}
      uri={show.artwork}
      title={show.title}
      fresh={!!fresh}
      flag={flag}
      accessibilityLabel={[show.title, fresh ?? show.author, flag?.name].filter(Boolean).join('. ')}
      onPress={onPress}
      onLongPress={onLongPress}
    />
  );
}

/** A followed channel or playlist's picture, with a dot when it has new videos since it was last opened. */
function FollowTile({ follow, count, flag, onPress }: { follow: VideoFollow; count: number; flag?: LanguageMark; onPress: () => void }) {
  const fresh = newVideosLabel(count);
  return (
    <ArtworkTile
      tint={useCoverTint(`follow:${followKey(follow.kind, follow.source)}`)}
      uri={follow.thumbnail}
      title={follow.title}
      fresh={!!fresh}
      flag={flag}
      accessibilityLabel={[follow.title, followKindLabel(follow.kind), fresh ?? follow.author, flag?.name].filter(Boolean).join('. ')}
      onPress={onPress}
    />
  );
}
