// The app's own data as things the pull-down search can find (spotlight.ts). Pure, so it's tested;
// useSpotlightSources.ts reads the data.

import type { AudioLesson, BookListItem, GlossLanguage, Language, PastText, PodcastEpisodes, PodcastFollow, ShelfText, StoryListItem, VideoFollow } from '../reader/api';
import { episodeItem, lessonItem, type QueuedEpisode } from '../reader/audioQueue';
import { placeItem, placeLabel, type EpisodePlace } from '../reader/episodePlaces';
import { glossInfo, LANGUAGES } from '../reader/languages';
import { videoThumbnailUrl } from '../reader/video';
import { watchParams, type VideoPlace } from '../reader/videoPlace';
import { watchTarget } from '../reader/watchPlaylist';
import type { PlaylistVideo } from '../reader/youtubePlaylist';
import { courseTitle } from '../tools/courseCard';
import type { CourseProgress } from '../tools/courses';
import { bookPages, grammarBook, pageRoute } from '../tools/grammarBook/book';
import { TOOLS } from '../tools/tools';
import type { Cram } from './cram';
import type { DeckRow } from './deckTree';
import type { GrammarPointInfo } from './grammar';
import { notePreview } from './noteEditing';
import { SETTINGS_ENTRIES, searchSettings, settingPageTitle, settingTarget } from './settingsPages';
import type { SpotItem } from './spotlight';
import type { Note } from './types';

export function deckItems(decks: readonly DeckRow[]): SpotItem[] {
  return decks.map((d) => {
    const waiting = d.due + d.fresh;
    const parts = d.deck.split('::');
    const name = parts[parts.length - 1];
    const counts = waiting > 0 ? [d.due ? `${d.due} due` : '', d.fresh ? `${d.fresh} new` : ''].filter(Boolean).join(', ') : 'Nothing due';
    return {
      id: `deck:${d.deck}`, group: 'deck', title: name, detail: counts, keywords: parts.length > 1 ? [d.deck.replace(/::/g, ' ')] : undefined,
      icon: 'rectangle.stack', tint: 'deck', go: { type: 'push', path: '/deck-overview', params: { deck: d.deck } },
      quick: waiting > 0 ? { kind: 'study', label: `Study ${name}`, go: { type: 'push', path: '/review', params: { deck: d.deck } } } : undefined,
    };
  });
}

export function followItems(shows: readonly PodcastFollow[], videos: readonly VideoFollow[]): SpotItem[] {
  return [
    ...shows.map((s): SpotItem => ({
      id: `show:${s.feed}`, group: 'listen', title: s.title, detail: s.author || 'Podcast', keywords: ['podcast', LANGUAGES[s.language as Language]?.name ?? ''],
      icon: 'mic.fill', tint: 'podcast', art: s.artwork,
      go: { type: 'push', path: '/show', params: { feed: s.feed, language: s.language } },
      quick: { kind: 'play', label: `Play the latest episode of ${s.title}`, go: { type: 'latest', show: { feed: s.feed, title: s.title, artwork: s.artwork, language: s.language }, later: false } },
    })),
    ...videos.map((v): SpotItem => ({
      id: `follow:${v.kind}:${v.source}`, group: 'listen', title: v.title, detail: v.author || (v.kind === 'channel' ? 'Channel' : 'Playlist'),
      keywords: ['youtube', 'video', v.kind, LANGUAGES[v.language as Language]?.name ?? ''], icon: 'play.rectangle.fill', tint: 'video', art: v.thumbnail || undefined,
      go: { type: 'push', path: v.kind === 'channel' ? '/channel' : '/playlist', params: { id: v.source, language: v.language } },
    })),
  ];
}

function episodeRow(item: QueuedEpisode, detail: string): SpotItem {
  return {
    id: `episode:${item.feed}#${item.guid}`, group: 'listen', title: item.title, detail, keywords: ['podcast', 'episode', item.show],
    icon: 'mic.fill', tint: 'podcast', art: item.artwork,
    go: { type: 'push', path: '/show', params: { feed: item.feed, language: item.language, guid: item.guid } },
    quick: { kind: 'play', label: `Play ${item.title}`, go: { type: 'play', item } },
  };
}

/** Episodes started on this phone, played from where they stopped. */
export function placeItems(places: readonly EpisodePlace[]): SpotItem[] {
  return places.map((p) => episodeRow(placeItem(p), [p.show, placeLabel(p)].filter(Boolean).join(', ')));
}

