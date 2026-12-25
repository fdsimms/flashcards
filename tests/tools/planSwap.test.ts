import { describe, expect, it } from 'vitest';
import type { ShelfText } from '../../src/reader/api';
import type { EpisodePlace } from '../../src/reader/episodePlaces';
import type { VideoPlace } from '../../src/reader/videoPlace';
import type { QueueItem } from '../../src/reader/watchPlaylist';
import { EMPTY_PLAN_STATE, drillItem, justTalkItem, readItem, sceneItem, testItem, watchItem, wordsItem, writeItem, type PlanItem, type PlanState, type SavedPlan } from '../../src/tools/plan';
import {
  canSkip, canSwap, carryOver, nextInPlaylist, produceChoices, sameItem, skipItem, slotOf, swapGroups, swapItem, takeInChoices, titleUnder, watchChoices,
  type TakeInOffer,
} from '../../src/tools/planSwap';
import { itemName } from '../../src/tools/todayCard';

const DAY = '2026-12-25';
const READ = readItem({ id: 5, title: 'At the market', minutes: 4, coverage: 0.94 });
const WATCH = watchItem({ id: 7, title: 'Is it poisonous?', minutes: 14, what: 'video' });
const COUNTING = drillItem({ tool: 'counting', title: 'Counting things', missed: true });
const REVIEWS: PlanItem = { kind: 'reviews', title: 'Reviews', detail: '68 cards', minutes: 8 };
const saved = (items: PlanItem[], over: Partial<SavedPlan> = {}): SavedPlan => ({ day: DAY, language: 'th', minutes: 30, items, ...over });
const state = (items: PlanItem[]): PlanState => ({ ...EMPTY_PLAN_STATE, saved: saved(items) });

const text = (over: Partial<ShelfText>): ShelfText => ({ id: 1, title: 'T', topic: '', topic_id: 0, form: 'story', lines: 100, stretch: [], reason: 'own', coverage: 0.9, episode: 0, ...over });
const videoPlace = (over: Partial<VideoPlace>): VideoPlace => ({ id: 'v1', textId: null, title: '', channel: '', language: 'th', list: null, at: 0, duration: null, ...over });

describe('what can be swapped or skipped', () => {
  it('is the thing to take in and the thing to produce, not the reviews, a cram or new words', () => {
    expect((['read', 'ear', 'watch', 'listen'] as const).map(slotOf)).toEqual(['in', 'in', 'in', 'in']);
    expect((['drill', 'speak', 'write', 'test'] as const).map(slotOf)).toEqual(['out', 'out', 'out', 'out']);
    expect((['reviews', 'cram', 'new'] as const).map(slotOf)).toEqual([undefined, undefined, undefined]);
    expect([READ, WATCH, COUNTING, REVIEWS].map(canSwap)).toEqual([true, true, true, false]);
  });

  it('is nothing already done or skipped, and a maintained language\'s easy text is only skipped', () => {
    expect([{ ...READ, done: true }, { ...READ, skipped: true }].map(canSkip)).toEqual([false, false]);
    const easy: PlanItem = { kind: 'ear', title: 'Listen: Na dworcu', detail: '', minutes: 4, ref: '41', language: 'pl' };
    expect([canSwap(easy), canSkip(easy)]).toEqual([false, true]);
  });
});

