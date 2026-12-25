import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PLAN_PREFS, EMPTY_PLAN_STATE, FOCUS_REF, TALK_REF, checkRef, dayNumberOf, easyTextInput, easyTextItem, newWordsDone, parseCheckRef, parseUnitRef, unitRef, outcomeOf, parsePlanPrefs, parsePlanState, pickLanguage, planDay, plannedMinutes, recordDay, recordPlanDone, weekDots, withDone,
  type PlanOffer, type PlanPrefs,
} from '../../src/tools/plan';
import { CHECK_PARTS } from '../../src/tools/unitCheck';

const prefs = (over: Partial<PlanPrefs> = {}): PlanPrefs => ({ ...DEFAULT_PLAN_PREFS, ...over });
const OFFER: PlanOffer = {
  due: 64, fresh: 10, secondsPerReview: 8, secondsPerNew: 20,
  read: { id: 5, title: 'Na targu', minutes: 6, coverage: 0.94 },
  watch: { id: 7, title: 'W kawiarni', minutes: 12, what: 'podcast' },
  listen: { words: 30, minutes: 9 },
  drill: { tool: 'cases', title: 'Which case', missed: true },
  speak: true, write: true,
};

describe("Today's plan", () => {
  it('plans reviews first, then new words, one thing to take in and one to produce', () => {
    const items = planDay(prefs(), OFFER, 0);
    expect(items.map((i) => [i.kind, i.minutes])).toEqual([['reviews', 9], ['new', 4], ['read', 6], ['drill', 3]]);
    expect(items[0].detail).toBe('64 cards');
    expect(items[3]).toMatchObject({ title: 'Practice: Which case', detail: 'You missed some lately', ref: 'cases' });
  });

  it('says which text, video or episode each item opens', () => {
    const takeIn = (day: number) => planDay(prefs(), { ...OFFER, due: 0, fresh: 0 }, day)[0];
    expect(takeIn(0)).toEqual({ kind: 'read', title: 'Read: Na targu', detail: "A text you'd understand 94% of", minutes: 6, ref: '5' });
    expect(takeIn(1)).toEqual({ kind: 'watch', title: 'Listen: W kawiarni', detail: 'A podcast on Listen', minutes: 12, ref: '7' });
  });

  it('is reviews alone when they fill the time, and new words wait', () => {
    expect(planDay(prefs({ minutes: 15 }), { ...OFFER, due: 200 }, 0).map((i) => i.kind)).toEqual(['reviews']);
    const tight = planDay(prefs({ minutes: 15 }), { ...OFFER, due: 90 }, 0);
    expect(tight[1]).toMatchObject({ kind: 'new', detail: '9 of 10 left today' });
  });

  it("names the course's unit, with how many of today's new cards are its words", () => {
    const tight = (words: number) => planDay(prefs({ minutes: 15 }), { ...OFFER, due: 90, course: { unit: 3, words } }, 0)[1];
    expect(tight(12)).toMatchObject({ kind: 'new', detail: '9 from Unit 3' });
    expect(tight(10).detail).toBe('9 from Unit 3');
    // One of today's ten is something else, and any of them may be among the nine.
    expect(tight(9).detail).toBe('9 of 10 left today');
    expect(tight(4).detail).toBe('9 of 10 left today');
    const roomy = (words: number) => planDay(prefs(), { ...OFFER, course: { unit: 3, words } }, 0)[1].detail;
    expect([roomy(10), roomy(6), roomy(0)]).toEqual(['10 from Unit 3', '6 of 10 from Unit 3', '10 words']);
  });

  it("takes turns day by day with what's on offer and turned on", () => {
    const takeIn = (day: number, p = prefs()) => planDay(p, { ...OFFER, due: 0, fresh: 0 }, day).find((i) => ['read', 'watch', 'listen'].includes(i.kind))?.kind;
    expect([0, 1, 2, 3].map((d) => takeIn(d))).toEqual(['read', 'watch', 'listen', 'read']);
    expect(takeIn(0, prefs({ kinds: { ...DEFAULT_PLAN_PREFS.kinds, read: false } }))).toBe('watch');
    const produce = (day: number) => planDay(prefs(), { ...OFFER, due: 0, fresh: 0, drill: { tool: 'counting', title: 'Counting', missed: false } }, day).at(-1)?.kind;
    expect([0, 1, 2].map(produce)).toEqual(['drill', 'speak', 'write']);
    // Speaking alternates between a scene and Just talk each time it comes round.
    const speak = (day: number) => planDay(prefs(), { ...OFFER, due: 0, fresh: 0, drill: { tool: 'counting', title: 'Counting', missed: false } }, day).at(-1)?.title;
    expect([1, 4, 7].map(speak)).toEqual(['Speak: Situations', 'Speak: Just talk', 'Speak: Situations']);
    // Nothing on offer for a kind: it isn't planned.
    expect(planDay(prefs(), { due: 0, fresh: 0, secondsPerReview: 8, secondsPerNew: 20 }, 0)).toEqual([]);
    expect(planDay(prefs(), { due: 0, fresh: 0, secondsPerReview: 8, secondsPerNew: 20, watch: OFFER.watch }, 0)[0].title).toBe('Listen: W kawiarni');
  });

  it('gives the One-minute talk a turn of speaking, and puts one under way ahead of what can wait', () => {
    const talk = { title: 'Your weekend', detail: 'One-minute talk, day 1 of 3', waiting: false };
    const drill = { tool: 'counting', title: 'Counting', missed: false };
    const last = (day: number, more: Partial<PlanOffer>, p = prefs()) => planDay(p, { ...OFFER, due: 0, fresh: 0, drill, talk, ...more }, day).at(-1);
    expect([1, 4, 7, 10].map((day) => last(day, {})?.title)).toEqual(['Speak: Situations', 'Speak: Just talk', 'Speak: Your weekend', 'Speak: Situations']);
    expect(last(7, {})).toEqual({ kind: 'speak', title: 'Speak: Your weekend', detail: 'One-minute talk, day 1 of 3', minutes: 5, ref: TALK_REF });
    // Its second and third day come up whatever the day's turn is, before a missed drill and the week's focus.
    const second = { talk: { ...talk, waiting: true }, drill: { ...drill, missed: true }, focus: { label: 'Endings' } };
    expect([0, 1, 2].map((day) => last(day, second)?.ref)).toEqual([TALK_REF, TALK_REF, TALK_REF]);
    // A test this week and a missed part of a unit check still come first, and Speak turned off leaves it out.
    expect(last(0, { ...second, test: { questions: 10, minutes: 5 } })?.kind).toBe('test');
    expect(last(0, { ...second, check: { unit: 1, unitId: 'pl-hello', part: CHECK_PARTS[0] } })?.kind).toBe('drill');
    expect(last(0, second, prefs({ kinds: { ...DEFAULT_PLAN_PREFS.kinds, speak: false } }))?.title).toBe('Focus: Endings');
  });

  it('brings an easy text to listen to in its turn, once one is waiting', () => {
    const ear = { id: 41, title: 'At the papaya salad stall', minutes: 4 };
    const quiet = { ...OFFER, due: 0, fresh: 0 };
    const kinds = (offer: PlanOffer, p = prefs()) => [0, 1, 2, 3].map((d) => planDay(p, offer, d)[0].kind);
    expect(kinds({ ...quiet, ear })).toEqual(['read', 'ear', 'watch', 'listen']);
    expect(kinds(quiet)).toEqual(['read', 'watch', 'listen', 'read']);
    expect(kinds({ ...quiet, ear }, prefs({ kinds: { ...DEFAULT_PLAN_PREFS.kinds, ear: false } }))).toEqual(['read', 'watch', 'listen', 'read']);
    expect(planDay(prefs(), { ...quiet, ear }, 1)[0]).toEqual({ kind: 'ear', title: 'Listen: At the papaya salad stall', detail: 'An easy text, by ear first', minutes: 4, ref: '41' });
    // On for plans saved before it, and kept with the day's plan.
    expect(parsePlanPrefs(JSON.stringify({ kinds: { read: false } })).kinds).toMatchObject({ read: false, ear: true });
    const item = planDay(prefs(), { ...quiet, ear }, 1)[0];
    expect(parsePlanState(JSON.stringify({ saved: { day: '2026-12-20', language: 'th', minutes: 30, items: [item] } })).saved?.items).toEqual([item]);
    expect(recordPlanDone(EMPTY_PLAN_STATE, 'ear', 'th', 5).done).toEqual({ 'ear|th': 5 });
  });

  it("gives the week's focus the drill's place every day, unless drills are turned off", () => {
    const focus = { ...OFFER, due: 0, fresh: 0, focus: { label: 'Endings' } };
    for (const day of [0, 1, 2]) expect(planDay(prefs(), focus, day).at(-1)).toEqual({ kind: 'drill', title: 'Focus: Endings', detail: "This week's focus", minutes: 3, ref: FOCUS_REF });
    expect(planDay(prefs({ kinds: { ...DEFAULT_PLAN_PREFS.kinds, drill: false } }), focus, 1).at(-1)?.kind).toBe('write');
    // Kept with the day's plan, so choosing a focus makes the day's plan again.
    const kept = parsePlanState(JSON.stringify({ saved: { day: '2026-11-30', language: 'pl', minutes: 20, focus: 'endings', items: [] } }));
    expect(kept.saved?.focus).toBe('endings');
  });

  it("gives a unit check's missed part the drill's place, ahead of the week's focus", () => {
    const missed = { ...OFFER, due: 0, fresh: 0, focus: { label: 'Endings' }, check: { unit: 3, unitId: 'pl-cafe', part: 'say' as const } };
    expect(planDay(prefs(), missed, 1).at(-1)).toEqual({ kind: 'drill', title: 'Unit 3 check: Speaking', detail: 'The part you missed, taken again', minutes: 3, ref: 'check:pl-cafe:say' });
    expect(planDay(prefs({ kinds: { ...DEFAULT_PLAN_PREFS.kinds, drill: false } }), missed, 1).at(-1)?.kind).toBe('write');
    expect(parseCheckRef(checkRef('pl-cafe', 'read'))).toEqual({ unitId: 'pl-cafe', part: 'read' });
    expect(parseCheckRef(FOCUS_REF)).toBeUndefined();
    expect(parseCheckRef('check:pl-cafe:sing')).toBeUndefined();
  });

  it("takes Read and Speak from the language's course, and nothing else", () => {
    const unit = { number: 3, id: 'pl-cafe', scene: 'Ordering coffee and cake at a café' };
    const scene = { id: 'pl-family', scene: 'Showing a friend a family photo' };
    const episode = { id: 40, title: 'Na peronie', minutes: 6, coverage: 0.93, episode: 21, series: 'Miłość w Krakowie' };
    const course = { ...OFFER, due: 0, fresh: 0, drill: { tool: 'counting', title: 'Counting', missed: false }, unit, scene };
    const takeIn = (day: number, offer: PlanOffer = course) => planDay(prefs(), offer, day).find((i) => ['read', 'watch', 'listen'].includes(i.kind));
    expect(takeIn(0)).toEqual({ kind: 'read', title: 'Read: Ordering coffee and cake at a café', detail: "A text with Unit 3's words", minutes: 5, ref: 'unit:pl-cafe' });
    expect(takeIn(1)?.title).toBe('Listen: W kawiarni');
    // The unit's audio lesson is never the plan's: Listen is Your words, course or not.
    expect(takeIn(2)?.title).toBe('Listen: Your words');
    // The story's next episode comes before a text on the unit's scene and the shelf's.
    expect(takeIn(0, { ...course, episode })).toEqual({ kind: 'read', title: 'Read: Na peronie', detail: 'Episode 21 of Miłość w Krakowie', minutes: 6, ref: '40' });
    expect(takeIn(0, { ...course, unit: undefined })?.title).toBe('Read: Na targu');
    // A unit's text is on offer with nothing on the shelf.
    expect(takeIn(0, { due: 0, fresh: 0, secondsPerReview: 8, secondsPerNew: 20, unit })?.kind).toBe('read');
    // Speaking: the course's scene when a scene's turn comes, Just talk otherwise, and a plain scene before a unit is finished.
    const speak = (day: number, offer: PlanOffer = course) => planDay(prefs(), offer, day).at(-1);
    expect(speak(1)).toEqual({ kind: 'speak', title: 'Speak: Situations', detail: 'Showing a friend a family photo', minutes: 8, ref: 'unit:pl-family' });
    expect(speak(1, { ...course, scene: undefined })).toEqual({ kind: 'speak', title: 'Speak: Situations', detail: 'A short conversation, then what to fix', minutes: 8 });
    expect(speak(4)?.title).toBe('Speak: Just talk');
    expect(parseUnitRef(unitRef('pl-cafe'))).toBe('pl-cafe');
    expect(parseUnitRef('unit:')).toBeUndefined();
    expect(parseUnitRef(FOCUS_REF)).toBeUndefined();
  });

  it('picks the chosen language, else the one with the most to do', () => {
    const languages = [{ language: 'th' as const, due: 10, fresh: 5 }, { language: 'pl' as const, due: 40, fresh: 0 }];
    expect(pickLanguage(prefs(), languages, null)).toBe('pl');
    expect(pickLanguage(prefs({ language: 'th' }), languages, null)).toBe('th');
    expect(pickLanguage(prefs({ language: 'ja' }), languages, null)).toBe('pl');
    expect(pickLanguage(prefs(), [], null)).toBeNull();
  });

  it("keeps the day's language once its plan is made, however the due counts change", () => {
    const languages = [{ language: 'th' as const, due: 29, fresh: 0 }, { language: 'pl' as const, due: 30, fresh: 0 }];
    expect(pickLanguage(prefs(), languages, 'th')).toBe('th');
    // One chosen in Settings, or a language no longer being learned, still changes it.
    expect(pickLanguage(prefs({ language: 'pl' }), languages, 'th')).toBe('pl');
    expect(pickLanguage(prefs(), languages, 'de')).toBe('pl');
  });

  it('marks what is done, and the day as all or part done', () => {
    const items = planDay(prefs(), OFFER, 0);
    const { items: marked, doneMinutes } = withDone(items, (k) => k === 'reviews' || k === 'new');
    expect(doneMinutes).toBe(13);
    expect(outcomeOf(marked)).toBe('part');
    expect(outcomeOf(marked.map((i) => ({ ...i, done: true })))).toBe('all');
    expect(outcomeOf(items)).toBeNull();
  });

  it("leaves what's skipped out of the day's minutes and its outcome, until it's done after all", () => {
    const [reviews, fresh, read, drill] = planDay(prefs(), OFFER, 0);
    const items = [reviews, fresh, { ...read, skipped: true }, drill];
    expect(plannedMinutes(items)).toBe(16);
    const most = withDone(items, (k) => k !== 'read').items;
    expect(most[2]).toMatchObject({ skipped: true, done: false });
    expect(outcomeOf(most)).toBe('all');
    expect(outcomeOf(withDone(items, (k) => k === 'new').items)).toBe('part');
    // Skipping everything isn't a day done.
    expect(outcomeOf(items.map((i) => ({ ...i, skipped: true })))).toBeNull();
    const all = withDone(items, () => true);
    expect(all.items[2]).not.toHaveProperty('skipped');
    expect([all.doneMinutes, plannedMinutes(all.items)]).toEqual([22, 22]);
  });

  it('keeps a fortnight of days, and what was done, readably', () => {
    let state = EMPTY_PLAN_STATE;
    for (let d = 1; d <= 20; d++) state = recordDay(state, `2026-11-${String(d).padStart(2, '0')}`, d % 2 ? 'all' : 'part');
    expect(Object.keys(state.days)).toHaveLength(14);
    state = recordDay(state, '2026-11-20', null);
    expect(state.days['2026-11-20']).toBeUndefined();
    state = recordPlanDone(state, 'speak', 'pl', 99);
    const saved = { day: '2026-11-28', language: 'pl', minutes: 30, items: [{ kind: 'reviews', title: 'Reviews', detail: '3 cards', minutes: 1 }, { kind: 'bogus' }] };
    const back = parsePlanState(JSON.stringify({ ...state, saved }));
    expect(back.done).toEqual({ 'speak|pl': 99 });
    expect(back.saved?.items).toEqual([{ kind: 'reviews', title: 'Reviews', detail: '3 cards', minutes: 1 }]);
    // What was swapped in or skipped, and a video with no text yet, are kept with the day's plan. A video that can't be read is left out.
    const video = { id: 'vid', title: 'Is it poisonous?', channel: 'Thai Street', list: 'PL1' };
    const swapped = [{ kind: 'watch', title: 'Watch: Is it poisonous?', detail: 'Video 2 of 9 in Beginner', minutes: 12, video, chosen: 77 }, { kind: 'drill', title: 'Practice: Counting', detail: '', minutes: 3, ref: 'counting', skipped: true }];
    const kept = (items: unknown[]) => parsePlanState(JSON.stringify({ saved: { ...saved, items } })).saved?.items;
    expect(kept(swapped)).toEqual(swapped);
    expect(kept([{ ...swapped[0], video: { id: 7 } }])?.[0]).not.toHaveProperty('video');
    expect(parsePlanState('nope')).toEqual(EMPTY_PLAN_STATE);
    expect(parsePlanPrefs(JSON.stringify({ minutes: 45, language: 'pl', kinds: { speak: false } }))).toEqual({ ...DEFAULT_PLAN_PREFS, minutes: 45, language: 'pl', kinds: { ...DEFAULT_PLAN_PREFS.kinds, speak: false } });
    expect(parsePlanPrefs(JSON.stringify({ minutes: 7 })).minutes).toBe(30);
  });

  it("shows the week's last seven study days, and counts days across a change of clocks", () => {
    const dots = weekDots({ ...EMPTY_PLAN_STATE, days: { '2026-11-27': 'all', '2026-11-25': 'part' } }, '2026-11-28');
    expect(dots.map((d) => d.letter).join('')).toBe('SMTWTFS');
    expect(dots.map((d) => d.outcome)).toEqual([null, null, null, 'part', null, 'all', null]);
    expect(dayNumberOf('2026-03-30') - dayNumberOf('2026-03-28')).toBe(2);
  });
});