/** A followed show's episodes, as its feed lists them. One already started plays from where it stopped. */
export function feedItems(follow: PodcastFollow, feed: PodcastEpisodes, places: readonly EpisodePlace[]): SpotItem[] {
  const show = { feed: follow.feed, title: follow.title, artwork: follow.artwork };
  return feed.episodes.flatMap((e) => {
    if (!e.audio) return [];
    const place = places.find((p) => p.feed === follow.feed && p.guid === e.guid);
    return [episodeRow(place ? placeItem(place) : episodeItem(show, { ...e, audio: e.audio }, follow.language), follow.title)];
  });
}

export function videoPlaceItems(places: readonly VideoPlace[]): SpotItem[] {
  return places.map((p) => {
    const go = { type: 'push' as const, path: '/watch', params: watchParams(p) };
    return {
      id: p.textId !== null ? `text:${p.textId}` : `video:${p.id}`, group: 'listen', title: p.title, detail: p.channel || 'Video', keywords: ['video', 'youtube'],
      icon: 'play.rectangle.fill', tint: 'video', art: videoThumbnailUrl(p.id), go, quick: { kind: 'play', label: `Resume ${p.title}`, go },
    };
  });
}

/**
 * A followed playlist's or channel's videos, as YouTube lists them. One already added has a text
 * (`texts`, by video id), and is opened with it.
 */
export function listVideoItems(follow: VideoFollow, videos: readonly PlaylistVideo[], texts: ReadonlyMap<string, { textId: number | null; preparing: boolean }>): SpotItem[] {
  return videos.map((v) => {
    const text = texts.get(v.id) ?? { textId: null, preparing: false };
    const target = watchTarget({ id: v.id, ...text });
    const go = { type: 'push' as const, path: '/watch', params: { ...target, language: follow.language, play: '1' } };
    return {
      // The same id as the shelf's or the place's row for it, so it's listed once.
      id: 'text' in target ? `text:${target.text}` : `video:${v.id}`, group: 'listen', title: v.title, detail: follow.title,
      keywords: ['video', 'youtube', v.channel], icon: 'play.rectangle.fill', tint: 'video', art: videoThumbnailUrl(v.id), go,
      quick: { kind: 'play', label: `Play ${v.title}`, go },
    };
  });
}

/** A shelf's texts: what's written, and the videos and episodes added, which open on Watch. */
export function shelfTextItems(texts: readonly ShelfText[], language: GlossLanguage): SpotItem[] {
  return texts.map((t): SpotItem => {
    const name = glossInfo(language).name;
    if (t.video || t.podcast) {
      return {
        id: `text:${t.id}`, group: 'listen' as const, title: t.title, detail: t.video ? t.video.channel : t.podcast!.show,
        keywords: [t.video ? 'video' : 'podcast', name, t.title_english ?? ''], icon: t.video ? 'play.rectangle.fill' : 'mic.fill', tint: t.video ? 'video' as const : 'podcast' as const,
        go: { type: 'push' as const, path: '/watch', params: { text: String(t.id) } },
      };
    }
    return {
      id: `text:${t.id}`, group: 'read' as const, title: t.title, detail: `${name} ${t.form === 'story' ? 'story' : 'text'}`,
      keywords: [t.title_english ?? '', t.topic], icon: 'book.fill', tint: 'read' as const,
      go: { type: 'push' as const, path: '/reader', params: { source: JSON.stringify({ kind: 'shelf', textId: t.id, order: [t.id] }) } },
    };
  });
}

export function pastTextItems(texts: readonly PastText[]): SpotItem[] {
  return texts.map((t) => ({
    id: `text:${t.id}`, group: 'read', title: t.title, detail: 'Read before', keywords: ['past'], icon: 'book.fill', tint: 'read',
    go: { type: 'push', path: '/reader', params: { source: JSON.stringify({ kind: 'past', text: t }) } },
  }));
}

export function storyItems(stories: readonly StoryListItem[]): SpotItem[] {
  return stories.map((s) => ({
    id: `story:${s.id}`, group: 'read', title: s.title, detail: 'Series', keywords: ['series', 'story'], icon: 'books.vertical.fill', tint: 'read',
    go: { type: 'push', path: '/read-story', params: { story: String(s.id) } },
  }));
}

export function bookItems(books: readonly BookListItem[]): SpotItem[] {
  return books.map((b) => ({
    id: `book:${b.id}`, group: 'read', title: b.title, detail: b.author || 'Book', keywords: ['book'], icon: 'book.closed.fill', tint: 'read',
    go: { type: 'push', path: '/read-book', params: { id: String(b.id) } },
  }));
}

