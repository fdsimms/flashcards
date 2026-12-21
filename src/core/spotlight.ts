// The pull-down search (src/ui/spotlight/): what a thing found is, how a search ranks it, and the
// words that turn a search into an action ("study thai", "play riam", "add กิน"). Pure, so it's
// tested; spotlightItems.ts turns the app's own data into items.

import type { QueueItem } from '../reader/audioQueue';
import type { GlossLanguage } from '../reader/api';
import { searchPlace, searchQuery, searchRank } from './searchRank';

export type SpotGroup = 'deck' | 'listen' | 'read' | 'practice' | 'app' | 'note';

export const SPOT_GROUP_TITLES: Record<SpotGroup, string> = {
  deck: 'Decks', listen: 'Listen', read: 'Read', practice: 'Courses and practice', app: 'Screens and settings', note: 'Notes',
};

/** The order sections take when their best matches are as good as each other. */
const GROUP_ORDER: SpotGroup[] = ['deck', 'listen', 'read', 'practice', 'app', 'note'];

export type ShowRef = { feed: string; title: string; artwork: string; language: GlossLanguage };

/** Where a tap goes. Data, so the screen (useSpotlightOpen) is the only thing that navigates. */
export type SpotGo =
  | { type: 'push'; path: string; params?: Record<string, string> }
  /** A tab: switched to rather than pushed over. */
  | { type: 'tab'; path: string }
  | { type: 'note'; noteId: string }
  /** Play in Up Next and open Now Playing. */
  | { type: 'play'; item: QueueItem }
  /** A followed show's newest episode, read from its feed at the tap. */
  | { type: 'latest'; show: ShowRef; later: boolean }
  | { type: 'sync' };

export type SpotTint = 'deck' | 'video' | 'podcast' | 'read' | 'practice' | 'app';

export interface SpotItem {
  /** Unique across kinds, so one thing found twice (an episode in its feed and half played) is listed once. */
  id: string;
  group: SpotGroup;
  title: string;
  detail?: string;
  /** Words that find it that it doesn't show. */
  keywords?: readonly string[];
  /** An SF Symbol, when there is no picture. */
  icon: string;
  tint: SpotTint;
  /** A picture's address; '' for a podcast with none. */
  art?: string;
  go: SpotGo;
  /** The round button on the row: play it, or study it. */
  quick?: { kind: 'play' | 'study'; label: string; go: SpotGo };
}

export type SpotVerb = 'study' | 'play' | 'add' | 'lookUp';

/** A search as typed, split into what's asked for and what to do with it. */
export function parseSpotQuery(typed: string): { verb?: SpotVerb; text: string } {
  const text = typed.trim().replace(/\s+/g, ' ');
  const m = /^(study|play|add|look ?up) (.+)$/i.exec(text);
  if (!m) return { text };
  const word = m[1].toLowerCase();
  return { verb: word.startsWith('look') ? 'lookUp' : (word as SpotVerb), text: m[2] };
}

/** How closely an item matches, lower is better (`searchRank`): its name before the line under it, before its other words. */
export function rankItem(item: SpotItem, typed: string): number | undefined {
  return searchRank([item.title, item.detail ?? '', (item.keywords ?? []).join(', ')].map(searchPlace), searchQuery(typed));
}

/** A rank under this is a match in the name itself (searchRank counts four per place). */
const IN_TITLE = 4;

/** How many a section lists before See all results. */
export const SECTION_LIMIT = 3;

export interface SpotResults {
  /** The best match, when the search is in its name. */
  top?: SpotItem;
  sections: { group: SpotGroup; title: string; items: SpotItem[] }[];
  /** Whether See all results would show more. */
  more: boolean;
}

/**
 * What a search lists. Items are ranked by `rankItem`; the best one found by name is the top hit,
 * and the rest go in sections, the section with the closest match first. Notes are matched by
 * Browse's own search (`noteHits`, closest first) and come last, unless nothing else matched.
 * "study ..." keeps what can be studied and "play ..." what can be played; "add ..." and
 * "look up ..." are about a word, so they list only notes (the word's own actions are
 * `wordActions`).
 */
export function spotResults(items: readonly SpotItem[], noteHits: readonly SpotItem[], typed: string, expanded: boolean): SpotResults {
  const { verb, text } = parseSpotQuery(typed);
  if (!text) return { sections: [], more: false };
  const seen = new Set<string>();
  const ranked: { item: SpotItem; rank: number; at: number }[] = [];
  items.forEach((item, at) => {
    if (seen.has(item.id) || verb === 'add' || verb === 'lookUp') return;
    if (verb && item.quick?.kind !== verb) return;
    const rank = rankItem(item, text);
    if (rank === undefined) return;
    seen.add(item.id);
    ranked.push({ item, rank, at });
  });
  ranked.sort((a, b) => a.rank - b.rank || GROUP_ORDER.indexOf(a.item.group) - GROUP_ORDER.indexOf(b.item.group) || a.at - b.at);
  const top = ranked[0] && ranked[0].rank < IN_TITLE ? ranked[0].item : undefined;
  const grouped = new Map<SpotGroup, SpotItem[]>();
  for (const { item } of top ? ranked.slice(1) : ranked) {
    const list = grouped.get(item.group);
    if (list) list.push(item);
    else grouped.set(item.group, [item]);
  }
  // Map order is the order each group was first met, which is by its closest match.
  if (noteHits.length && verb !== 'study' && verb !== 'play') grouped.set('note', [...noteHits]);
  let more = false;
  const sections = [...grouped].map(([group, all]) => {
    if (all.length > SECTION_LIMIT) more = true;
    return { group, title: SPOT_GROUP_TITLES[group], items: expanded ? all : all.slice(0, SECTION_LIMIT) };
  });
  return { top, sections, more: more && !expanded };
}

/** What can be done with the words typed, whatever they match. */
export function wordActions(typed: string, canLookUp: boolean): SpotItem[] {
  const { verb, text } = parseSpotQuery(typed);
  if (!text || verb === 'study' || verb === 'play') return [];
  const add: SpotItem = {
    id: 'action:add', group: 'app', title: `Add "${text}"`, detail: 'Opens Quick add with the word filled in', icon: 'plus', tint: 'app',
    go: { type: 'push', path: '/quick-add', params: { words: text } },
  };
  const look: SpotItem = {
    id: 'action:lookup', group: 'app', title: `Look up "${text}"`, detail: 'Meaning and pronunciation', icon: 'text.magnifyingglass', tint: 'app',
    go: { type: 'push', path: '/look-up', params: { text } },
  };
  const both = canLookUp ? [add, look] : [add];
  return verb === 'lookUp' && canLookUp ? [look, add] : both;
}

export const RECENT_LIMIT = 6;

/** A search put first among the recent ones, once, as typed this time. */
export function addRecent(list: readonly string[], typed: string): string[] {
  const text = typed.trim().replace(/\s+/g, ' ');
  if (!text) return [...list];
  const folded = text.toLocaleLowerCase();
  return [text, ...list.filter((q) => q.toLocaleLowerCase() !== folded)].slice(0, RECENT_LIMIT);
}

/** The recent searches as the file holds them; anything else is none. */
export function parseRecents(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((q): q is string => typeof q === 'string' && !!q.trim()).slice(0, RECENT_LIMIT);
}