describe("the day's room", () => {
  const minutes = (offer: PlanOffer, day = 0) => planDay(prefs(), offer, day).map((i) => [i.kind, i.minutes]);

  it("times reviews at the learner's own pace, which can leave room for the rest", () => {
    const busy = { ...OFFER, due: 184, fresh: 17 };
    expect(minutes(busy)).toEqual([['reviews', 25], ['new', 5]]);
    expect(minutes({ ...busy, secondsPerReview: 6 })).toEqual([['reviews', 19], ['new', 6], ['read', 6]]);
  });

  it("times new words at the learner's own pace, but not a grammar point's card", () => {
    const room = { ...OFFER, due: 100, secondsPerReview: 6, fresh: 87 };
    const words = (over: Partial<PlanOffer>) => planDay(prefs(), { ...room, ...over }, 0)[1].detail;
    expect(words({ secondsPerNew: 30 })).toBe('30 of 87 left today');
    expect(words({ secondsPerNew: 15 })).toBe('60 of 87 left today');
    expect(words({ secondsPerNew: 30, lessons: 2 })).toBe('24 of 87 left today');
  });

  it('saves room for something to take in before counting new words, however many wait', () => {
    // 20 minutes left after reviews: five are saved, so 87 waiting words get fifteen of them.
    const backlog = { ...OFFER, due: 100, secondsPerReview: 6, fresh: 87 };
    expect(planDay(prefs(), backlog, 0).map((i) => [i.kind, i.detail])).toEqual([
      ['reviews', '100 cards'], ['new', '45 of 87 left today'], ['read', "A text you'd understand 94% of"],
    ]);
    // A short text saves only what it takes, and an episode longer than the room saved runs over as it always has.
    expect(minutes({ ...backlog, read: { id: 6, title: 'Krótko', minutes: 2, coverage: 0.9 } })).toEqual([['reviews', 10], ['new', 18], ['read', 2]]);
    expect(minutes(backlog, 1)).toEqual([['reviews', 10], ['new', 15], ['watch', 12]]);
    // Nothing to take in: new words get all of it, as they do when what's left is too little to share.
    expect(minutes({ due: 100, secondsPerReview: 6, secondsPerNew: 20, fresh: 87 })).toEqual([['reviews', 10], ['new', 20]]);
    expect(minutes({ ...backlog, due: 220 })).toEqual([['reviews', 22], ['new', 8]]);
  });

  it('counts new words as done once the ones it asked for are, not every one left today', () => {
    const item = planDay(prefs(), { ...OFFER, due: 100, secondsPerReview: 6, fresh: 87 }, 0)[1];
    expect(item.leaves).toBe(42);
    expect([87, 43, 42, 0].map((fresh) => newWordsDone(item, fresh))).toEqual([false, false, true, true]);
    // All of them planned, or a plan kept from before: done when none are left.
    const all = planDay(prefs(), OFFER, 0)[1];
    expect(all).not.toHaveProperty('leaves');
    expect([1, 0].map((fresh) => newWordsDone(all, fresh))).toEqual([false, true]);
    const kept = parsePlanState(JSON.stringify({ saved: { day: '2026-12-22', language: 'th', minutes: 30, items: [item] } }));
    expect(kept.saved?.items).toEqual([item]);
  });
});

