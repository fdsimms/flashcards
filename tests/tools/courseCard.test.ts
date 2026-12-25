import { describe, expect, it } from 'vitest';
import type { AudioLesson } from '../../src/reader/api';
import {
  checkCourseRow, courseRows, courseSummary, courseTitle, courseToolButtons, lessonPhrases, lessonRow, lessonToHear, planUnit, unitLesson, unitPlace, unitRow, wordsStudied, wordsToAdd,
} from '../../src/tools/courseCard';
import { COURSES, courseProgress, type CourseProgress, type UnitProgress } from '../../src/tools/courses';
import { recordPart, type UnitCheckRecord } from '../../src/tools/unitCheck';

describe("Today's course card", () => {
  const p = courseProgress('pl', 'Polski', [], [], new Set())!;
  /** How many words Unit 1 has, which changes when the course's words are moved. */
  const all = p.units[0].words.length;

  it('lists the words, the grammar, the frames and the scene, saying what each is waiting on', () => {
    const cafe = courseRows(p.units[2]);
    expect(cafe.map((r) => r.title)).toEqual(['Words', 'Grammar: Accusative', 'Sentence: I want to ___.', 'Sentence: I can ___.', "Sentence: I'd like ___ too.", 'Situations']);
    const hello = courseRows({ ...p.units[0], points: [{ point: 'pl.czy', state: 'waiting' }] });
    expect(hello[1]).toMatchObject({ title: 'Grammar: Questions with czy', detail: 'Starts in Review once its turn comes', done: false, missing: false });
    expect(courseRows(p.units[0])[1]).toMatchObject({ detail: 'Not in your deck. Add it in Skill cards.', missing: true });
    expect(hello[0]).toMatchObject({ detail: `0 of ${all} studied`, missing: true });
    expect(hello[0].note).toBe(`0 of ${all} learned`);
    expect(hello.at(-1)).toMatchObject({ kind: 'scene', detail: 'Meeting someone for the first time', note: "Opens once this unit's words and grammar are in Review", locked: true });
    expect(wordsToAdd(p.units[0])).toBe(all);
  });

  it("draws each row's circle from how much of it has been reviewed, and locks a card still waiting", () => {
    const u = p.units[0];
    const rows = (state: 'none' | 'waiting' | 'new' | 'learning' | 'settled') => courseRows({ ...u, points: [{ point: 'pl.czy', state }] })[1];
    expect(['none', 'waiting', 'new', 'learning', 'settled'].map((s) => rows(s as never).fill)).toEqual(['empty', 'empty', 'empty', 'partial', 'full']);
    expect(rows('waiting').locked).toBe(true);
    expect(rows('new').locked).toBe(false);
    expect(courseRows({ ...u, started: 0 })[0].fill).toBe('empty');
    expect(courseRows({ ...u, started: 3 })[0].fill).toBe('partial');
    expect(courseRows({ ...u, started: all, settled: all })[0].fill).toBe('full');
  });

  it('says how many of a unit\'s words are studied', () => {
    expect(wordsStudied(p.units[0])).toBe(`0 of ${all}`);
    expect(wordsStudied({ ...p.units[0], started: 5 })).toBe(`5 of ${all}`);
  });

  it('names the unit under way and its place, and says when there is none left', () => {
    expect(unitPlace(p, 0)).toBe('Unit 1 of 24');
    expect(courseTitle({ ...p, current: 2 })).toBe('Unit 3: At a café');
    expect(courseTitle({ ...p, current: undefined })).toBe("You've started every unit");
    expect(courseTitle({ ...p, units: p.units.map((u) => ({ ...u, done: true })), current: undefined })).toBe('Every unit is done');
  });

  it('says to start a stopped card again, from its row', () => {
    const [, czy] = courseRows({ ...p.units[0], points: [{ point: 'pl.czy', state: 'stopped' }] });
    expect(czy).toMatchObject({ detail: 'Stopped. Start it again in Skill cards.', fill: 'empty', locked: false, missing: true });
  });

  it("follows the unit's audio lesson from asking for it to played through", () => {
    const hello = { ...p.units[0], started: all, points: [], frames: [] };
    const lesson = (over: Partial<AudioLesson>) => ({ id: 1, scene: hello.unit.scene, state: 'ready', ...over }) as AudioLesson;
    expect(lessonRow(hello, null)).toMatchObject({ detail: 'Uses your server. Turn it on in Settings, Reading and listening, Server.', done: false });
    expect(lessonRow(hello, undefined).detail).toBe('Looking for it');
    expect(lessonRow(hello, [lesson({ scene: 'Somewhere else' })]).detail).toBe("Tap to make a lesson from this unit's words");
    expect(lessonRow(hello, [lesson({ state: 'making' })]).detail).toBe('Making your lesson. This can take a few minutes.');
    expect(lessonRow(hello, [], true)).toMatchObject({ detail: 'Making your lesson. This can take a few minutes.', busy: true });
    expect(lessonRow(hello, [lesson({ state: 'failed' })]).detail).toBe("Couldn't be made. Tap to try again.");
    expect(lessonRow(hello, [lesson({})])).toMatchObject({ detail: 'Ready. Tap to listen.', done: false });
    expect(lessonRow(hello, [lesson({ heard: true })])).toMatchObject({ detail: 'Done', done: true });
    // Newest first, as the server lists them: the newest for the scene is the unit's.
    expect(unitLesson(hello, [lesson({ id: 2, state: 'making' }), lesson({ id: 1 })])?.id).toBe(2);
  });

  it("holds the lesson and the scene back until the unit's words and grammar are in Review, like its check", () => {
    const early = p.units[0];
    const lesson = { id: 1, scene: early.unit.scene, state: 'ready' } as AudioLesson;
    expect(lessonRow(early, [])).toMatchObject({ locked: true, detail: "Opens once this unit's words and grammar are in Review" });
    expect(lessonRow(early, [{ ...lesson, state: 'failed' }]).locked).toBe(true);
    // A lesson already made stays playable.
    expect(lessonRow(early, [lesson])).toMatchObject({ locked: false, detail: 'Ready. Tap to listen.' });
    const ready = { ...early, started: all, points: [], frames: [] };
    expect(lessonRow(ready, []).locked).toBe(false);
    expect(courseRows(ready).at(-1)).toMatchObject({ kind: 'scene', locked: false });
    expect(courseRows(ready).at(-1)?.note).toBeUndefined();
  });

  it("makes the lesson from the unit's words being studied first, at most fifteen", () => {
    const words = Array.from({ length: 20 }, (_, i) => ({ word: `w${i}`, meaning: `m${i}`, noteIds: i < 18 ? [`n${i}`] : [], started: i >= 10, settled: false }));
    const phrases = lessonPhrases({ ...p.units[0], words } as UnitProgress);
    expect(phrases).toHaveLength(15);
    expect(phrases.slice(0, 8).map((x) => x.text)).toEqual(['w10', 'w11', 'w12', 'w13', 'w14', 'w15', 'w16', 'w17']);
    expect(phrases[8]).toEqual({ text: 'w0', english: 'm0' });
  });

  it('shows the check row as the check says it', () => {
    expect(checkCourseRow({ detail: 'About 5 minutes', open: true, done: false, missed: false })).toEqual({ id: 'check', kind: 'check', title: 'Unit check', detail: 'About 5 minutes', done: false, fill: 'empty', locked: false, missing: false });
  });

  it("opens each of a unit's tools in the course's language, on the mode or sounds it names", () => {
    const thai = COURSES.th!;
    expect(courseToolButtons('th', thai[3], true)).toEqual([
      { label: 'Numbers', params: { id: 'numbers', language: 'th' } },
      { label: 'Counting money', params: { id: 'money', language: 'th' } },
      { label: 'Counting things', params: { id: 'counting', language: 'th' } },
    ]);
    expect(courseToolButtons('th', thai[2], true)).toEqual([
      { label: 'Reading the script: Vowels', params: { id: 'script', language: 'th', mode: 'vowels' } },
      { label: 'Hearing sounds: Vowel length', params: { id: 'hearing', language: 'th', group: 'vowels' } },
    ]);
  });

  it('leaves out Journal and Sentences while Read & Listen is off, and a tool the language lacks', () => {
    const routine = COURSES.pl!.find((u) => u.id === 'pl-routine')!;
    expect(courseToolButtons('pl', routine, true).map((b) => b.label)).toEqual(['Telling the time', 'Journal']);
    expect(courseToolButtons('pl', routine, false).map((b) => b.label)).toEqual(['Telling the time']);
    expect(courseToolButtons('pl', { ...routine, tools: [{ tool: 'script', mode: 'tone' }] }, true)).toEqual([]);
  });
});

