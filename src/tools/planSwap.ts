// Swapping or skipping part of Today's plan (docs/read-and-listen/architecture.md, "Today's plan"): the thing to
// take in and the thing to produce can each be swapped for another of the same sort, or skipped for the day. A
// swap stays inside its slot, so the day keeps one of each. Reviews, a cram's step and new words are neither
// swapped nor skipped: they're the deck's, or have a date. What was picked is kept in the saved plan, and when the
// plan is made again during the day. Pure, so it's tested; planStorage.ts saves it. It never moves a card's schedule.
import type { Language, ShelfText } from '../reader/api';
import { STARTED_AFTER, startAt, placeOf, type EpisodePlace } from '../reader/episodePlaces';
import { isWatched, minutesOf, textMinutes } from '../reader/shelf';
import { VIDEO_STARTED_AFTER, videoPlaceOf, videoStartAt, type VideoPlace } from '../reader/videoPlace';
import { isReadable, type QueueItem, type WatchList } from '../reader/watchPlaylist';
import {
  checkItem, drillItem, focusItem, justTalkItem, lessonOffered, PRODUCE, readItem, sceneItem, TAKE_IN, talkItem, testItem, unitLessonItem, unitReadItem, watchItem, wordsItem, writeItem, earItem,
  type PlanItem, type PlanKind, type PlanOffer, type PlanState, type PlanVideo, type ReadOffer, type SavedPlan, type WatchOffer,
} from './plan';

/** The two parts of the plan that can be swapped: something to take in, and something to produce. */
export type SwapSlot = 'in' | 'out';

export const isSwapSlot = (v: unknown): v is SwapSlot => v === 'in' || v === 'out';

/** The slot a kind of item fills, or undefined for one that is always in the plan. */
export function slotOf(kind: PlanKind): SwapSlot | undefined {
  if (TAKE_IN.some((k) => k === kind)) return 'in';
  return kind === 'test' || PRODUCE.some((k) => k === kind) ? 'out' : undefined;
}

/** Whether an item can be skipped for the day: it isn't done, and isn't one that's always in the plan. */
export const canSkip = (item: PlanItem): boolean => !!slotOf(item.kind) && !item.done && !item.skipped;

/** Whether it can be swapped. A maintained language's easy text can't: it's the one thing brought in that language. */
export const canSwap = (item: PlanItem): boolean => canSkip(item) && !item.language;

/** Whether two items open the same thing. */
export function sameItem(a: PlanItem, b: PlanItem): boolean {
  if (a.kind !== b.kind) return false;
  if (a.video || b.video) return a.video?.id === b.video?.id;
  // One kept from before its kind had a `ref` goes by its title.
  return a.ref && b.ref ? a.ref === b.ref : a.title === b.title;
}

/** Something to choose in a swap. `started`: a video or an episode stopped partway. `waiting`: a playlist still being asked for its next video, which can't be chosen yet. */
export interface Offered { item: PlanItem; started?: boolean; waiting?: boolean }

/** A video or an episode on Listen: `minutes` are those left of one started, and `video` is a video's own id. */
export type WatchChoice = WatchOffer & { video?: string; started: boolean };

/** The first video not watched yet of a playlist, and where it is in it. */
export interface NextInPlaylist { video: PlanVideo; playlist: string; index: number; total: number; minutes: number; started: boolean }

/** What's on offer to take in. */
export interface TakeInOffer {
  watch: readonly WatchChoice[];
  /** The next video of each playlist followed that has no text yet, or only the playlist's name while it's being asked for. */
  playlists: readonly (NextInPlaylist | { playlist: string })[];
  /** The pinned series' next episode. */
  story?: ReadOffer & { episode: number; series: string };
  /** The shelf's texts and the learner's own. */
  texts: readonly ReadOffer[];
  ear?: PlanOffer['ear'];
  listen?: PlanOffer['listen'];
  unit?: PlanOffer['unit'];
}

/** The minutes left from `at` seconds into something `length` seconds long, or undefined with no length known. */
const minutesLeft = (at: number, length: number | null | undefined): number | undefined => (length && length > at ? minutesOf(length - at) : undefined);