describe("a cram's step", () => {
  const cram = { id: 'thanksgiving-2026-11-29', name: 'Thanksgiving' };

  it("puts a running cram's step right after reviews, opening the cram", () => {
    const items = planDay(prefs(), { ...OFFER, cram }, 0);
    expect(items.map((i) => i.kind).slice(0, 2)).toEqual(['reviews', 'cram']);
    expect(items[1]).toMatchObject({ title: 'Cram: Thanksgiving', ref: cram.id });
  });

  it('keeps the cram when reviews fill the time, and leaves it out when turned off', () => {
    expect(planDay(prefs({ minutes: 15 }), { ...OFFER, due: 500, cram }, 0).map((i) => i.kind)).toEqual(['reviews', 'cram']);
    const off = prefs({ kinds: { ...DEFAULT_PLAN_PREFS.kinds, cram: false } });
    expect(planDay(off, { ...OFFER, cram }, 0).some((i) => i.kind === 'cram')).toBe(false);
  });

  it('reads settings saved before the cram was a kind as on, and drops a kind the plan no longer has', () => {
    const kinds = parsePlanPrefs(JSON.stringify({ on: true, kinds: { read: false, grammar: false } })).kinds;
    expect(kinds).toMatchObject({ read: false, cram: true });
    expect(kinds).not.toHaveProperty('grammar');
  });
});