describe('what there is to take in', () => {
  const offer: TakeInOffer = {
    watch: [
      { id: 7, title: 'Is it poisonous?', minutes: 14, what: 'video', video: 'v7', started: false },
      { id: 8, title: 'Guess the item', minutes: 6, what: 'video', video: 'v8', started: true },
      { id: 9, title: 'EP.1', minutes: 9, what: 'podcast', started: false },
    ],
    playlists: [{ playlist: 'Thai ALG Course' }],
    story: { id: 20, title: 'Orange boat', minutes: 5, coverage: 0.97, episode: 20, series: 'Love in Bangkok' },
    texts: [{ id: 3, title: 'Hard', minutes: 4, coverage: 0.8 }, { id: 4, title: 'Right', minutes: 4, coverage: 0.95 }],
    ear: { id: 30, title: 'At the pharmacy', minutes: 4 },
    listen: { words: 12, minutes: 7 },
  };
  const groups = (current: PlanItem | undefined, over: Partial<TakeInOffer> = {}) => swapGroups(takeInChoices({ ...offer, ...over }, current), current, itemName)
    .map((g) => [g.name, ...g.choices.map((c) => `${titleUnder(g.name, c.item.title)}${c.current ? ' (now)' : ''}${c.started ? ' (started)' : ''}`)]);

  it("lists the card's own kind first, the one on it at the top, then the other kinds", () => {
    expect(groups(watchItem({ id: 8, title: 'Guess the item', minutes: 12, what: 'video' }))).toEqual([
      ['Watch', 'Guess the item (now) (started)', 'Is it poisonous?', 'The next in Thai ALG Course'],
      ['Listen', 'EP.1', 'At the pharmacy', 'Your words'],
      ['Read', 'Orange boat', 'Right', 'Hard'],
    ]);
    expect(groups(wordsItem({ words: 12, minutes: 7 })).map((g) => g[0])).toEqual(['Listen', 'Watch', 'Read']);
  });

  it("keeps what's on the card in the list when it's no longer on offer", () => {
    expect(groups(READ)[0]).toEqual(['Read', 'At the market (now)', 'Orange boat', 'Right', 'Hard']);
  });

  it("says a playlist's next video once YouTube has listed it, and which episode a series is at", () => {
    const next = { video: { id: 'v159', title: 'Fruit', channel: 'ALG', list: 'PL1' }, playlist: 'Thai ALG Course', index: 158, total: 206, minutes: 13, started: false };
    const choices = takeInChoices({ ...offer, playlists: [next] }, undefined);
    expect(choices.find((c) => c.item.video)?.item).toEqual({ kind: 'watch', title: 'Watch: Fruit', detail: 'Video 159 of 206 in Thai ALG Course', minutes: 13, video: next.video });
    expect(choices.some((c) => c.waiting)).toBe(false);
    expect(takeInChoices(offer, undefined).filter((c) => c.waiting).map((c) => c.item.title)).toEqual(['Watch: the next in Thai ALG Course']);
    expect(choices.find((c) => c.item.ref === '20')?.item.detail).toBe('Episode 20 of Love in Bangkok');
  });

  it('lists a video on the card once, when it has been prepared since it was picked', () => {
    const bare: PlanItem = { kind: 'watch', title: 'Watch: Is it poisonous?', detail: '', minutes: 14, video: { id: 'v7', title: 'Is it poisonous?', channel: '', list: 'PL1' } };
    expect(groups(bare)[0]).toEqual(['Watch', 'Is it poisonous? (now)', 'Guess the item (started)', 'The next in Thai ALG Course']);
  });

  it("offers the course unit's text and its lesson while there's one to hear", () => {
    const unit = { number: 3, id: 'th-cafe', scene: 'At a café', open: true, lesson: true, read: true };
    const titles = (over: Partial<typeof unit>) => takeInChoices({ ...offer, unit: { ...unit, ...over } }, undefined).map((c) => c.item.title);
    expect(titles({})).toEqual(expect.arrayContaining(['Read: At a café', 'Listen: Unit 3 audio lesson', 'Listen: Your words']));
    expect(titles({ lesson: false, read: false })).not.toEqual(expect.arrayContaining(['Listen: Unit 3 audio lesson']));
  });
});