/** The videos and episodes among the learner's own texts, each with the minutes left when it was stopped partway. */
export function watchChoices(own: readonly ShelfText[], videos: readonly VideoPlace[], episodes: readonly EpisodePlace[]): WatchChoice[] {
  return own.filter(isWatched).map((text) => {
    const { video, podcast } = text;
    const base = { id: text.id, title: text.title, what: podcast ? 'podcast' as const : 'video' as const, ...(video ? { video: video.id } : {}) };
    const place = video ? videoPlaceOf(videos, video.id) : podcast?.feed && podcast.guid ? placeOf(episodes, podcast.feed, podcast.guid) : undefined;
    const at = !place ? 0 : 'guid' in place ? startAt(place) : videoStartAt(place);
    const started = at >= (video ? VIDEO_STARTED_AFTER : STARTED_AFTER);
    return { ...base, started, minutes: (started ? minutesLeft(at, place?.duration ?? (video ?? podcast)?.seconds) : undefined) ?? textMinutes(text) };
  });
}

/** How long a video is taken to be when YouTube doesn't say. */
const VIDEO_MINUTES = 10;

/**
 * The next video of a followed playlist: the first not watched yet in its order (`queue`, from `watchQueue`). None when
 * they're all watched, or when that one is ready to read along, since it's among the videos on Listen already.
 */
export function nextInPlaylist(list: Pick<WatchList, 'id' | 'title'>, queue: readonly QueueItem[], videos: readonly VideoPlace[]): NextInPlaylist | null {
  const index = queue.findIndex((v) => !v.watched);
  const next = queue[index];
  if (!next || isReadable(next)) return null;
  const at = videoStartAt(videoPlaceOf(videos, next.id));
  const started = at >= VIDEO_STARTED_AFTER;
  return {
    video: { id: next.id, title: next.title, channel: next.channel, list: list.id }, playlist: list.title, index, total: queue.length, started,
    minutes: (started ? minutesLeft(at, next.seconds) : undefined) ?? (next.seconds ? minutesOf(next.seconds) : VIDEO_MINUTES),
  };
}

const playlistChoice = (next: TakeInOffer['playlists'][number]): Offered => ('video' in next
  ? { started: next.started, item: { kind: 'watch', title: `Watch: ${next.video.title}`, detail: `Video ${next.index + 1} of ${next.total} in ${next.playlist}`, minutes: next.minutes, video: next.video } }
  : { waiting: true, item: { kind: 'watch', title: `Watch: the next in ${next.playlist}`, detail: 'Loading', minutes: 0 } });

/** Everything there is to take in instead of `current`. */
export function takeInChoices(offer: TakeInOffer, current: PlanItem | undefined): Offered[] {
  const { unit } = offer;
  const known = [...offer.texts].sort((a, b) => Math.abs(a.coverage - 0.95) - Math.abs(b.coverage - 0.95));
  return [
    // A video on the card that has since been prepared is still the one on the card.
    ...offer.watch.filter((w) => !w.video || w.video !== current?.video?.id)
      .map((w) => ({ item: watchItem(w), started: w.started })),
    ...offer.playlists.map(playlistChoice),
    ...(unit?.read ? [{ item: unitReadItem(unit) }] : []),
    ...(offer.story ? [{ item: readItem(offer.story, `Episode ${offer.story.episode} of ${offer.story.series}`) }] : []),
    ...known.map((t) => ({ item: readItem(t) })),
    ...(offer.ear ? [{ item: earItem(offer.ear) }] : []),
    ...(lessonOffered(unit) ? [{ item: unitLessonItem(unit) }] : []),
    ...(offer.listen ? [{ item: wordsItem(offer.listen) }] : []),
  ];
}

/** What's on offer to produce: the plan's own, with every drill rather than the one missed most, and only a One-minute talk not given yet today. */
export type ProduceOffer = Pick<PlanOffer, 'test' | 'check' | 'focus' | 'talk' | 'speak' | 'write' | 'unit'> & { drills: NonNullable<PlanOffer['drill']>[] };

