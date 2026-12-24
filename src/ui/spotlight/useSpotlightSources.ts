import { useEffect, useMemo, useState } from 'react';
import { DAY_STARTS_AT_HOUR } from '../../core/config';
import { grammarPointsFor } from '../../core/grammar';
import { notesStillThere, searchNotes } from '../../core/noteEditing';
import { parseSpotQuery, type SpotItem } from '../../core/spotlight';
import * as items from '../../core/spotlightItems';
import type { Card } from '../../core/types';
import type { Api, AudioLesson, BookListItem, GlossLanguage, PastText, PodcastEpisodes, PodcastFollow, Shelf, StoryListItem, VideoFollow } from '../../reader/api';
import { continueListening } from '../../reader/episodePlaces';
import { shelfLanguagesToRead } from '../../reader/listenLanguages';
import { loadFollowsCopy, saveFollowsCopy } from '../../reader/podcastStorage';
import { ownByTab } from '../../reader/shelf';
import { prefs } from '../../reader/storage';
import { loadVideoFollowsCopy, saveVideoFollowsCopy } from '../../reader/videoFollowStorage';
import { fetchChannel } from '../../reader/youtubeChannel';
import { fetchPlaylist, type PlaylistVideo } from '../../reader/youtubePlaylist';
import { grammarBook } from '../../tools/grammarBook/book';
import { studiedLanguages } from '../../tools/tools';
import { useApp } from '../AppContext';
import { useEpisodePlaces } from '../reader/useEpisodePlaces';
import { useVideoPlaces } from '../reader/useVideoPlace';
import { youtubeFetch } from '../reader/youtubeFetch';
import { useCoursesIn } from '../useCourses';
import { useCollection, useCrams } from '../useCrams';

/** A followed show's feed or video list is read at most this often while searching. */
const FEED_FOR_MS = 30 * 60 * 1000;
const feeds = new Map<string, { at: number; got: Promise<PodcastEpisodes> }>();

export function showFeed(api: Api, language: GlossLanguage, feed: string): Promise<PodcastEpisodes> {
  const key = `${language} ${feed}`;
  const have = feeds.get(key);
  if (have && Date.now() - have.at < FEED_FOR_MS) return have.got;
  const got = api.podcastEpisodes(language, feed);
  feeds.set(key, { at: Date.now(), got });
  got.catch(() => { if (feeds.get(key)?.got === got) feeds.delete(key); });
  return got;
}

type Listed = { videos: PlaylistVideo[]; texts: Map<string, { textId: number | null; preparing: boolean }> };
const lists = new Map<string, { at: number; got: Promise<Listed> }>();

/** A followed playlist's videos, or a channel's newest, with which of them already have a text. */
function followedList(api: Api, follow: VideoFollow): Promise<Listed> {
  const key = `${follow.kind} ${follow.source} ${follow.language}`;
  const have = lists.get(key);
  if (have && Date.now() - have.at < FEED_FOR_MS) return have.got;
  const got = (follow.kind === 'playlist' ? fetchPlaylist(youtubeFetch(), follow.source) : fetchChannel(youtubeFetch(), follow.source)).then(async ({ videos }) => {
    // Unread, a video still opens and plays; only its lines are found on Watch.
    const shelf = await api.videoShelf(follow.language, videos.map((v) => v.id)).catch(() => null);
    return { videos, texts: new Map(shelf?.videos.map((v) => [v.video_id, { textId: v.text_id, preparing: v.preparing }])) };
  });
  lists.set(key, { at: Date.now(), got });
  got.catch(() => { if (lists.get(key)?.got === got) lists.delete(key); });
  return got;
}

/** The followed playlists' and channels' videos, read once something is being searched for. */
function useLists(api: Api | null, follows: VideoFollow[], wanted: boolean): Map<string, Listed> {
  const [read, setRead] = useState<Map<string, Listed>>(new Map());
  useEffect(() => {
    if (!api || !wanted) return;
    let live = true;
    for (const f of follows) {
      followedList(api, f).then((got) => { if (live) setRead((m) => new Map(m).set(f.source, got)); }, () => undefined);
    }
    return () => { live = false; };
  }, [api, follows, wanted]);
  return read;
}