export function lessonItems(lessons: readonly AudioLesson[]): SpotItem[] {
  return lessons.filter((l) => l.state === 'ready').map((l) => {
    const go = { type: 'push' as const, path: '/read-lesson', params: { lesson: JSON.stringify(l) } };
    return {
      id: `lesson:${l.id}`, group: 'listen', title: l.title, detail: `${LANGUAGES[l.language].name} audio lesson`, keywords: ['lesson', l.scene],
      icon: 'headphones', tint: 'podcast', go, quick: { kind: 'play', label: `Play ${l.title}`, go: { type: 'play', item: lessonItem(l) } },
    };
  });
}

export function grammarItems(points: readonly GrammarPointInfo[]): SpotItem[] {
  return points.map((p) => ({
    id: `grammar:${p.id}`, group: 'read', title: p.name, detail: `${glossInfo(p.language).name} grammar: ${p.note}`, keywords: ['grammar', p.example],
    icon: 'text.book.closed.fill', tint: 'read', go: { type: 'push', path: '/read-grammar-point', params: { id: p.id } },
  }));
}

/** A language's grammar book: its contents, looking something up in it, and its pages, a point's under the id `grammarItems` gives it. */
export function grammarBookItems(language: Language): SpotItem[] {
  const book = grammarBook(language);
  if (!book) return [];
  const { name } = LANGUAGES[language];
  return [
    {
      id: `grammar-book:${language}`, group: 'practice', title: `${name} grammar`, detail: 'Grammar book', keywords: ['grammar', 'book'], icon: 'text.book.closed.fill', tint: 'practice',
      go: { type: 'push', path: '/tool', params: { id: 'grammar', language } },
    },
    {
      id: `grammar-look-up:${language}`, group: 'practice', title: book.lookUp.title, detail: 'Grammar book', keywords: ['grammar', 'look up'], icon: 'text.magnifyingglass', tint: 'practice',
      go: { type: 'push', path: '/grammar-look-up', params: { language } },
    },
    ...bookPages(language).map((p): SpotItem => {
      const { pathname, params } = pageRoute(p.id);
      return {
        id: `grammar:${p.id}`, group: 'read', title: p.name, detail: `${name} grammar: ${p.note}`, keywords: ['grammar', ...(p.point ? [p.point.example] : []), ...(book.keywords[p.id] ?? [])],
        icon: 'text.book.closed.fill', tint: 'read', go: { type: 'push', path: pathname, params },
      };
    }),
  ];
}

export function courseItems(courses: readonly CourseProgress[]): SpotItem[] {
  return courses.map((c) => ({
    id: `course:${c.language}`, group: 'practice', title: `${LANGUAGES[c.language].name} course`,
    detail: courseTitle(c),
    keywords: ['course', 'unit', ...c.units.map((u) => u.unit.title)], icon: 'graduationcap.fill', tint: 'practice',
    go: { type: 'push', path: '/course', params: { language: c.language } },
  }));
}

export function cramItems(crams: readonly Cram[]): SpotItem[] {
  return crams.map((c) => ({
    id: `cram:${c.id}`, group: 'practice', title: c.name, detail: 'Cram', keywords: ['cram'], icon: 'calendar', tint: 'practice',
    go: { type: 'push', path: '/cram', params: { id: c.id } },
  }));
}

/** The Practice tab's tools that come in a language being studied (all of them with none). */
export function toolItems(studied: readonly Language[]): SpotItem[] {
  return TOOLS.filter((t) => t.anyLanguage || !studied.length || t.languages.some((l) => studied.includes(l))).map((t) => ({
    id: `tool:${t.id}`, group: 'practice', title: t.title, detail: t.summary, keywords: ['practice', 'tool'], icon: 'dice.fill', tint: 'practice',
    go: { type: 'push', path: '/tool', params: { id: t.id } },
  }));
}

/** What a screen needs before it's offered. */
export interface ScreenNeeds { reader: boolean; wanikani: boolean; sync: boolean }

type ScreenEntry = { path: string; title: string; icon: string; keywords?: string[]; needs?: keyof ScreenNeeds; tab?: boolean; params?: Record<string, string> };

