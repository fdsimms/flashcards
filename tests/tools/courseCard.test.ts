import { describe, expect, it } from 'vitest';
import type { AudioLesson } from '../../src/reader/api';
import {
  checkCourseRow, courseSummary, courseTitle, courseToolButtons, grammarRow, grammarRows, lessonLine, lessonPhrases, planUnit, sceneUnit, unitLesson, unitPlace, unitRow, wordsRow, wordsStudied, wordsToAdd,
} from '../../src/tools/courseCard';
import { COURSES, courseProgress, type CourseCardState, type CourseProgress, type UnitProgress } from '../../src/tools/courses';
import { recordPart, type UnitCheckRecord } from '../../src/tools/unitCheck';

describe("Today's course card", () => {
  const p = courseProgress('pl', 'Polski', [], [], new Set())!;
  /** How many words Unit 1 has, which changes when the course's words are moved. */
  const all = p.units[0].words.length;

  it('lists the grammar and the frames, saying what each is waiting on', () => {
    expect(grammarRows(p.units[2]).map((r) => r.title)).toEqual(['Grammar: Accusative', 'Sentence: I want to ___.', 'Sentence: I can ___.', "Sentence: I'd like ___ too."]);
    const waiting = grammarRows({ ...p.units[0], points: [{ point: 'pl.czy', state: 'waiting' }] })[0];
    expect(waiting).toMatchObject({ title: 'Grammar: Questions with czy', lines: ['Starts in Review once its turn comes'], done: false, missing: false });
    expect(grammarRows(p.units[0])[0]).toMatchObject({ lines: ['Not in your deck. Add it in Skill cards.'], missing: true });
  });

  it('says how many words are studied, learned and still to add', () => {
    expect(wordsRow(p.units[0], all)).toMatchObject({ title: 'Words', lines: [`0 of ${all} studied`, `0 of ${all} learned`, `${all} words to add`], missing: true });
    expect(wordsRow(p.units[0], 1).lines.at(-1)).toBe('1 word to add');
    expect(wordsRow(p.units[0], 0).lines).toHaveLength(2);
    expect(wordsToAdd(p.units[0])).toBe(all);
  });

  it('folds the grammar and the frames into one row, unless there is only one', () => {
    const u = p.units[0];
    const row = (points: CourseCardState[], frames: CourseCardState[] = []) => grammarRow({ ...u, points: points.map((state) => ({ point: 'pl.czy', state })), frames: frames.map((state) => ({ frame: 'want', state })) });
    expect(row(['settled', 'learning'], ['new'])).toMatchObject({ title: 'Grammar and sentences', lines: ['1 of 3 settled'], fill: 'partial', done: false, missing: false });
    expect(row(['settled', 'none'])).toMatchObject({ title: 'Grammar', lines: ['1 of 2 settled', '1 not in Review'], missing: false });
    expect(row([], ['settled', 'settled'])).toMatchObject({ title: 'Sentences', lines: ['2 of 2 settled'], fill: 'full', done: true });
    expect(row(['none', 'stopped'])).toMatchObject({ fill: 'empty', missing: true });
    expect([row(['new']), row([])]).toEqual([undefined, undefined]);
  });

  it("draws each row's circle from how much of it has been reviewed, and locks a card still waiting", () => {
    const u = p.units[0];
    const rows = (state: CourseCardState) => grammarRows({ ...u, points: [{ point: 'pl.czy', state }] })[0];
    expect((['none', 'waiting', 'new', 'learning', 'settled'] as const).map((s) => rows(s).fill)).toEqual(['empty', 'empty', 'empty', 'partial', 'full']);
    expect(rows('waiting').locked).toBe(true);
    expect(rows('new').locked).toBe(false);
    expect(wordsRow({ ...u, started: 0 }, 0).fill).toBe('empty');
    expect(wordsRow({ ...u, started: 3 }, 0).fill).toBe('partial');
    expect(wordsRow({ ...u, started: all, settled: all }, 0).fill).toBe('full');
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
    const [czy] = grammarRows({ ...p.units[0], points: [{ point: 'pl.czy', state: 'stopped' }] });
    expect(czy).toMatchObject({ lines: ['Stopped. Start it again in Skill cards.'], fill: 'empty', locked: false, missing: true });
  });

  it("says where the unit's audio lesson has got to once one has been asked for, and nothing before", () => {
    const hello = p.units[0];
    const lesson = (over: Partial<AudioLesson>) => ({ id: 1, scene: hello.unit.scene, state: 'ready', ...over }) as AudioLesson;
    expect([lessonLine(hello, null), lessonLine(hello, undefined), lessonLine(hello, [lesson({ scene: 'Somewhere else' })])]).toEqual([undefined, undefined, undefined]);
    expect(lessonLine(hello, [lesson({ state: 'making' })])).toBe('Making your audio lesson. This can take a few minutes.');
    expect(lessonLine(hello, [], true)).toBe('Making your audio lesson. This can take a few minutes.');
    expect(lessonLine(hello, [lesson({ state: 'failed' })])).toBe("Couldn't make the audio lesson. Tap Audio lesson to try again.");
    expect(lessonLine(hello, [lesson({})])).toBe('Your audio lesson is ready');
    expect(lessonLine(hello, [lesson({ heard: true })])).toBeUndefined();
    // Newest first, as the server lists them: the newest for the scene is the unit's.
    expect(unitLesson(hello, [lesson({ id: 2, state: 'making' }), lesson({ id: 1 })])?.id).toBe(2);
  });

  it("makes the lesson from the unit's words being studied first, at most fifteen", () => {
    const words = Array.from({ length: 20 }, (_, i) => ({ word: `w${i}`, meaning: `m${i}`, noteIds: i < 18 ? [`n${i}`] : [], started: i >= 10, settled: false }));
    const phrases = lessonPhrases({ ...p.units[0], words } as UnitProgress);
    expect(phrases).toHaveLength(15);
    expect(phrases.slice(0, 8).map((x) => x.text)).toEqual(['w10', 'w11', 'w12', 'w13', 'w14', 'w15', 'w16', 'w17']);
    expect(phrases[8]).toEqual({ text: 'w0', english: 'm0' });
  });

  it('shows the check row as the check says it', () => {
    expect(checkCourseRow(['About 5 minutes'], false)).toEqual({ id: 'check', kind: 'check', title: 'Unit check', lines: ['About 5 minutes'], done: false, fill: 'empty', locked: false, missing: false });
    expect(checkCourseRow(['Passed'], true)).toMatchObject({ done: true, fill: 'full' });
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
  const passed = (...units: number[]): UnitCheckRecord[] =>
    units.reduce((r, i) => (['listen', 'say', 'read'] as const).reduce((q, part) => recordPart(q, 'pl', p.units[i].unit.id, part, 3, 3, 1), r), [] as UnitCheckRecord[]);

  it("leave Today's plan to the unit under way, with the scene of the last one finished", () => {
    expect(planUnit(at)?.unit.id).toBe(p.units[3].unit.id);
    expect(sceneUnit(at)?.unit.id).toBe(p.units[2].unit.id);
    expect(sceneUnit(p)).toBeUndefined();
    expect(planUnit({ ...at, current: undefined })).toBeUndefined();
    expect(sceneUnit({ ...at, current: undefined })?.unit.id).toBe(p.units.at(-1)!.unit.id);
  });

  it('get a line on Today for the first check waiting, after the words to add', () => {
    expect(courseSummary(p, [])).toEqual([`${p.units[0].words.length} words to add`]);
    expect(courseSummary(at, passed(0))).toEqual(['1 word to add', 'Unit 2 check is ready']);
    expect(courseSummary(at, passed(0, 1, 2))).toEqual(['1 word to add']);
    expect(courseSummary({ ...at, current: undefined }, passed(0, 1))).toEqual(['Unit 3 check is ready']);
  });

  it('are listed with every other unit, saying where each stands', () => {
    const row = (i: number, records: UnitCheckRecord[] = []) => unitRow(at, i, records);
    expect(row(0, passed(0))).toEqual({ title: 'Unit 1: Hello', fill: 'full', lines: ['Check passed'] });
    expect(row(1)).toEqual({ title: 'Unit 2: Family', fill: 'partial', lines: ['Unit check is ready'] });
    expect(row(1, recordPart([], 'pl', 'pl-family', 'say', 1, 3, 5)).lines).toEqual(['Speaking to take again']);
    expect(row(3)).toMatchObject({ fill: 'partial', lines: ['Learning now', `5 of ${p.units[3].words.length} words studied`] });
    expect([row(4), row(5)].map((r) => [r.fill, r.lines])).toEqual([['empty', ['Next']], ['empty', []]]);
    // Before anything is studied, the first unit is next.
    expect(unitRow(p, 0, []).lines).toEqual(['Next']);
  });

  it('show the check of the unit under way as soon as it can be taken', () => {
    // Its text read, and most of its words and all its grammar in Review.
    const words = p.units[3].words.length;
    const near = { ...at, units: at.units.map((u, i) => (i === 3 ? { ...u, started: Math.ceil(words * 0.8), points: [], frames: [] } : u)) };
    const read = (['listen', 'read'] as const).reduce((r, part) => recordPart(r, 'pl', p.units[3].unit.id, part, 3, 3, 1), [] as UnitCheckRecord[]);
    expect(unitRow(near, 3, [])).toMatchObject({ lines: ['Learning now', expect.any(String)] });
    expect(unitRow(near, 3, read)).toMatchObject({ fill: 'partial', lines: ['Learning now', expect.any(String), 'Unit check is ready'] });
    expect(unitRow(near, 3, passed(3))).toMatchObject({ fill: 'full', lines: ['Learning now', expect.any(String), 'Check passed'] });
  });
});