/** Everything there is to produce, in the order the planner puts first. */
export function produceChoices({ test, check, focus, talk, speak, write, unit, drills }: ProduceOffer): Offered[] {
  return [
    ...(test ? [testItem(test)] : []),
    ...(check ? [checkItem(check)] : []),
    ...(focus ? [focusItem(focus)] : []),
    ...drills.map(drillItem),
    ...(speak ? [sceneItem(unit), justTalkItem()] : []),
    ...(talk ? [talkItem(talk)] : []),
    ...(write ? [writeItem()] : []),
  ].map((item) => ({ item }));
}

/** One heading in a swap's list and what's under it, `current` on the one on the card now. */
export interface SwapGroup { name: string; choices: (Offered & { current?: true })[] }

/**
 * The choices under their headings (`nameOf`, the word the row on Today says): what's on the card now and the rest
 * of its kind first, then the slot's other kinds. The one on the card is always there, whether or not it's still on offer.
 */
export function swapGroups(offered: readonly Offered[], current: PlanItem | undefined, nameOf: (item: PlanItem) => string): SwapGroup[] {
  const groups = new Map<string, SwapGroup>();
  const add = (choice: SwapGroup['choices'][number]) => {
    const name = nameOf(choice.item);
    const group = groups.get(name) ?? { name, choices: [] };
    group.choices.push(choice);
    groups.set(name, group);
  };
  const now = current && offered.find((o) => sameItem(o.item, current));
  if (current) add({ item: current, ...(now?.started ? { started: true } : {}), current: true });
  for (const o of offered) if (o !== now) add(o);
  return [...groups.values()];
}

/** An item's title under its heading, which already says the word it starts with: "Watch: Guess the item" is "Guess the item". */
export function titleUnder(heading: string, title: string): string {
  if (!title.startsWith(`${heading}: `)) return title;
  const rest = title.slice(heading.length + 2);
  return rest.charAt(0).toUpperCase() + rest.slice(1);
}

/** `state` with `item` changed in the day's saved plan, or in the day's easy text for a maintained language's. The same state when it's no longer there. */
function changeItem(state: PlanState, day: string, item: PlanItem, change: (kept: PlanItem) => PlanItem): PlanState {
  const { saved } = state;
  if (saved?.day !== day || !saved.items.some((i) => sameItem(i, item))) return state;
  return { ...state, saved: { ...saved, items: saved.items.map((i) => (sameItem(i, item) ? change(i) : i)) } };
}

/** `state` with `to` in place of `item` in the day's plan, from `now`. */
export function swapItem(state: PlanState, day: string, item: PlanItem, to: PlanItem, now: number): PlanState {
  const { done: _done, skipped: _skipped, ...fresh } = to;
  return changeItem(state, day, item, () => ({ ...fresh, chosen: now }));
}

const withSkip = <T extends { skipped?: boolean }>(kept: T, on: boolean): T => {
  const { skipped: _skipped, ...rest } = kept;
  return { ...rest, ...(on ? { skipped: true } : {}) } as T;
};

/** `state` with `item` skipped for the day, or put back. */
export function skipItem(state: PlanState, day: string, item: PlanItem, on: boolean): PlanState {
  if (!item.language) return changeItem(state, day, item, (kept) => withSkip(kept, on));
  const { easy } = state;
  return easy?.day === day && easy.language === item.language ? { ...state, easy: withSkip(easy, on) } : state;
}

/**
 * The items of a plan made again during the day (another length, a new focus), with what the learner swapped in or
 * skipped in the one before (`was`) carried over. What was to be produced isn't when the focus or the weekly test
 * changed: that's what the plan was made again for.
 */
export function carryOver(was: SavedPlan | undefined, now: { day: string; language: Language; focus?: string; test?: string; items: PlanItem[] }): PlanItem[] {
  if (was?.day !== now.day || was.language !== now.language) return now.items;
  return now.items.map((item) => {
    const slot = slotOf(item.kind);
    if (!slot || (slot === 'out' && (was.focus !== now.focus || was.test !== now.test))) return item;
    return was.items.find((i) => slotOf(i.kind) === slot && (i.chosen !== undefined || i.skipped)) ?? item;
  });
}