describe("a new grammar point's card in the day's time", () => {
  it('takes two minutes of it, so fewer new cards fit', () => {
    // 15 minutes and nothing else to do: 45 new words, or one lesson and 39 words, or two and 33.
    const only = (lessons?: number) => planDay(prefs({ minutes: 15, kinds: { ...DEFAULT_PLAN_PREFS.kinds, read: false, watch: false, listen: false, drill: false, speak: false, write: false } }), { ...OFFER, due: 0, fresh: 60, ...(lessons === undefined ? {} : { lessons }) }, 0).find((i) => i.kind === 'new');
    expect(only()).toMatchObject({ detail: '45 of 60 left today', minutes: 15 });
    expect(only(1)).toMatchObject({ detail: '40 of 60 left today', minutes: 15 });
    expect(only(2)).toMatchObject({ detail: '35 of 60 left today', minutes: 15 });
    // More lessons than new cards counts only the new cards there are.
    expect(planDay(prefs(), { ...OFFER, due: 0, fresh: 1, lessons: 3 }, 0).find((i) => i.kind === 'new')).toMatchObject({ detail: '1 word', minutes: 2 });
  });
});

describe('the easy text of a language being maintained', () => {
  const text = { day: '2026-12-22', language: 'pl' as const, id: 41, title: 'Na dworcu', minutes: 4 };

  it('is kept for the day it was brought on, apart from the plan, and names its language', () => {
    const state = parsePlanState(JSON.stringify({ ...EMPTY_PLAN_STATE, easy: text }));
    expect(state.easy).toEqual(text);
    for (const bad of [{ ...text, language: 'xx' }, { ...text, id: '41' }, 'pl']) expect(parsePlanState(JSON.stringify({ easy: bad }))).not.toHaveProperty('easy');
    const skipped = { ...text, skipped: true };
    expect(parsePlanState(JSON.stringify({ easy: skipped })).easy).toEqual(skipped);
    expect(easyTextItem(skipped, 'Polish').skipped).toBe(true);
    expect(easyTextItem(text, 'Polish')).toEqual({ kind: 'ear', title: 'Listen: Na dworcu', detail: 'An easy text in Polish, by ear first', minutes: 4, ref: '41', language: 'pl' });
  });

  it('goes by when one was last heard in that language and the words its largest deck has studied', () => {
    const totals = (learning: number, mature: number) => ({ learning: { notes: learning }, young: { notes: 0 }, mature: { notes: mature } }) as never;
    const state = recordPlanDone(EMPTY_PLAN_STATE, 'ear', 'pl', new Date(2026, 11, 22, 2).getTime());
    const input = easyTextInput(new Map([['pl', '2026-12-01']]), state, [
      { deck: 'Polski', totals: totals(20, 80) }, { deck: 'Polski::Tier 1', totals: totals(20, 40) }, { deck: 'Deutsch', totals: totals(20, 79) }, { deck: 'Thai' },
    ], 4);
    // 2 AM on the 22nd is still the 21st's study day.
    expect(input.heard('pl')).toBe('2026-12-21');
    expect(input.heard('de')).toBeUndefined();
    expect((['pl', 'de', 'th'] as const).map((l) => input.enough(l))).toEqual([true, false, false]);
  });
});