type Served = {
  shows: PodcastFollow[];
  videos: VideoFollow[];
  shelves: { language: GlossLanguage; shelf: Shelf }[];
  lessons: AudioLesson[];
  stories: StoryListItem[];
  books: BookListItem[];
  past: PastText[];
};
const NOTHING: Served = { shows: [], videos: [], shelves: [], lessons: [], stories: [], books: [], past: [] };

/**
 * What Read & Listen's server has to find, each part added as it arrives. One that can't be read is
 * left out; the follows fall back to the phone's copy, as Listen's do. Videos and podcasts are
 * asked for only while their switches are on.
 */
function useServed(api: Api | null): Served {
  const [served, setServed] = useState(NOTHING);
  useEffect(() => {
    if (!api) return;
    let live = true;
    const add = (part: (now: Served) => Partial<Served>) => { if (live) setServed((now) => ({ ...now, ...part(now) })); };
    const on = prefs();
    if (on.podcasts) {
      api.podcastFollows().then(
        (r) => { saveFollowsCopy(r.shows); add(() => ({ shows: r.shows })); },
        () => loadFollowsCopy().then((shows) => add(() => ({ shows }))),
      );
    }
    if (on.videos) {
      api.videoFollows().then(
        (r) => { saveVideoFollowsCopy(r.follows); add(() => ({ videos: r.follows })); },
        () => loadVideoFollowsCopy().then((videos) => add(() => ({ videos }))),
      );
    }
    const books = (language: GlossLanguage) => {
      api.books(language).then((got) => add((now) => ({ books: [...now.books, ...got] })), () => undefined);
    };
    api.shelf().then((shelf) => {
      add((now) => ({ shelves: [...now.shelves, { language: shelf.language, shelf }] }));
      books(shelf.language);
      for (const l of shelfLanguagesToRead(shelf.language, [], shelf.languages)) {
        api.shelf(l).then((s) => add((now) => ({ shelves: [...now.shelves, { language: l, shelf: s }] })), () => undefined);
        books(l);
      }
    }, () => undefined);
    api.lessons().then((r) => add(() => ({ lessons: r.lessons })), () => undefined);
    api.stories().then((r) => add(() => ({ stories: r.stories })), () => undefined);
    api.pastTexts().then((past) => add(() => ({ past })), () => undefined);
    return () => { live = false; };
  }, [api]);
  return served;
}

/** The followed shows' episodes, read once something is being searched for. */
function useFeeds(api: Api | null, shows: PodcastFollow[], wanted: boolean): Map<string, PodcastEpisodes> {
  const [read, setRead] = useState<Map<string, PodcastEpisodes>>(new Map());
  useEffect(() => {
    if (!api || !wanted) return;
    let live = true;
    for (const s of shows) {
      showFeed(api, s.language, s.feed).then((got) => { if (live) setRead((m) => new Map(m).set(s.feed, got)); }, () => undefined);
    }
    return () => { live = false; };
  }, [api, shows, wanted]);
  return read;
}

/** The most notes a search lists before See all results, and in all. */
const NOTES_FOUND = 30;

/**
 * Everything the pull-down search can find. `items` is all of it but the notes and the settings,
 * which are matched by Browse's and Settings' own searches (`notes`, `settings`).
 */