describe('a video or an episode stopped partway', () => {
  it('has the minutes left of it, and says it was started', () => {
    const own = [
      text({ id: 1, title: 'Started', video: { id: 'v1', channel: '', generated: false, seconds: 1200 } }),
      text({ id: 2, title: 'Not started', video: { id: 'v2', channel: '', generated: false, seconds: 1200 } }),
      text({ id: 3, title: 'Episode', podcast: { show: 'S', artwork: '', feed: 'f', guid: 'g', seconds: 600 } }),
      text({ id: 4, title: 'Played', podcast: { show: 'S', artwork: '', feed: 'f', guid: 'h', seconds: 600 } }),
      text({ id: 5, title: 'Pasted' }),
    ];
    const episode = (guid: string, at: number, finished = false) => ({ feed: 'f', guid, at, finished, duration: null, seconds: 600, updatedAt: 0 }) as unknown as EpisodePlace;
    const got = watchChoices(own, [videoPlace({ id: 'v1', at: 900 })], [episode('g', 300), episode('h', 0, true)]);
    expect(got.map((w) => [w.id, w.what, w.minutes, w.started])).toEqual([[1, 'video', 5, true], [2, 'video', 20, false], [3, 'podcast', 5, true], [4, 'podcast', 10, false]]);
  });
});

describe("a playlist's next video", () => {
  const list = { id: 'PL1', title: 'Thai ALG Course' };
  const queued = (id: string, over: Partial<QueueItem> = {}): QueueItem => ({ id, title: id, channel: 'ALG', seconds: 780, textId: null, preparing: false, watched: false, ...over });

  it('is the first not watched, with where it is in the list', () => {
    const next = nextInPlaylist(list, [queued('a', { watched: true }), queued('b'), queued('c')], []);
    expect(next).toEqual({ video: { id: 'b', title: 'b', channel: 'ALG', list: 'PL1' }, playlist: 'Thai ALG Course', index: 1, total: 3, minutes: 13, started: false });
    expect(nextInPlaylist(list, [queued('b')], [videoPlace({ id: 'b', at: 480 })])).toMatchObject({ minutes: 5, started: true });
    expect(nextInPlaylist(list, [queued('b', { seconds: null })], [])?.minutes).toBe(10);
  });

  it("is none once they're all watched, or when it's on Listen already", () => {
    expect(nextInPlaylist(list, [queued('a', { watched: true })], [])).toBeNull();
    expect(nextInPlaylist(list, [queued('a', { textId: 4 }), queued('b')], [])).toBeNull();
    expect(nextInPlaylist(list, [queued('a', { textId: 4, preparing: true })], [])?.video.id).toBe('a');
    expect(nextInPlaylist(list, [], [])).toBeNull();
  });
});

describe('what there is to produce', () => {
  it('is every drill, the speaking and the writing, with a test or a focus first', () => {
    const drills = [{ tool: 'counting', title: 'Counting things', missed: true }, { tool: 'script', title: 'Reading the script', missed: false }];
    const titles = (over = {}) => produceChoices({ drills, speak: true, write: true, ...over }).map((c) => c.item.title);
    expect(titles()).toEqual(['Practice: Counting things', 'Practice: Reading the script', 'Speak: Situations', 'Speak: Just talk', 'Write: a journal entry']);
    expect(titles({ test: { questions: 20, minutes: 6 }, focus: { label: 'Endings' }, talk: { title: 'Your weekend', detail: '', waiting: false } }))
      .toEqual(['Weekly test', 'Focus: Endings', 'Practice: Counting things', 'Practice: Reading the script', 'Speak: Situations', 'Speak: Just talk', 'Speak: Your weekend', 'Write: a journal entry']);
    const names = swapGroups(produceChoices({ drills, speak: true, write: true, test: { questions: 20, minutes: 6 } }), testItem({ questions: 20, minutes: 6 }), itemName).map((g) => g.name);
    expect(names).toEqual(['Test', 'Practice', 'Speak', 'Write']);
  });

  it('drops the word its heading already says from a title', () => {
    expect(titleUnder('Write', writeItem().title)).toBe('A journal entry');
    expect(titleUnder('Practice', 'Focus: Endings')).toBe('Focus: Endings');
    expect(titleUnder('Watch', 'Watch: เรือ')).toBe('เรือ');
  });
});