/** Every screen that can be opened with nothing chosen first. */
export const SCREENS: readonly ScreenEntry[] = [
  { path: '/', title: 'Today', icon: 'sun.max.fill', tab: true },
  { path: '/decks', title: 'Decks', icon: 'rectangle.stack.fill', tab: true },
  { path: '/read', title: 'Read', icon: 'book.fill', needs: 'reader', tab: true },
  { path: '/lessons', title: 'Listen', icon: 'headphones', needs: 'reader', tab: true, keywords: ['videos', 'podcasts', 'audio lessons'] },
  { path: '/practice', title: 'Practice', icon: 'dice.fill', tab: true },
  { path: '/settings', title: 'Settings', icon: 'gearshape', keywords: ['preferences', 'options'] },
  { path: '/stats', title: 'Statistics', icon: 'chart.bar.fill', keywords: ['stats', 'forecast', 'calendar', 'reviews', 'retention'] },
  { path: '/week', title: 'Your week', icon: 'calendar', keywords: ['weekly review'] },
  { path: '/browse', title: 'Browse', icon: 'magnifyingglass', keywords: ['notes', 'cards', 'search'] },
  { path: '/tags', title: 'Tags', icon: 'tag.fill' },
  { path: '/trouble', title: 'Trouble cards', icon: 'exclamationmark.triangle.fill', keywords: ['leeches', 'misses'] },
  { path: '/quick-add', title: 'Quick add', icon: 'plus', keywords: ['add words', 'new note'] },
  { path: '/look-up', title: 'Look up a word', icon: 'text.magnifyingglass', keywords: ['dictionary', 'meaning'] },
  { path: '/deck-new', title: 'New deck', icon: 'plus.rectangle.on.rectangle' },
  { path: '/ear-training', title: 'Ear training', icon: 'music.note', keywords: ['chords', 'notes', 'music', 'intervals', 'hearing'] },
  { path: '/note-types', title: 'Note types', icon: 'square.on.square', keywords: ['templates', 'fields', 'css'] },
  { path: '/check-media', title: 'Check media', icon: 'photo.on.rectangle' },
  { path: '/check-database', title: 'Check database', icon: 'checkmark.shield' },
  { path: '/empty-cards', title: 'Empty cards', icon: 'rectangle.slash' },
  { path: '/anki', title: 'Anki import and export', icon: 'square.and.arrow.down', keywords: ['apkg', 'import', 'export'] },
  { path: '/sync', title: 'Sync', icon: 'arrow.triangle.2.circlepath', keywords: ['ankiweb', 'server'] },
  { path: '/backup', title: 'Backup', icon: 'externaldrive.fill', keywords: ['restore'] },
  { path: '/crams', title: 'Crams', icon: 'calendar.badge.clock' },
  { path: '/inbox', title: 'Needs a look', icon: 'tray', keywords: ['inbox'] },
  { path: '/up-next', title: 'Up Next', icon: 'list.bullet', needs: 'reader', keywords: ['queue', 'playlist'] },
  { path: '/read-past', title: 'Texts read before', icon: 'clock.arrow.circlepath', needs: 'reader', keywords: ['past texts', 'history'] },
  { path: '/read-words', title: 'Marked words', icon: 'bookmark.fill', needs: 'reader', keywords: ['saved words'] },
  { path: '/read-grammar', title: 'Grammar', icon: 'text.book.closed.fill', needs: 'reader' },
  { path: '/read-settings', title: 'Reading and listening settings', icon: 'book.fill', keywords: ['passphrase'] },
  { path: '/wanikani', title: 'WaniKani', icon: 'character.ja', needs: 'wanikani', keywords: ['japanese', 'kanji', 'reviews', 'lessons'] },
  { path: '/wanikani-stats', title: 'WaniKani statistics', icon: 'chart.bar.fill', needs: 'wanikani', keywords: ['levels'] },
];

export function screenItems(has: ScreenNeeds): SpotItem[] {
  return SCREENS.filter((s) => !s.needs || has[s.needs]).map((s) => ({
    id: `screen:${s.path}`, group: 'app', title: s.title, keywords: s.keywords, icon: s.icon, tint: 'app',
    go: s.tab ? { type: 'tab', path: s.path } : { type: 'push', path: s.path, params: s.params },
  }));
}

/** The settings matching a search, found as Settings' own search finds them. */
export function settingItems(typed: string): SpotItem[] {
  return searchSettings(typed, SETTINGS_ENTRIES).map((e) => ({
    id: `setting:${e.id}`, group: 'app', title: e.label, detail: `Setting in ${settingPageTitle(e)}`, keywords: e.keywords,
    icon: 'slider.horizontal.3', tint: 'app', go: { type: 'push', ...settingTarget(e) },
  }));
}

export function noteItems(notes: readonly Note[]): SpotItem[] {
  return notes.map((n) => {
    const { front, back } = notePreview(n);
    return { id: `note:${n.id}`, group: 'note', title: front || '(empty)', detail: back || undefined, icon: 'rectangle.on.rectangle', tint: 'app', go: { type: 'note', noteId: n.id } };
  });
}