export function useSpotlightSources(typed: string) {
  const { repo, decks, reader, wanikani, syncSettings } = useApp();
  const { text } = parseSpotQuery(typed);
  const served = useServed(reader.api);
  const fed = useFeeds(reader.api, served.shows, text.length > 1);
  const listed = useLists(reader.api, served.videos, text.length > 1);
  const places = useEpisodePlaces();
  const videoPlaces = useVideoPlaces();
  const collection = useCollection(repo);
  const courses = useCoursesIn(collection);
  const { crams } = useCrams(repo);
  const [dayStartsAtHour, setHour] = useState(DAY_STARTS_AT_HOUR);
  useEffect(() => { repo.collectionSettings().then((s) => setHour(s.dayStartsAtHour), () => undefined); }, [repo]);

  const studied = useMemo(() => studiedLanguages(decks), [decks]);
  const hasReader = !!reader.api;
  const hasWaniKani = !!wanikani.on;
  const hasSync = !!syncSettings?.enabled;

  const app = useMemo((): SpotItem[] => [
    ...items.deckItems(decks),
    ...items.courseItems(courses ?? []),
    ...items.cramItems(crams),
    ...items.toolItems(studied),
    ...items.screenItems({ reader: hasReader, wanikani: hasWaniKani, sync: hasSync }),
  ], [decks, courses, crams, studied, hasReader, hasWaniKani, hasSync]);

  const listening = useMemo((): SpotItem[] => {
    const on = prefs();
    return [
      // Ahead of the feeds, so an episode half played is listed with where it got to.
      ...(on.podcasts ? items.placeItems(places) : []),
      ...(on.videos ? items.videoPlaceItems(videoPlaces) : []),
      ...items.followItems(served.shows, served.videos),
      ...served.shows.flatMap((s) => (fed.has(s.feed) ? items.feedItems(s, fed.get(s.feed)!, places) : [])),
      ...served.shelves.flatMap(({ language, shelf }) => {
        const own = ownByTab(shelf);
        return items.shelfTextItems([...(shelf.story?.next ? [shelf.story.next] : []), ...shelf.texts, ...own.read, ...(on.videos ? own.videos : []), ...(on.podcasts ? own.episodes : [])], language);
      }),
      // After the shelf, whose row for an added video says more.
      ...served.videos.flatMap((f) => (listed.has(f.source) ? items.listVideoItems(f, listed.get(f.source)!.videos, listed.get(f.source)!.texts) : [])),
      ...items.lessonItems(served.lessons),
      ...items.storyItems(served.stories),
      ...items.bookItems(served.books),
      ...items.pastTextItems(served.past),
      // A grammar book is all in the app; the other languages' points need Read & Listen.
      ...studied.flatMap((l) => (grammarBook(l) ? items.grammarBookItems(l) : hasReader ? items.grammarItems(grammarPointsFor(l)) : [])),
    ];
  }, [places, videoPlaces, served, fed, listed, studied, hasReader]);

  const byNote = useMemo(() => {
    const map = new Map<string, Card[]>();
    for (const card of collection.cards) {
      const list = map.get(card.noteId);
      if (list) list.push(card);
      else map.set(card.noteId, [card]);
    }
    return map;
  }, [collection.cards]);
  const there = useMemo(() => notesStillThere(collection.notes, collection.cards), [collection.notes, collection.cards]);
  // Matching every note takes a moment on a big collection, so it waits for a pause in typing.
  const [noteQuery, setNoteQuery] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setNoteQuery(text), 180);
    return () => clearTimeout(id);
  }, [text]);
  const notes = useMemo(
    () => (noteQuery ? items.noteItems(searchNotes(there, noteQuery, null, { byNote, now: new Date(), dayStartsAtHour }).slice(0, NOTES_FOUND)) : []),
    [noteQuery, there, byNote, dayStartsAtHour],
  );
  const settings = useMemo(() => items.settingItems(text), [text]);
  const all = useMemo(() => [...app, ...listening, ...settings], [app, listening, settings]);
  const resume = useMemo((): SpotItem[] => {
    const on = prefs();
    return [
      ...(on.videos ? items.videoPlaceItems(videoPlaces.slice(0, 1)) : []),
      ...(on.podcasts ? items.placeItems(continueListening(places, 1)) : []),
    ];
  }, [places, videoPlaces]);
  return { items: all, notes, resume, hasReader, hasSync };
}
