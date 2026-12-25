import { describe, expect, it } from 'vitest';
import type { ShelfStory, ShelfText } from '../../src/reader/api';
import { courseProgress, type CourseProgress } from '../../src/tools/courses';
import { recordPart, type CheckPart, type UnitCheckRecord } from '../../src/tools/unitCheck';
import { coverOf, episodeUnit, startedWords, unitLead, unitToSend, UNIT_WORDS_MAX, wantsUnitText } from '../../src/tools/unitStory';

const empty = courseProgress('pl', 'Polski', [], [], new Set())!;
/** Unit 1 done, Unit 2 (Family) under way with `started` of its words studied, its grammar in Review. */
const course = (started = 5): CourseProgress => ({
  ...empty, current: 1,
  units: empty.units.map((u, i) => (i === 0 ? { ...u, done: true }
    : i === 1 ? { ...u, started, points: [], frames: [], words: u.words.map((w, n) => ({ ...w, started: n < started })) } : u)),
});
const family = empty.units[1].unit;
const near = course(Math.ceil(family.words.length * 0.8));

const next = (over: Partial<ShelfText> = {}) => ({ id: 40, episode: 21, unit: family.id, ...over }) as ShelfText;
const story = (over: Partial<ShelfStory> = {}): ShelfStory => ({ id: 7, title: 'Miłość w Krakowie', about: '', read: 20, last_recap: '', next: next(), writing: false, failed: null, ...over });
const passed = (...parts: CheckPart[]): UnitCheckRecord[] => parts.reduce((r, part) => recordPart(r, 'pl', family.id, part, 3, 3, 1), [] as UnitCheckRecord[]);
const written = "Written with this unit's words";

describe('the unit under way, as the server is told it', () => {
  it('is its goal, its scene and the words being studied', () => {
    expect(unitToSend(course())).toEqual({ id: family.id, title: family.title, goal: family.goal, scene: family.scene, words: family.words.slice(0, 5).map(([w]) => w) });
  });

  it('is none before enough words are being studied, or with every unit started', () => {
    expect(unitToSend(course(2))).toBeNull();
    expect(unitToSend({ ...course(), current: undefined })).toBeNull();
  });

  it('holds no more words than the server takes', () => {
    const u = { ...empty.units[1], words: Array.from({ length: 140 }, (_, i) => ({ word: `w${i}`, meaning: '', noteIds: [], started: true, settled: false, waiting: false })) };
    expect(startedWords(u)).toHaveLength(UNIT_WORDS_MAX);
  });
});

describe("what a unit's page leads with", () => {
  const book = (episode: number) => ({ story: 7, name: 'Miłość w Krakowie', episode });

  it('is the episode written for it', () => {
    expect(unitLead(course(), 1, [], story())).toEqual({ book: book(21), read: false, line: written, button: { label: 'Read episode 21', opens: 'episode', text: 40 } });
    expect(episodeUnit(story())).toBe(family.id);
  });

  it('is the sentences to say once that is read, over the episode just finished', () => {
    const read = passed('listen', 'read');
    expect(unitLead(near, 1, read, story({ read: 21, next: next({ id: 41, episode: 22 }) }))).toEqual({ book: book(21), read: true, button: { label: 'Say the last 3 sentences', opens: 'say' } });
    // Without a server there is no cover, and the sentences can still be said.
    expect(unitLead(near, 1, read, undefined)).toEqual({ read: true, button: { label: 'Say the last 3 sentences', opens: 'say' } });
    // Too little of the unit is there to say sentences with, or they're said: the story goes on.
    expect(unitLead(course(), 1, read, story())).toMatchObject({ read: true, button: { label: 'Read episode 21' } });
    expect(unitLead(near, 1, passed('listen', 'read', 'say'), story())).toMatchObject({ read: true, button: { label: 'Read episode 21' } });
  });

  it('is an episode written before the unit too, with the one that will use its words', () => {
    const before = story({ next: next({ unit: '' }) });
    expect(unitLead(course(), 1, [], before)).toMatchObject({ line: "Episode 22 will be written with this unit's words", button: { label: 'Read episode 21' } });
    // Too few words to write with, or a server that doesn't know units: nothing is promised.
    expect(unitLead(course(2), 1, [], before)?.line).toBeUndefined();
    expect(unitLead(course(), 1, [], story({ next: next({ unit: undefined }) }))?.line).toBeUndefined();
  });

  it('says when the next episode is being written, or could not be', () => {
    expect(unitLead(course(), 1, [], story({ next: null, writing: true }))).toEqual({ book: book(21), read: false, line: 'Episode 21 is being written' });
    expect(unitLead(course(), 1, [], story({ next: null, failed: 'No key' }))).toMatchObject({ line: "Couldn't write episode 21", button: { opens: 'story' } });
    expect(unitLead(course(), 1, [], story({ next: null }))).toMatchObject({ button: { opens: 'story' } });
  });

  it('is a text on its scene in a language with no story', () => {
    expect(unitLead(course(), 1, [], null)).toEqual({ read: false, line: written, button: { label: "Read this unit's text", opens: 'text' } });
    expect(unitLead(course(2), 1, [], null)).toBeUndefined();
    expect(unitLead(course(), 1, passed('listen', 'read'), null)).toBeUndefined();
    expect(wantsUnitText(course().units[1], undefined, undefined)).toBe(false);
  });

  it('is nothing without a server, or on another unit with no episode of its own', () => {
    expect(unitLead(course(), 1, [], undefined)).toBeUndefined();
    expect(unitLead(course(), 2, [], story())).toBeUndefined();
    expect(unitLead(course(), 0, [], story())).toBeUndefined();
    // The course has moved on, and the episode written for the last unit still counts for it.
    expect(unitLead({ ...course(), current: 2 }, 1, [], story())).toMatchObject({ button: { label: 'Read episode 21' } });
  });
});

describe("the text that covers a unit check's Listening and Reading", () => {
  it('is named by which one it is', () => {
    expect(coverOf(course(), 1, [], story())).toBe('The episode');
    expect(coverOf(course(), 1, [], story({ next: next({ unit: '' }) }))).toBe('Episode 22');
    expect(coverOf(course(), 1, [], story({ next: null, writing: true }))).toBe('The next episode');
    expect(coverOf(course(), 1, [], null)).toBe("This unit's text");
  });

  it('is none when nothing is coming, or both are passed', () => {
    expect(coverOf(course(), 1, [], undefined)).toBeUndefined();
    expect(coverOf(course(2), 1, [], story({ next: next({ unit: '' }) }))).toBeUndefined();
    expect(coverOf(course(), 1, [], story({ next: next({ unit: undefined }) }))).toBeUndefined();
    expect(coverOf(course(), 3, [], story())).toBeUndefined();
    expect(coverOf(course(), 1, passed('listen', 'read'), story())).toBeUndefined();
  });
});