describe('swapping and skipping', () => {
  it('puts the one picked in its place, from when it was picked', () => {
    const after = swapItem(state([REVIEWS, WATCH, COUNTING]), DAY, WATCH, READ, 99);
    expect(after.saved?.items).toEqual([REVIEWS, { ...READ, chosen: 99 }, COUNTING]);
    // Another day's plan, or an item no longer in it, is left as it is.
    const before = state([REVIEWS, WATCH]);
    expect(swapItem(before, '2026-12-26', WATCH, READ, 99)).toBe(before);
    expect(swapItem(before, DAY, COUNTING, writeItem(), 99)).toBe(before);
  });

  it('tells two of a kind apart by what they open, and by title without that', () => {
    expect(sameItem(READ, { ...READ, detail: 'changed', done: true })).toBe(true);
    expect(sameItem(READ, readItem({ id: 6, title: 'At the market', minutes: 4, coverage: 0.94 }))).toBe(false);
    expect(sameItem(READ, { kind: 'read', title: 'Read: At the market', detail: '', minutes: 4 })).toBe(true);
    expect(sameItem(sceneItem(), justTalkItem())).toBe(false);
  });

  it('skips an item and puts it back', () => {
    const skipped = skipItem(state([REVIEWS, WATCH]), DAY, WATCH, true);
    expect(skipped.saved?.items).toEqual([REVIEWS, { ...WATCH, skipped: true }]);
    expect(skipItem(skipped, DAY, { ...WATCH, skipped: true }, false).saved?.items).toEqual([REVIEWS, WATCH]);
  });

  it("skips a maintained language's easy text, which is beside the plan", () => {
    const easy = { day: DAY, language: 'pl' as const, id: 41, title: 'Na dworcu', minutes: 4 };
    const item: PlanItem = { kind: 'ear', title: 'Listen: Na dworcu', detail: '', minutes: 4, ref: '41', language: 'pl' };
    const skipped = skipItem({ ...state([WATCH]), easy }, DAY, item, true);
    expect(skipped.easy).toEqual({ ...easy, skipped: true });
    expect(skipped.saved?.items).toEqual([WATCH]);
    expect(skipItem(skipped, DAY, item, false).easy).toEqual(easy);
    expect(skipItem(skipped, '2026-12-26', item, false)).toBe(skipped);
  });
});

describe('a plan made again during the day', () => {
  const chosen = { ...READ, chosen: 99 };
  const write = { ...writeItem(), skipped: true };

  it('keeps what was swapped in or skipped, and nothing else', () => {
    const now = { day: DAY, language: 'th' as const, items: [{ ...REVIEWS, detail: '40 cards' }, WATCH, COUNTING] };
    expect(carryOver(saved([REVIEWS, chosen, write]), now)).toEqual([{ ...REVIEWS, detail: '40 cards' }, chosen, write]);
    expect(carryOver(saved([REVIEWS, READ, writeItem()]), now)).toEqual(now.items);
    // A shorter day with no room for it has none.
    expect(carryOver(saved([REVIEWS, chosen]), { ...now, items: [REVIEWS] })).toEqual([REVIEWS]);
  });

  it("starts afresh on another day or in another language, and for a new focus or test in what's produced", () => {
    const now = { day: DAY, language: 'th' as const, items: [WATCH, COUNTING] };
    const was = saved([chosen, write]);
    expect(carryOver(undefined, now)).toEqual(now.items);
    expect(carryOver({ ...was, day: '2026-12-24' }, now)).toEqual(now.items);
    expect(carryOver({ ...was, language: 'pl' }, now)).toEqual(now.items);
    expect(carryOver(was, { ...now, focus: 'endings' })).toEqual([chosen, COUNTING]);
    expect(carryOver(was, { ...now, test: '2026-12-21' })).toEqual([chosen, COUNTING]);
  });
});