describe('units the course has moved on from', () => {
  const p = courseProgress('pl', 'Polski', [], [], new Set())!;
  const met = (u: UnitProgress): UnitProgress => ({ ...u, inDeck: u.words.length, started: u.words.length, points: [], frames: [] });
  /** Unit 1 learned, Units 2 and 3 met, Unit 4 under way with 5 words studied. */
  const at: CourseProgress = {
    ...p, current: 3,
    units: p.units.map((u, i) => (i === 0 ? { ...met(u), done: true } : i < 3 ? met(u) : i === 3 ? { ...u, inDeck: u.words.length - 1, started: 5 } : u)),
  };
  const lesson = (i: number, over: Partial<AudioLesson> = {}) => ({ id: i, scene: p.units[i].unit.scene, state: 'ready', ...over }) as AudioLesson;
  const passed = (...units: number[]): UnitCheckRecord[] =>
    units.reduce((r, i) => (['listen', 'say', 'read'] as const).reduce((q, part) => recordPart(q, 'pl', p.units[i].unit.id, part, 3, 3, 1), r), [] as UnitCheckRecord[]);

  it('keep their audio lesson on offer, oldest first, but not one already learned', () => {
    expect(lessonToHear(at, [])).toBe(1);
    expect(lessonToHear(at, [lesson(1, { heard: true })])).toBe(2);
    expect(lessonToHear(at, [lesson(1, { heard: true }), lesson(2, { heard: true })])).toBeUndefined();
    expect([lessonToHear(at, null), lessonToHear(at, undefined)]).toEqual([undefined, undefined]);
  });

  it("give Today's plan its unit until their lessons are heard, then the one under way does", () => {
    expect(planUnit(at, [])?.unit.id).toBe('pl-family');
    expect(planUnit(at, [lesson(1, { heard: true }), lesson(2, { heard: true })])?.unit.id).toBe(p.units[3].unit.id);
    // Without Read & Listen, or with its server out of reach, nothing says which are heard.
    expect(planUnit(at, null)?.unit.id).toBe(p.units[3].unit.id);
    expect(planUnit({ ...at, current: undefined }, null)).toBeUndefined();
  });

  it('get a line each on Today for the first lesson and the first check waiting, after the words to add', () => {
    expect(courseSummary(p, [], [])).toEqual([`${p.units[0].words.length} words to add`]);
    expect(courseSummary(at, passed(0), [])).toEqual(['1 word to add', "Unit 2's audio lesson can be made", 'Unit 2 check is ready']);
    expect(courseSummary(at, passed(0, 1), [lesson(1)])).toEqual(['1 word to add', "Unit 2's audio lesson is ready", 'Unit 3 check is ready']);
    expect(courseSummary(at, passed(0, 1, 2), [lesson(1, { state: 'making' })])).toEqual(['1 word to add']);
    expect(courseSummary({ ...at, current: undefined }, passed(0, 1), null)).toEqual(['Unit 3 check is ready']);
  });

  it('are listed with every other unit, saying where each stands', () => {
    const row = (i: number, records: UnitCheckRecord[] = [], lessons: AudioLesson[] | null = []) => unitRow(at, i, records, lessons);
    expect(row(0, passed(0), [lesson(0, { heard: true })])).toEqual({ title: 'Unit 1: Hello', fill: 'full', lines: ['Check passed'] });
    expect(row(0, passed(0))).toMatchObject({ fill: 'full', lines: ['Check passed', 'Audio lesson can be made'] });
    expect(row(1, [], [lesson(1)])).toEqual({ title: 'Unit 2: Family', fill: 'partial', lines: ['Audio lesson is ready', 'Unit check is ready'] });
    expect(row(1, recordPart([], 'pl', 'pl-family', 'say', 1, 3, 5), null).lines).toEqual(['Speaking to take again']);
    expect(row(3)).toMatchObject({ fill: 'partial', lines: ['Learning now', `5 of ${p.units[3].words.length} words studied`] });
    expect([row(4), row(5)].map((r) => [r.fill, r.lines])).toEqual([['empty', ['Next']], ['empty', []]]);
    // Before anything is studied, the first unit is next.
    expect(unitRow(p, 0, [], []).lines).toEqual(['Next']);
  });
});
