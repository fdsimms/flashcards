import { describe, expect, it } from 'vitest';
import {
  addableNotes, AUTO_FINISH_DAYS, autoFinishAt, autoFinished, capDays, cardsToCap, carriedText, carryOver, hasLeftovers, learnedAt, learnedText, finishedCounts, cramLanguage, lessonIsCurrent, lessonPhrases, meaningOf, noteAddedAt, textWords, cramId, cramNotes, cramProblem, cramTag, dayName, daysUntil, finished, fullDate, isAskingHowItWent, isAwaitingFinish, isDismissedToday, isRunning, lastDayToFinish,
  afterCardsAsked, SOLID_PASSES, standInName, themeTopic, withThemes, dayChoices, lastCramLanguage, lastMissed, missedLately, parseCram, pendingRequests, practiceLabel, practiceProgress, practiceSummary, practiceWords, runningCramTags, searchNotes,
  cramLessonPhrases, LESSON_TALK_LINES, practiceOrder, preparedLines, cramTextTopic, talkLessonLines, talkScene, talkSummary, withoutTalk, withTalkAsked, withTalkLine, cramNextStep, cramStepText, hasPractice, lessonContents, stageOf, type CramTalk,
  withCapture, withoutCapture, withoutQuestion, withoutRequest, withQuestion, withQuestionAsked, withRequest, wordState, withRound, type Cram,
} from '../../src/core/cram';
import { makeCards } from '../../src/core/cards';
import { cramLines, leftoverOf, lineSaid, linesSaid, practiceItems, withLineSaid } from '../../src/core/cram';
import { capTarget, CRAM_NEW_MAX_PER_DAY, cramNewCards, cramReadiness, cramStarting, readinessText, reviewByDay, SOLID_FRESH_DAYS } from '../../src/core/cram';
import type { Card, Note } from '../../src/core/types';
import { omniNote } from '../support/fixtures';

const H = 4;
// Wednesday, Nov 18 2026, 9 AM.
const WED = new Date(2026, 10, 18, 9);
/** The moment the practice functions read freshness from: the same morning the test passes are made. */
const CLOCK = { now: WED, dayStartsAtHour: H };

const cram = (over: Partial<Cram> = {}): Cram => ({
  id: 'thai-lesson-2026-11-20', name: 'Thai lesson', date: '2026-11-20', createdAt: new Date(2026, 10, 18, 8).toISOString(), addNew: true, rounds: [], ...over,
});
const round = (at: Date, noteIds: string[] = ['a'], missed: string[] = []) => ({ finishedAt: at.toISOString(), noteIds, missed });
const note = (id: string, tags: string[]): Note => ({ ...omniNote(), id, tags });

describe('cramId', () => {
  it('joins the name and date with hyphens, keeping letters of any script', () => {
    expect(cramId('Thai lesson', '2026-11-20')).toBe('thai-lesson-2026-11-20');
    expect(cramId('Interview: Warsaw *_"', '2026-12-01')).toBe('interview-warsaw-2026-12-01');
    expect(cramId('บทเรียน ภาษาไทย', '2026-11-20')).toBe('บทเรียน-ภาษาไทย-2026-11-20');
  });
  it('numbers one already taken', () => {
    expect(cramId('Thai lesson', '2026-11-20', ['thai-lesson-2026-11-20', 'thai-lesson-2026-11-20-2'])).toBe('thai-lesson-2026-11-20-3');
  });
});

describe('cramProblem', () => {
  it('asks for a name and a date from today on', () => {
    expect(cramProblem(' ', '2026-11-20', WED, H)).toMatch(/name/);
    expect(cramProblem('Thai', '', WED, H)).toBe('Choose a date.');
    expect(cramProblem('Thai', '2026-11-17', WED, H)).toBe('Choose today or a day after it.');
    expect(cramProblem('Thai', '2026-11-18', WED, H)).toBeUndefined();
    // At 1 AM on Thursday it's still Wednesday's study day, so Wednesday can be chosen.
    expect(cramProblem('Thai', '2026-11-18', new Date(2026, 10, 19, 1), H)).toBeUndefined();
  });
});

describe('the cram day', () => {
  it('runs until the study day after its date starts', () => {
    expect(isRunning(cram(), WED, H)).toBe(true);
    expect(isRunning(cram(), new Date(2026, 10, 21, 3), H)).toBe(true);
    expect(isRunning(cram(), new Date(2026, 10, 21, 4), H)).toBe(false);
    expect(isAwaitingFinish(cram(), new Date(2026, 10, 21, 4), H)).toBe(true);
    expect(isAwaitingFinish(cram({ finishedAt: WED.toISOString() }), new Date(2026, 10, 21, 4), H)).toBe(false);
    expect(isRunning(cram({ finishedAt: WED.toISOString() }), WED, H)).toBe(false);
  });
  it('asks how it went on Today only for the study day after the lesson', () => {
    expect(isAskingHowItWent(cram(), new Date(2026, 10, 20, 12), H)).toBe(false);
    expect(isAskingHowItWent(cram(), new Date(2026, 10, 21, 4), H)).toBe(true);
    expect(isAskingHowItWent(cram(), new Date(2026, 10, 22, 3), H)).toBe(true);
    expect(isAskingHowItWent(cram(), new Date(2026, 10, 22, 4), H)).toBe(false);
    expect(isAskingHowItWent(cram(), new Date(2026, 10, 25, 12), H)).toBe(false);
    // The cram's page still offers the check-off.
    expect(isAwaitingFinish(cram(), new Date(2026, 10, 22, 4), H)).toBe(true);
  });
  it('counts study days until it', () => {
    expect(daysUntil(cram(), WED, H)).toBe(2);
    expect(daysUntil(cram(), new Date(2026, 10, 20, 2), H)).toBe(1);
    expect(daysUntil(cram(), new Date(2026, 10, 20, 9), H)).toBe(0);
  });
  it('follows a rollover after noon', () => {
    // With the day starting at 2 PM, 1 PM on the 20th is still the 19th's study day.
    expect(daysUntil(cram(), new Date(2026, 10, 20, 13), 14)).toBe(1);
    expect(daysUntil(cram(), new Date(2026, 10, 20, 15), 14)).toBe(0);
    expect(isRunning(cram(), new Date(2026, 10, 21, 13), 14)).toBe(true);
    expect(isRunning(cram(), new Date(2026, 10, 21, 14), 14)).toBe(false);
  });
  it('names the day as the screens say it', () => {
    expect(dayName(cram({ date: '2026-11-18' }), WED, H)).toBe('Today');
    expect(dayName(cram({ date: '2026-11-19' }), WED, H)).toBe('Tomorrow');
    expect(dayName(cram(), WED, H)).toBe('Friday');
    expect(dayName(cram({ date: '2026-11-28' }), WED, H)).toBe('Nov 28');
    expect(fullDate(cram())).toBe('Friday, Nov 20');
  });
});

describe('practice', () => {
  it('can start any time, as often as wanted: the words not solid yet, else all of them', () => {
    const ids = ['a', 'b', 'c'];
    expect(practiceWords(cram(), ids, CLOCK)).toEqual(ids);
    expect(practiceLabel(cram(), ids, CLOCK)).toBe('Practice 3 words');
    expect(practiceSummary(cram(), ids, CLOCK)).toBe('Not practiced yet.');
    // Three passes in an hour: nothing waits between them.
    const three = cram({
      rounds: [round(new Date(2026, 10, 18, 8), ids, ['a']), round(new Date(2026, 10, 18, 8, 20), ids, ['a', 'b']), round(new Date(2026, 10, 18, 8, 40), ['a', 'b'], ['a'])],
    });
    // c was got the first time in both passes it was in; b only in the last, so it isn't solid yet.
    expect(practiceProgress(three, ids, CLOCK)).toEqual({ solid: ['c'], toGo: ['a', 'b'] });
    expect(practiceWords(three, ids, CLOCK)).toEqual(['a', 'b']);
    expect(practiceLabel(three, ids, CLOCK)).toBe('Practice 2 words');
    expect(practiceSummary(three, ids, CLOCK)).toBe('1 of 3 words ready.');
    const all = withRound(withRound(three, round(WED, ['a', 'b'], [])), round(WED, ['a'], []));
    expect(practiceWords(all, ids, CLOCK)).toEqual(ids);
    expect(practiceLabel(all, ids, CLOCK)).toBe('Practice all 3 again');
    expect(practiceSummary(cram(), [], CLOCK)).toBe('No words yet.');
    // A cram with phrases and no words says so on every screen that shows the line (Today, the list, the cram).
    expect(practiceSummary({ ...cram(), phrases: [{ text: 'Dzień dobry', english: 'Good morning' }] }, [], CLOCK)).toBe('1 phrase.');
  });
  it(`takes ${SOLID_PASSES} clean passes in a row to count a word as solid`, () => {
    expect(SOLID_PASSES).toBe(2);
    expect(practiceProgress(cram({ rounds: [round(WED, ['a'], [])] }), ['a'], CLOCK).solid).toEqual([]);
    expect(practiceProgress(cram({ rounds: [round(WED, ['a'], []), round(WED, ['a'], [])] }), ['a'], CLOCK).solid).toEqual(['a']);
    // A miss in the latest pass undoes it, and so does one in the pass before.
    expect(practiceProgress(cram({ rounds: [round(WED, ['a'], []), round(WED, ['a'], []), round(WED, ['a'], ['a'])] }), ['a'], CLOCK).solid).toEqual([]);
    expect(practiceProgress(cram({ rounds: [round(WED, ['a'], ['a']), round(WED, ['a'], [])] }), ['a'], CLOCK).solid).toEqual([]);
  });
  it('counts a word added after the last pass as still to go', () => {
    const c = cram({ rounds: [round(WED, ['a'], []), round(WED, ['a'], [])] });
    expect(practiceProgress(c, ['a', 'new'], CLOCK)).toEqual({ solid: ['a'], toGo: ['new'] });
  });
  it('names a cram started without a topic after the theme it takes, and asks for free ideas until then', () => {
    const talk = { title: 'My weekend at the beach', questions: [] };
    const untitled = cram({ name: standInName('Thai'), untitled: true });
    expect(untitled.name).toBe('Thai lesson');
    expect(standInName(undefined)).toBe('Lesson');
    expect(themeTopic(untitled)).toBe('');
    const named = withThemes(untitled, [talk]);
    expect(named).toMatchObject({ name: 'My weekend at the beach', themes: [talk], id: untitled.id });
    expect(named.untitled).toBeUndefined();
    expect(themeTopic(named)).toBe('My weekend at the beach');
    // A cram named by its owner keeps its name.
    expect(withThemes(cram(), [talk])).toMatchObject({ name: 'Thai lesson', themes: [talk] });
    expect(themeTopic(cram())).toBe('Thai lesson');
  });
  it('keeps several themes in order, replacing one with the same title, and names an untitled cram after the first', () => {
    const a = { title: 'A', questions: [] };
    const b = { title: 'B', questions: [] };
    const b2 = { title: 'B', questions: [{ text: 'q', english: '' }] };
    expect(withThemes(cram({ untitled: true, name: 'Thai lesson' }), [a, b])).toMatchObject({ name: 'A', themes: [a, b] });
    expect(withThemes(cram({ themes: [a, b] }), [b2]).themes).toEqual([a, b2]);
    expect(withThemes(cram(), [])).toEqual(cram());
  });
  it('reads a cram saved with its one theme as a list of one', () => {
    const talk = { title: 'A', questions: [] };
    const json = JSON.stringify({ ...cram(), theme: talk });
    expect(parseCram(json)?.themes).toEqual([talk]);
    expect(parseCram(json)).not.toHaveProperty('theme');
  });
});

describe('planning', () => {
  it('keeps questions for the tutor, once each, and checks them off', () => {
    const one = withQuestion(cram(), '  How do I say   "encore"? ', 'q1')!;
    expect(one.questions).toEqual([{ id: 'q1', text: 'How do I say "encore"?' }]);
    expect(withQuestion(one, 'how do i say "encore"?', 'q2')).toBeUndefined();
    expect(withQuestion(one, '   ', 'q3')).toBeUndefined();
    expect(withQuestionAsked(one, 'q1', true).questions).toEqual([{ id: 'q1', text: 'How do I say "encore"?', asked: true }]);
    expect(withoutQuestion(one, 'q1').questions).toEqual([]);
  });
  it('keeps what was typed in the lesson, once each', () => {
    const one = withCapture(cram(), ' ประหม่า ')!;
    expect(one.captured).toEqual(['ประหม่า']);
    expect(withCapture(one, 'ประหม่า')).toBeUndefined();
    expect(withoutCapture(one, 'ประหม่า').captured).toEqual([]);
  });
  it("turns the lesson's jottings into cards being written, keeping what changed meanwhile", () => {
    const sent = withCapture(withCapture(cram(), 'encore')!, 'bow')!;
    // Jotted after the request went out, while it was on its way.
    const now = withCapture(sent, 'ประหม่า')!;
    const next = afterCardsAsked(now, [{ capture: 'encore', word: { text: 'อังกอร์', english: 'encore' } }]);
    expect(next.captured).toEqual(['bow', 'ประหม่า']);
    expect(next.requested).toEqual([{ text: 'อังกอร์', english: 'encore' }]);
  });
  it('shows a card asked of Claude until a note with the word is in the cram', () => {
    const asked = withRequest(withRequest(cram(), { text: 'เวที', english: 'stage' }), { text: 'ปรบมือ', english: 'to clap' });
    expect(withRequest(asked, { text: 'เวที', english: 'a stage' }).requested).toHaveLength(2);
    const inCram = [{ ...omniNote({ Entry: '<b>เวที</b>', Meaning: 'stage' }), id: 'n' }];
    expect(pendingRequests(asked, inCram)).toEqual([{ text: 'ปรบมือ', english: 'to clap' }]);
    expect(pendingRequests(withoutRequest(asked, 'ปรบมือ'), inCram)).toEqual([]);
  });
  it('finds notes by the word, then by a whole word of the meaning', () => {
    const n = (id: string, entry: string, meaning: string): Note => ({ ...omniNote({ Entry: entry, Meaning: meaning }), id });
    const notes = [n('1', 'อีกครั้ง', 'once more, again'), n('2', 'พูดอีกครั้งได้ไหม', 'Could you say that again?'), n('3', 'against', 'x'), n('4', 'ไวโอลิน', 'violin')];
    expect(searchNotes(notes, 'again', 10).map((x) => x.id)).toEqual(['3', '2', '1']);
    expect(searchNotes(notes, 'อีกครั้ง', 10).map((x) => x.id)).toEqual(['1', '2']);
    expect(searchNotes(notes, 'VIOLIN', 10).map((x) => x.id)).toEqual(['4']);
    expect(searchNotes(notes, 'a.*', 10)).toEqual([]);
    expect(searchNotes(notes, '  ', 10)).toEqual([]);
    expect(searchNotes(notes, 'again', 1)).toHaveLength(1);
  });
  it('offers today, tomorrow and the next three days, by study day', () => {
    expect(dayChoices(WED, H)).toEqual([
      { label: 'Today', date: '2026-11-18' }, { label: 'Tomorrow', date: '2026-11-19' }, { label: 'Fri', date: '2026-11-20' }, { label: 'Sat', date: '2026-11-21' }, { label: 'Sun', date: '2026-11-22' },
    ]);
    // At 1 AM it's still Tuesday's study day.
    expect(dayChoices(new Date(2026, 10, 18, 1), H)[0]).toEqual({ label: 'Today', date: '2026-11-17' });
  });
});

describe('words', () => {
  it("are the notes with the cram's tag, as Anki matches tags", () => {
    const notes = [note('a', ['cram::Thai-Lesson-2026-11-20']), note('b', ['cram::other']), note('c', [])];
    expect(cramNotes(cram(), notes).map((n) => n.id)).toEqual(['a']);
    expect(cramTag(cram())).toBe('cram::thai-lesson-2026-11-20');
  });
  it('say how the last round they were in went, else where they came from', () => {
    const c = cram({ rounds: [round(WED, ['a', 'b'], ['a']), round(WED, ['b'], [])], carriedIn: ['c', 'a'] });
    expect(wordState(c, 'a', false)).toBe('missed');
    expect(wordState(c, 'b', false)).toBe('got');
    expect(wordState(c, 'c', false)).toBe('carried');
    expect(wordState(c, 'd', true)).toBe('new');
    expect(wordState(c, 'd', false)).toBe('none');
    expect([...lastMissed(c)]).toEqual([]);
    expect([...lastMissed(withRound(c, round(WED, ['a'], ['a'])))]).toEqual(['a']);
  });
});

describe('rounds stopped partway', () => {
  const part = (at: Date, ids: string[], missed: string[] = []) => ({ ...round(at, ids, missed), partial: true });
  it('ask first what was missed when last asked, looking back past a partial round', () => {
    const c = cram({ rounds: [round(WED, ['a', 'b', 'c'], ['a', 'c']), part(WED, ['a', 'b'], ['b'])] });
    expect([...lastMissed(c)].sort()).toEqual(['b', 'c']);
  });
  it("count toward ready, but don't count as the day's practice", () => {
    const H4 = 4;
    const on = (day: number) => new Date(2026, 10, day, 10);
    const c = cram({ rounds: [round(on(16), ['a']), part(on(17), ['a'])] });
    expect(practiceProgress(c, ['a'], { now: on(17), dayStartsAtHour: H4 }).solid).toEqual(['a']);
    expect(cramNextStep(cram({ rounds: [part(on(17), ['a'])] }), ['a'], on(17), H4, { canListen: false, canRehearse: false, newToStart: 0 })).toEqual({ kind: 'practice' });
  });
});

describe('finishing and carrying over', () => {
  it('keeps the words not used for the next cram', () => {
    const done = finished(cram(), ['a', 'b', 'c'], ['b'], WED);
    expect(done).toMatchObject({ finishedAt: WED.toISOString(), used: ['b'], unused: ['a', 'c'] });
    const older = { ...finished(cram({ id: 'old' }), ['x'], [], new Date(2026, 10, 10)) };
    expect(carryOver([older, done], new Set(['a', 'b', 'x']))).toEqual({ from: done, noteIds: ['a'], talks: [], phrases: [], questions: [] });
    expect(carryOver([{ ...done, carriedTo: 'next' }], new Set(['a']))).toBeUndefined();
    expect(carryOver([cram()], new Set(['a']))).toBeUndefined();
  });

  it('keeps the phrases not used and the questions not asked too', () => {
    const phrases = [{ text: 'ขอบคุณครับ', english: 'Thank you.' }, { text: 'ไม่เป็นไร', english: "It's OK." }];
    const questions = [{ id: 'q1', text: 'How do I say no politely?', asked: true }, { id: 'q2', text: 'When is ค่ะ used?' }];
    const done = finished(cram({ phrases, usedPhrases: ['ขอบคุณครับ'], questions }), ['a', 'b'], ['a', 'b'], WED);
    const carried = carryOver([done], new Set(['a', 'b']))!;
    expect(carried).toEqual({ from: done, noteIds: [], talks: [], phrases: [phrases[1]], questions: [{ id: 'q2', text: 'When is ค่ะ used?' }] });
    expect(carriedText(carried)).toBe("1 phrase and 1 question you didn't get to last time");
    expect(carriedText({ ...carried, noteIds: ['a', 'b'] })).toBe("2 words, 1 phrase and 1 question you didn't get to last time");
    expect(finishedCounts(done)).toEqual({ text: '3 of 4 words and phrases used.', left: 1 });
    // A cram of phrases alone counts them.
    expect(finishedCounts(finished(cram({ phrases, usedPhrases: ['ขอบคุณครับ'] }), [], [], WED)).text).toBe('1 of 2 phrases said.');
  });
});

describe('what the last lesson taught', () => {
  it('is offered from the last cram: its jotted words and notes, on their own', () => {
    const done = finished(cram({ captured: ['ยังไม่', 'เกือบ'], lessonNotes: 'Use ยังไม่ for not yet. ' }), ['a'], ['a'], WED);
    const carried = carryOver([done], new Set(['a']))!;
    expect(carried.learned).toEqual({ from: 'Thai lesson', words: ['ยังไม่', 'เกือบ'], notes: 'Use ยังไม่ for not yet.' });
    expect(hasLeftovers(carried)).toBe(false);
    expect(learnedText(carried.learned!)).toBe('2 words you picked up and your notes from your last lesson');
    expect(learnedText({ from: '', words: [], notes: 'x' })).toBe('Your notes from your last lesson');
    expect(learnedAt(cram())).toBeUndefined();
  });
  it('is read back from a kept cram, and an odd value is dropped', () => {
    expect(parseCram(JSON.stringify({ ...cram(), lastLesson: { from: 'A', words: ['ยังไม่', 3] } }))?.lastLesson).toEqual({ from: 'A', words: ['ยังไม่'] });
    expect(parseCram(JSON.stringify({ ...cram(), lastLesson: 'nope' }))?.lastLesson).toBeUndefined();
  });
});

describe('finishing by itself', () => {
  // The cram's day is Friday, Nov 20; Today asks how it went through Monday, Nov 23's study day.
  const TUE_4AM = new Date(2026, 10, 24, H);

  it('waits AUTO_FINISH_DAYS study days after the day, then starts at the next study day', () => {
    expect(AUTO_FINISH_DAYS).toBe(3);
    expect(autoFinishAt(cram(), H)).toEqual(TUE_4AM);
    expect(lastDayToFinish(cram())).toBe('Monday, Nov 23');
    expect(lastDayToFinish(cram({ date: '2026-11-29' }))).toBe('Wednesday, Dec 2');
    expect(autoFinished(cram(), ['a'], new Date(2026, 10, 23, 23), H)).toBeUndefined();
    // 3 AM on Tuesday is still Monday's study day.
    expect(autoFinished(cram(), ['a'], new Date(2026, 10, 24, 3, 59), H)).toBeUndefined();
    expect(autoFinished(cram(), ['a'], TUE_4AM, H)).toBeDefined();
    // A later "next day starts at" moves it with the study day.
    expect(autoFinished(cram(), ['a'], TUE_4AM, 6)).toBeUndefined();
    expect(autoFinishAt(cram(), 6)).toEqual(new Date(2026, 10, 24, 6));
  });

  it("is Finish with the words checked off so far, the rest kept for the next cram", () => {
    const done = autoFinished(cram({ used: ['b'] }), ['a', 'b', 'c'], TUE_4AM, H)!;
    expect(done).toEqual(finished(cram({ used: ['b'] }), ['a', 'b', 'c'], ['b'], TUE_4AM));
    expect(autoFinished(cram(), ['a', 'b'], TUE_4AM, H)).toMatchObject({ used: [], unused: ['a', 'b'] });
    expect(isAwaitingFinish(done, TUE_4AM, H)).toBe(false);
    expect(carryOver([done], new Set(['a', 'b', 'c']))).toEqual({ from: done, noteIds: ['a', 'c'], talks: [], phrases: [], questions: [] });
  });

  it('writes the same cram whenever and wherever it runs, and never twice', () => {
    const one = autoFinished(cram(), ['a'], TUE_4AM, H);
    const later = autoFinished(cram(), ['a'], new Date(2026, 11, 9, 15), H);
    expect(later).toEqual(one);
    expect(one?.finishedAt).toBe(TUE_4AM.toISOString());
    expect(autoFinished(one!, ['a'], new Date(2026, 11, 9, 15), H)).toBeUndefined();
    // One finished by hand is left as it was.
    expect(autoFinished(finished(cram(), ['a'], ['a'], WED), ['a'], TUE_4AM, H)).toBeUndefined();
  });

  it('keeps the hour across a DST change', () => {
    // Friday, Oct 30 2026; clocks go back on Sunday, Nov 1 where there's DST.
    const at = autoFinishAt(cram({ date: '2026-10-30' }), H);
    expect([at.getDate(), at.getMonth(), at.getHours()]).toEqual([3, 10, H]);
  });
});

describe('runningCramTags', () => {
  it('tags new notes for running crams that add them', () => {
    const crams = [cram({ language: 'th' }), cram({ id: 'off', addNew: false, language: 'th' }), cram({ id: 'over', date: '2026-11-17', language: 'th' })];
    expect(runningCramTags(crams, [], 'th', WED, H)).toEqual(['cram::thai-lesson-2026-11-20']);
  });
  it("tags only crams in the note's own language, reading a cram's from its words when none was picked", () => {
    const thaiWord = { ...omniNote({ Entry: 'ไวโอลิน', Meaning: 'violin' }), id: 't', tags: ['cram::by-words'] };
    const crams = [cram({ id: 'polish', language: 'pl' }), cram({ id: 'by-words' }), cram({ id: 'empty' })];
    expect(runningCramTags(crams, [thaiWord], 'th', WED, H)).toEqual(['cram::by-words']);
    expect(runningCramTags(crams, [thaiWord], 'pl', WED, H)).toEqual(['cram::polish']);
    // A note in no language Read & Listen knows joins only a cram that has none either.
    expect(runningCramTags(crams, [thaiWord], undefined, WED, H)).toEqual(['cram::empty']);
  });
});

describe('suggestions for a new cram', () => {
  const thai = (id: string): Note => ({ ...omniNote({ Entry: 'เกือบ', Meaning: 'almost' }), id });
  const polish = (id: string): Note => ({ ...omniNote({ Entry: 'kot', Meaning: 'cat', Language: 'Polish' }), id, deck: 'Polski' });
  it('starts in the language of the cram made last', () => {
    const older = cram({ id: 'a', language: 'pl', createdAt: '2026-11-01T00:00:00.000Z' });
    const newer = cram({ id: 'b', language: 'th', createdAt: '2026-11-10T00:00:00.000Z' });
    expect(lastCramLanguage([newer, older], [])).toBe('th');
    expect(lastCramLanguage([cram({ id: 'c', createdAt: '2026-11-12T00:00:00.000Z' }), older], [])).toBe('pl');
    expect(lastCramLanguage([], [])).toBeUndefined();
  });
  it("offers the words missed lately in the cram's language, most missed first", () => {
    const rows = [{ note: thai('a'), misses: 1 }, { note: thai('b'), misses: 3 }, { note: polish('c'), misses: 5 }, { note: thai('a'), misses: 2 }, { note: thai('d'), misses: 9 }];
    expect(missedLately(rows, 'th', ['d'])).toEqual(['a', 'b']);
  });
});

describe('the review cap', () => {
  const tagged = note('a', ['cram::thai-lesson-2026-11-20']);
  it("is the days until the day before the earliest running cram's day, never less than tomorrow", () => {
    // The cram is Friday: two days from Wednesday, so reviews are due by Thursday.
    expect(capDays([cram()], tagged, WED, H)).toBe(1);
    expect(capDays([cram({ date: '2026-11-22' })], tagged, WED, H)).toBe(3);
    expect(capDays([cram(), cram({ id: 'thai-lesson-2026-11-20', date: '2026-11-19' })], tagged, WED, H)).toBe(1);
    expect(capDays([cram()], note('b', []), WED, H)).toBeUndefined();
    expect(capDays([cram()], tagged, new Date(2026, 10, 20, 9), H)).toBeUndefined();
    expect(capDays([cram({ finishedAt: WED.toISOString() })], tagged, WED, H)).toBeUndefined();
    expect(capDays([cram()], undefined, WED, H)).toBeUndefined();
  });

  const reviewCard = (id: string, noteId: string, due: Date, over: Partial<Card> = {}): Card => {
    const [c] = makeCards(omniNote(), WED);
    return { ...c, id, noteId, ...over, sched: { ...c.sched, state: 2, due: due.toISOString(), scheduledDays: 10, stability: 20, lastReview: new Date(2026, 10, 10).toISOString() } };
  };
  it('finds reviews scheduled after the day, and nothing else', () => {
    const late = reviewCard('late', 'a', new Date(2026, 10, 25, 9));
    const onDay = reviewCard('onDay', 'a', new Date(2026, 10, 21, 2)); // 2 AM on the 21st is still the 20th's study day: the lesson's own, one past Thursday's cap
    const thursday = reviewCard('thursday', 'a', new Date(2026, 10, 19, 9)); // already due by the day before
    const other = reviewCard('other', 'b', new Date(2026, 10, 25, 9));
    const suspended = reviewCard('susp', 'a', new Date(2026, 10, 25, 9), { suspended: true });
    const filtered = reviewCard('filt', 'a', new Date(2026, 10, 25, 9), { filteredDeck: 'Custom Study Session' });
    const neverAnswered = reviewCard('never', 'a', new Date(2026, 10, 25, 9));
    neverAnswered.sched.lastReview = null;
    const [fresh] = makeCards(omniNote(), WED);
    const plan = cardsToCap([cram()], [tagged, note('b', [])], [late, onDay, thursday, other, suspended, filtered, neverAnswered, { ...fresh, noteId: 'a' }], WED, H);
    expect([...plan.entries()].map(([d, cs]) => [d, cs.map((c) => c.id)])).toEqual([[1, ['late', 'onDay']]]);
  });
});

describe('noteAddedAt', () => {
  it("reads the time from Anki's and Franki's note ids", () => {
    expect(noteAddedAt({ id: '1731000000000' })).toBe(1731000000000);
    const made = new Date(2026, 10, 18, 9).getTime();
    expect(noteAddedAt({ id: `franki:${made.toString(36)}a1b2` })).toBe(made);
    expect(noteAddedAt({ id: 'tsv:Deck:word' })).toBe(0);
  });
});

describe('isDismissedToday', () => {
  it('holds for the study day it was dismissed on and lapses at the next day start', () => {
    const c = cram({ dismissedOn: '2026-11-18' });
    expect(isDismissedToday(c, WED, H)).toBe(true);
    expect(isDismissedToday(c, new Date(2026, 10, 19, 1), H)).toBe(true);
    expect(isDismissedToday(c, new Date(2026, 10, 19, 5), H)).toBe(false);
    expect(isDismissedToday(cram(), WED, H)).toBe(false);
  });
});

describe('parseCram', () => {
  it('keeps a cram\'s register and drops one it doesn\'t know', () => {
    expect(parseCram(JSON.stringify({ ...cram(), register: 'formal' }))?.register).toBe('formal');
    expect(parseCram(JSON.stringify({ ...cram(), register: 'slang' }))?.register).toBeUndefined();
  });

  it('reads a saved cram and refuses anything else', () => {
    expect(parseCram(JSON.stringify(cram()))).toEqual(cram());
    expect(parseCram(JSON.stringify({ id: 'x', name: 'X', date: '2026-11-20', createdAt: WED.toISOString() }))).toMatchObject({ addNew: true, rounds: [] });
    expect(parseCram(JSON.stringify({ ...cram(), language: 'fr' }))?.language).toBe('fr');
    expect(parseCram(JSON.stringify({ ...cram(), language: 'xx' }))?.language).toBeUndefined();
    expect(parseCram('{')).toBeUndefined();
    expect(parseCram('{"id":1}')).toBeUndefined();
  });
});

describe('Read & Listen', () => {
  const thai = (id: string, entry: string, meaning: string): Note => ({ ...omniNote({ Entry: entry, Meaning: meaning }), id });
  const polish = (id: string): Note => ({ ...omniNote({ Entry: 'kot', Meaning: 'cat', Language: 'Polish' }), id, deck: 'Polski' });
  it('takes the language most words are in', () => {
    expect(cramLanguage([thai('a', 'เกือบ', 'almost'), thai('b', 'ค่อยๆ', 'gradually'), polish('c')])).toBe('th');
    expect(cramLanguage([])).toBeUndefined();
  });
  it('offers only notes in the cram\'s language, keeping any already in it', () => {
    const all = [thai('a', 'เกือบ', 'almost'), thai('b', 'ค่อยๆ', 'gradually'), polish('c')];
    expect(addableNotes(all, [all[0]]).map((n) => n.id)).toEqual(['a', 'b']);
    expect(addableNotes(all, [all[0], all[2]]).map((n) => n.id)).toEqual(['a', 'b', 'c']);
    expect(addableNotes(all, [])).toEqual(all);
    expect(addableNotes(all, [], 'pl').map((n) => n.id)).toEqual(['c']);
    expect(addableNotes(all, [all[0]], 'pl').map((n) => n.id)).toEqual(['a', 'c']);
  });
  it('never offers a skill card, but keeps one already in the cram', () => {
    const skill = { ...thai('s', 'กาแฟ', 'coffee'), tags: ['skill'] };
    const word = thai('a', 'เกือบ', 'almost');
    expect(addableNotes([skill, word], [word]).map((n) => n.id)).toEqual(['a']);
    expect(addableNotes([skill, word], []).map((n) => n.id)).toEqual(['a']);
    expect(addableNotes([skill, word], [skill, word], 'th').map((n) => n.id)).toEqual(['s', 'a']);
  });
  it('practices only studied words in a text', () => {
    const [studied] = makeCards(omniNote(), WED);
    const cards: Card[] = [{ ...studied, noteId: 'a', sched: { ...studied.sched, state: 2 } }, { ...studied, noteId: 'b' }];
    expect(textWords([thai('a', '<b>เกือบ</b>', 'almost'), thai('b', 'ค่อยๆ', 'gradually'), polish('c')], cards, 'th')).toEqual(['เกือบ']);
  });
  it("teaches each word with its meaning in Listen's lesson, and knows when the words changed", () => {
    const notes = [thai('a', 'เกือบ', '<i>almost</i>'), thai('b', 'ค่อยๆ', ''), polish('c'), ...Array.from({ length: 20 }, (_, i) => thai(`n${i}`, `w${i}`, `m${i}`))];
    const phrases = lessonPhrases(notes, 'th');
    expect(phrases[0]).toEqual({ noteId: 'a', text: 'เกือบ', english: 'almost' });
    expect(phrases).toHaveLength(15);
    expect(lessonPhrases([thai('long', 'เกือบ', 'x'.repeat(201))], 'th')).toEqual([]);
    expect(meaningOf(notes[0])).toBe('almost');
    const c = cram({ lesson: { id: 3, noteIds: ['a', 'b'] } });
    expect(lessonIsCurrent(c, ['b', 'a'])).toBe(true);
    expect(lessonIsCurrent(c, ['a'])).toBe(false);
    expect(lessonIsCurrent(cram(), [])).toBe(false);
    // The talking points' lines it teaches count too.
    const withLines = cram({ lesson: { id: 3, noteIds: ['a'], lines: ['ครูวิ่งไหมครับ'] } });
    expect(lessonIsCurrent(withLines, ['a'], ['ครูวิ่งไหมครับ'])).toBe(true);
    expect(lessonIsCurrent(withLines, ['a'])).toBe(false);
    expect(lessonIsCurrent(c, ['a', 'b'], ['ครูวิ่งไหมครับ'])).toBe(false);
  });
});

const talk = (title: string, over: Partial<CramTalk> = {}): CramTalk => ({
  title,
  questions: [{ text: `${title} ask 1`, english: 'a1' }, { text: `${title} ask 2`, english: 'a2' }],
  expects: [
    { question: { text: `${title} q1`, english: 'q1' }, answer: { text: `${title} answer 1`, english: 'r1' } },
    { question: { text: `${title} q2`, english: 'q2' }, answer: { text: `${title} answer 2`, english: 'r2' } },
  ],
  says: [{ text: `${title} say 1`, english: 's1' }, { text: `${title} say 2`, english: 's2' }],
  ...over,
});

describe('talking points', () => {
  const thai = (id: string, entry: string): Note => ({ ...omniNote({ Entry: entry, Meaning: `${entry} meaning` }), id });
  it('orders the words missed last, then the ones not solid, then the solid ones', () => {
    const notes = ['a', 'b', 'c', 'd'].map((id) => thai(id, id));
    const c = cram({ rounds: [round(WED, ['a', 'b', 'c', 'd'], ['c']), round(WED, ['a', 'b', 'c', 'd'], ['d'])] });
    // a and b were got twice (solid), c was missed once and got since (not solid), d was missed last.
    expect(practiceOrder(c, notes, CLOCK).map((n) => n.id)).toEqual(['d', 'c', 'a', 'b']);
  });
  it("teaches each talking point's first line to say, first answer and first question, then the rest, up to the limit", () => {
    const c = cram({ themes: [talk('A'), talk('B')] });
    expect(talkLessonLines(c).map((l) => l.text)).toEqual(['A say 1', 'B say 1', 'A answer 1', 'B answer 1', 'A ask 1']);
    expect(talkLessonLines(c)).toHaveLength(LESSON_TALK_LINES);
    // A talking point kept before there were answers, or a line too long to send, is fine.
    const old = cram({ themes: [{ title: 'Old', questions: [{ text: 'x'.repeat(201), english: 'long' }, { text: 'ok', english: 'ok' }] }] });
    expect(talkLessonLines(old)).toEqual([{ text: 'ok', english: 'ok' }]);
    expect(talkLessonLines(cram())).toEqual([]);
  });
  it("makes Listen's lesson from the talking points' lines, then the shakiest words, within the limit", () => {
    const notes = Array.from({ length: 14 }, (_, i) => thai(`n${i}`, `w${i}`));
    const c = cram({ themes: [talk('A')], rounds: [round(WED, ['n0', 'n13'], ['n13'])] });
    const got = cramLessonPhrases(c, notes, 'th', CLOCK);
    expect(got.lines).toEqual(['A say 1', 'A answer 1', 'A ask 1', 'A say 2', 'A answer 2']);
    expect(got.noteIds[0]).toBe('n13');
    expect(got.phrases).toHaveLength(15);
    expect(got.noteIds).toHaveLength(10);
  });
  it("sets a lesson or a rehearsal in the one talking point, else what the cram is for, else the first one's title", () => {
    expect(talkScene(cram({ themes: [talk('Race day')] }))).toBe('Race day');
    expect(talkScene(cram({ name: 'Half marathon', themes: [talk('A'), talk('B')] }))).toBe('Half marathon');
    expect(talkScene(cram({ name: 'Thai lesson', untitled: true, themes: [talk('A'), talk('B')] }))).toBe('A');
    expect(talkScene(cram({ name: 'Thai lesson' }))).toBe('Thai lesson');
  });
  it("writes Read a text on what the cram is for, and leaves an untitled cram with no talking point to the caller's own idea", () => {
    expect(cramTextTopic(cram({ name: 'Half marathon' }))).toBe('Half marathon');
    expect(cramTextTopic(cram({ themes: [talk('Race day')] }))).toBe('Race day');
    expect(cramTextTopic(cram({ name: 'Thai lesson', untitled: true, themes: [talk('A'), talk('B')] }))).toBe('A');
    expect(cramTextTopic(cram({ name: 'Thai lesson', untitled: true }))).toBeUndefined();
    expect(cramTextTopic(cram({ name: `  ${'x'.repeat(200)}  ` }))).toHaveLength(150);
  });
  it('says what a talking point holds', () => {
    expect(talkSummary(talk('A'))).toBe('2 to say · 2 they may ask · 2 to ask');
    expect(talkSummary({ questions: [1], expects: null, says: null })).toBe('1 to ask');
  });
  it('lists what was prepared for the tutor, labeled', () => {
    const lines = preparedLines(cram({ themes: [talk('A', { expects: [talk('A').expects![0]], questions: [talk('A').questions[0]], says: [talk('A').says![0]] })] }));
    expect(lines).toEqual(['Topic: A', "You'll say: A say 1", 'You ask: A ask 1', 'They may ask you: A q1 (your answer: A answer 1)']);
    expect(preparedLines(cram())).toEqual([]);
  });
  it('takes a talking point out, edits a line to say and checks off its questions', () => {
    const c = cram({ themes: [talk('A', { unknown: [{ word: 'x', english: '' }] }), talk('B')] });
    expect(withoutTalk(c, 'A').themes?.map((t) => t.title)).toEqual(['B']);
    const edited = withTalkLine(c, 'A', 1, { text: 'new', english: 'New.' }).themes![0];
    expect(edited.says).toEqual([{ text: 'A say 1', english: 's1' }, { text: 'new', english: 'New.' }]);
    expect(edited.unknown).toBeUndefined();
    // A line that isn't there changes nothing.
    expect(withTalkLine(c, 'A', 5, { text: 'new', english: 'New.' })).toEqual(c);
    const asked = withTalkAsked(c, 'A', 'A ask 1', true);
    expect(asked.themes![0].asked).toEqual(['A ask 1']);
    expect(withTalkAsked(asked, 'A', 'A ask 1', false).themes![0].asked).toEqual([]);
    expect(asked.themes![1].asked).toBeUndefined();
  });
});

describe('a talking point kept with a story', () => {
  it('reads the story as its one line to say', () => {
    const story = { text: 'ผมวิ่ง', english: 'I ran.' };
    const json = JSON.stringify({ ...cram(), themes: [{ title: 'Race', questions: [], story }] });
    expect(parseCram(json)?.themes).toEqual([{ title: 'Race', questions: [], says: [story] }]);
    const both = JSON.stringify({ ...cram(), themes: [{ title: 'Race', questions: [], says: [story], story: { text: 'old', english: 'old' } }] });
    expect(parseCram(both)?.themes?.[0].says).toEqual([story]);
  });
});

describe('cramNextStep', () => {
  // The cram is on Friday 20 November; the study day starts at 4.
  const H = 4;
  const all = { canListen: true, canRehearse: true, newToStart: 0 };
  const on = (day: number, hour = 10) => new Date(2026, 10, day, hour);
  const solid = (ids: string[]) => [round(on(16), ids), round(on(17), ids)];
  it('asks to plan a cram with nothing in it', () => {
    expect(cramNextStep(cram(), [], on(16), H, all)).toEqual({ kind: 'plan' });
    expect(cramNextStep(cram({ phrases: [{ text: 'x', english: 'x' }] }), [], on(16), H, all).kind).toBe('practice');
    // A question for the tutor, or a card being written, is a plan too.
    expect(cramNextStep(cram({ questions: [{ id: 'q', text: 'x' }] }), [], on(16), H, all).kind).not.toBe('plan');
    expect(cramNextStep(cram({ requested: [{ text: 'x', english: 'x' }] }), [], on(16), H, all).kind).not.toBe('plan');
  });
  it('practices first while a word is not solid and no round was done today', () => {
    expect(cramNextStep(cram(), ['a'], on(16), H, all)).toEqual({ kind: 'practice' });
    expect(cramNextStep(cram({ rounds: [round(on(16, 8), ['a'], ['a'])] }), ['a'], on(16), H, all)).toEqual({ kind: 'done', tomorrow: 'practice' });
    // A round from before the day started (3 AM is still the day before) doesn't count for today.
    expect(cramNextStep(cram({ rounds: [round(on(16, 3), ['a'], ['a'])] }), ['a'], on(16), H, all).kind).toBe('practice');
  });
  it('listens two days out and rehearses the day before, each until opened that day', () => {
    const c = cram({ rounds: solid(['a']) });
    expect(cramNextStep(c, ['a'], on(18), H, all)).toEqual({ kind: 'listen' });
    expect(cramNextStep({ ...c, listenedOn: '2026-11-18' }, ['a'], on(18), H, all)).toEqual({ kind: 'done', tomorrow: 'rehearse' });
    expect(cramNextStep(c, ['a'], on(19), H, all)).toEqual({ kind: 'rehearse' });
    expect(cramNextStep({ ...c, rehearsedOn: '2026-11-19' }, ['a'], on(19), H, all)).toEqual({ kind: 'done', tomorrow: 'lesson' });
    expect(cramNextStep(c, ['a'], on(16), H, all)).toEqual({ kind: 'done', tomorrow: 'practice' });
    expect(cramNextStep(c, ['a'], on(17), H, all)).toEqual({ kind: 'done', tomorrow: 'listen' });
  });
  it('falls back to what Read & Listen offers, and to practice without it', () => {
    const c = cram({ rounds: solid(['a']) });
    expect(cramNextStep(c, ['a'], on(19), H, { canListen: true, canRehearse: false, newToStart: 0 }).kind).toBe('listen');
    expect(cramNextStep(c, ['a'], on(18), H, { canListen: false, canRehearse: true, newToStart: 0 }).kind).toBe('rehearse');
    expect(cramNextStep(c, ['a'], on(18), H, { canListen: false, canRehearse: false, newToStart: 0 })).toEqual({ kind: 'done', tomorrow: 'practice' });
  });
  it('starts the lesson on the day, with practice beside it while words are to go', () => {
    expect(cramNextStep(cram(), ['a'], on(20), H, all)).toEqual({ kind: 'lesson', practiceToo: true });
    expect(cramNextStep(cram({ rounds: solid(['a']) }), ['a'], on(20), H, all)).toEqual({ kind: 'lesson', practiceToo: false });
    expect(cramNextStep(cram({ rounds: solid(['a']) }), ['a'], on(21, 2), H, all).kind).toBe('lesson');
  });
  it('asks how it went once the day is over, and after it is finished', () => {
    expect(cramNextStep(cram(), ['a'], on(21, 5), H, all)).toEqual({ kind: 'finish' });
    expect(cramNextStep(cram({ finishedAt: on(20, 20).toISOString() }), ['a'], on(20, 21), H, all)).toEqual({ kind: 'finish' });
  });
});

describe('the Next card', () => {
  it('says what each step asks for', () => {
    const c = cram({ themes: [talk('Race day')] });
    expect(cramStepText({ kind: 'plan' }, c, [], 'Thai', CLOCK)).toMatchObject({ headline: 'Plan the lesson', action: 'Plan' });
    // With a talking point, practice goes by its lines; with none, by its words.
    expect(cramStepText({ kind: 'practice' }, c, ['a', 'b'], 'Thai', CLOCK)).toMatchObject({ headline: 'Practice 6 lines', action: 'Practice' });
    expect(cramStepText({ kind: 'practice' }, cram(), ['a', 'b'], 'Thai', CLOCK)).toMatchObject({ headline: 'Practice 2 words', action: 'Practice' });
    expect(cramStepText({ kind: 'listen' }, c, ['a'], 'Thai', CLOCK).action).toBeUndefined();
    expect(cramStepText({ kind: 'rehearse' }, c, ['a'], 'Thai', CLOCK).help).toBe('Claude asks about Race day, and you try your answers.');
    expect(cramStepText({ kind: 'lesson', practiceToo: true }, c, ['a'], 'Thai', CLOCK)).toMatchObject({ help: '1 talking point, 6 lines.', action: 'Start the lesson', secondary: 'Practice 6 lines' });
    expect(cramStepText({ kind: 'finish' }, c, ['a'], 'Thai', CLOCK)).toMatchObject({ action: 'Check off lines' });
    expect(cramStepText({ kind: 'finish' }, cram(), ['a'], 'Thai', CLOCK)).toMatchObject({ action: 'Check off words' });
    expect(cramStepText({ kind: 'lesson', practiceToo: false }, c, ['a'], 'Thai', CLOCK).secondary).toBeUndefined();
    expect(cramStepText({ kind: 'done', tomorrow: 'rehearse' }, c, ['a'], 'Thai', CLOCK)).toMatchObject({ help: 'Tomorrow: Rehearse with Claude.', secondary: 'Practice again' });
  });
  it('counts what the lesson holds', () => {
    // Practiced by its lines: the lines, phrases among them, and no words, as lesson mode shows it.
    expect(lessonContents({ themes: [talk('A')], questions: [{ id: 'q', text: 'x' }], phrases: [{ text: 'p', english: 'p' }] }, 3, 'Thai')).toBe('1 talking point, 1 question about Thai, 7 lines.');
    expect(lessonContents({ phrases: [{ text: 'p', english: 'p' }] }, 3, 'Thai')).toBe('1 phrase, 3 words.');
    expect(lessonContents({}, 1, undefined)).toBe('1 word.');
    expect(lessonContents({ questions: [{ id: 'q', text: 'x' }] }, 0, 'Thai')).toBe('1 question about Thai.');
  });
  it('offers Practice again to a cram practiced by its lines with no words of its own', () => {
    const c = cram({ themes: [talk('Race day')] });
    expect(hasPractice(c, [])).toBe(true);
    expect(hasPractice(cram({ questions: [{ id: 'q', text: 'x' }] }), [])).toBe(false);
    expect(cramStepText({ kind: 'done', tomorrow: 'practice' }, c, [], 'Thai', CLOCK).secondary).toBe('Practice again');
  });
  it("doesn't send a cram with only questions back to planning tomorrow", () => {
    const c = cram({ questions: [{ id: 'q', text: 'x' }] });
    expect(cramNextStep(c, [], new Date(2026, 10, 16, 10), H, { canListen: false, canRehearse: false, newToStart: 0 })).toEqual({ kind: 'done', tomorrow: undefined });
    expect(cramStepText({ kind: 'done' }, c, [], 'Thai', CLOCK).help).toBe('Nothing more to do today.');
  });
  it('puts each step in its stage', () => {
    expect(['plan', 'practice', 'listen', 'rehearse', 'done', 'lesson', 'finish'].map((kind) => stageOf({ kind } as never))).toEqual(['plan', 'prepare', 'prepare', 'prepare', 'prepare', 'lesson', 'wrap']);
  });
});

describe('capTarget', () => {
  it('is the day before the cram, and tomorrow for a cram tomorrow', () => {
    expect([1, 2, 3, 7].map(capTarget)).toEqual([1, 1, 2, 6]);
  });
  it("names the weekday the page says words come up by", () => {
    expect(reviewByDay(cram(), WED, H)).toBe('Thursday');
    // Tomorrow's cram can't go earlier than tomorrow.
    expect(reviewByDay(cram(), new Date(2026, 10, 19, 9), H)).toBe('Friday');
  });
});

describe('solid words go stale', () => {
  const ids = ['a'];
  const passes = (at: Date) => cram({ rounds: [round(at, ids), round(at, ids)] });
  it(`stay solid for ${SOLID_FRESH_DAYS} study days after the pass that made them so, which a lesson a couple of days away never outlasts`, () => {
    const made = new Date(2026, 10, 18, 9);
    const at = (days: number) => ({ now: new Date(2026, 10, 18 + days, 9), dayStartsAtHour: H });
    expect(practiceProgress(passes(made), ids, at(0)).solid).toEqual(ids);
    expect(practiceProgress(passes(made), ids, at(2)).solid).toEqual(ids);
    expect(practiceProgress(passes(made), ids, at(SOLID_FRESH_DAYS)).solid).toEqual(ids);
    expect(practiceProgress(passes(made), ids, at(SOLID_FRESH_DAYS + 1))).toEqual({ solid: [], toGo: ids });
  });
  it('count the study day, not midnight: 3 AM still belongs to the day before', () => {
    const made = new Date(2026, 10, 18, 22);
    expect(practiceProgress(passes(made), ids, { now: new Date(2026, 10, 22, 3), dayStartsAtHour: H }).solid).toEqual(ids);
    expect(practiceProgress(passes(made), ids, { now: new Date(2026, 10, 22, 5), dayStartsAtHour: H }).solid).toEqual([]);
  });
  it('bring a refresher round back on the next card for a cram further out', () => {
    const far = (over: Partial<Cram>) => cram({ date: '2026-11-30', ...over });
    const c = far({ rounds: [round(new Date(2026, 10, 18, 9)), round(new Date(2026, 10, 18, 9, 10))] });
    expect(cramNextStep(c, ['a'], new Date(2026, 10, 19, 9), H, { canListen: true, canRehearse: true, newToStart: 0 }).kind).toBe('done');
    expect(cramNextStep(c, ['a'], new Date(2026, 10, 23, 9), H, { canListen: true, canRehearse: true, newToStart: 0 }).kind).toBe('practice');
  });
});

describe('cramNewCards', () => {
  const words = (n: number, tag = 'cram::thai-lesson-2026-11-20') => Array.from({ length: n }, (_, i) => note(`n${i}`, [tag]));
  const cardOf = (n: Note, over: Partial<Card['sched']> = {}): Card => {
    const [c] = makeCards(n, WED);
    return { ...c, id: `c-${n.id}`, noteId: n.id, sched: { ...c.sched, ...over } };
  };
  const run = (c: Cram, ns: Note[], cards: Card[], introducedToday: string[] = [], now = WED) =>
    cramNewCards({ crams: [c], notes: ns, cards, introducedToday: new Set(introducedToday), now, dayStartsAtHour: H });

  it('takes all of a cram two days out that is made of new words: today to introduce, then a day to review', () => {
    // Friday's cram on Wednesday: tomorrow is for the review, so every new word comes today, in the cram's order.
    const ns = words(8);
    expect([...run(cram(), ns, ns.map((n) => cardOf(n))).first]).toEqual(ns.map((n) => `c-${n.id}`));
  });
  it('never takes more than the daily most, so a very large cram finishes the next day', () => {
    const ns = words(CRAM_NEW_MAX_PER_DAY + 7);
    expect(run(cram(), ns, ns.map((n) => cardOf(n))).first.size).toBe(CRAM_NEW_MAX_PER_DAY);
  });
  it('takes everything for a cram tomorrow or today', () => {
    const ns = words(6);
    const cards = ns.map((n) => cardOf(n));
    expect(run(cram({ date: '2026-11-19' }), ns, cards).first.size).toBe(6);
    expect(run(cram({ date: '2026-11-18' }), ns, cards).first.size).toBe(6);
  });
  it("spreads a longer cram's new words over the days left, less what was started today", () => {
    const ns = words(12);
    const far = cram({ date: '2026-11-22' }); // Sunday: introduce by Saturday, 3 days from Wednesday
    const cards = ns.map((n) => cardOf(n));
    expect(run(far, ns, cards).first.size).toBe(4);
    // Two answered already today (no longer new): 2 + 10 left over 3 days is 4 a day, so 2 more.
    const started = cards.map((c, i) => (i < 2 ? { ...c, sched: { ...c.sched, state: 1 } } : c));
    const got = run(far, ns, started, ['c-n0', 'c-n1']);
    expect(got.first.size).toBe(2);
    expect([...got.introduced]).toEqual(['c-n0', 'c-n1']);
  });
  it('leaves out words already studied, skill cards, suspended cards and crams that are over or finished', () => {
    const ns = [...words(3), note('skill', ['cram::thai-lesson-2026-11-20', 'skill'])];
    const cards = [cardOf(ns[0], { state: 2 }), cardOf(ns[1]), { ...cardOf(ns[2]), suspended: true }, cardOf(ns[3])];
    expect([...run(cram(), ns, cards).first]).toEqual(['c-n1']);
    expect(run(cram({ finishedAt: WED.toISOString() }), ns, cards).first.size).toBe(0);
    expect(run(cram(), ns, cards, [], new Date(2026, 10, 21, 9)).first.size).toBe(0);
  });
});

describe('the start step and readiness', () => {
  const can = { canListen: true, canRehearse: true };
  const on = (day: number) => new Date(2026, 10, day, 10);
  it('leads with starting the new words Review offers, until the day itself', () => {
    expect(cramNextStep(cram(), ['a'], on(18), H, { ...can, newToStart: 4 })).toEqual({ kind: 'start', starting: 4, alsoPractice: true });
    expect(cramNextStep(cram(), [], on(18), H, { ...can, newToStart: 2 }).kind).toBe('plan');
    expect(cramNextStep(cram({ phrases: [{ text: 'x', english: 'y' }] }), [], on(18), H, { ...can, newToStart: 2 })).toEqual({ kind: 'start', starting: 2, alsoPractice: true });
    // Once today's share is started nothing is offered, so the card moves on to practice.
    expect(cramNextStep(cram(), ['a'], on(18), H, { ...can, newToStart: 0 }).kind).toBe('practice');
    // The lesson's own day is the lesson, and a finished cram stays finished.
    expect(cramNextStep(cram(), ['a'], on(20), H, { ...can, newToStart: 4 }).kind).toBe('lesson');
    expect(cramNextStep(cram({ finishedAt: on(21).toISOString() }), ['a'], on(18), H, { ...can, newToStart: 4 }).kind).toBe('finish');
  });
  it('says how many to start and what it does, with practice beside it only when there is something to practice', () => {
    const clock = { now: on(18), dayStartsAtHour: H };
    expect(cramStepText({ kind: 'start', starting: 4, alsoPractice: true }, cram(), ['a', 'b'], 'Thai', clock)).toMatchObject({ headline: 'Start 4 new words', action: 'Open the deck', secondary: 'Practice 2 words' });
    expect(cramStepText({ kind: 'start', starting: 1, alsoPractice: false }, cram(), [], 'Thai', clock)).toMatchObject({ headline: 'Start 1 new word' });
    expect(cramStepText({ kind: 'start', starting: 1, alsoPractice: false }, cram(), [], 'Thai', clock).secondary).toBeUndefined();
  });
  it('counts solid, started-but-not-solid and never-started words, which add up to the cram', () => {
    const ids = ['a', 'b', 'c', 'd'];
    const practiced = ['a', 'b', 'c'];
    const c = cram({ rounds: [round(on(18), practiced), round(on(18), practiced)] });
    expect(cramReadiness(c, ids, new Set(['d']), { now: on(18), dayStartsAtHour: H })).toEqual({ unit: 'word', total: 4, solid: 3, toPractice: 0, unseen: 1 });
    // With nothing practiced yet, the words started are all still to practice.
    expect(cramReadiness(cram(), ids, new Set(['c', 'd']), { now: on(18), dayStartsAtHour: H })).toEqual({ unit: 'word', total: 4, solid: 0, toPractice: 2, unseen: 2 });
    expect(readinessText({ unit: 'word', total: 14, solid: 9, toPractice: 1, unseen: 4 })).toBe('9 ready · 1 to practice · 4 new to start');
    expect(readinessText({ unit: 'word', total: 3, solid: 3, toPractice: 0, unseen: 0 })).toBe('3 ready');
  });
  it('finds what is unseen, what is offered today and the deck to open', () => {
    const ns = ['a', 'b', 'c'].map((id, i) => ({ ...note(id, ['cram::thai-lesson-2026-11-20']), deck: i < 2 ? 'Thai::Words' : 'Thai::Other' }));
    const cards = ns.map((n) => ({ ...makeCards(n, WED)[0], id: `c-${n.id}`, noteId: n.id }));
    const got = cramStarting(cram(), ns, cards, new Set(), { now: WED, dayStartsAtHour: H });
    expect(got.offered).toBe(3);
    expect([...got.unseen]).toEqual(['a', 'b', 'c']);
    expect(got.deck).toBe('Thai::Words');
    // One started today: no longer unseen, and not offered again.
    const started = cards.map((c, i) => (i === 0 ? { ...c, sched: { ...c.sched, state: 1 } } : c));
    const after = cramStarting(cram(), ns, started, new Set(['c-a']), { now: WED, dayStartsAtHour: H });
    expect([...after.unseen]).toEqual(['b', 'c']);
    expect(after.offered).toBe(2);
    expect(cramStarting(cram({ finishedAt: WED.toISOString() }), ns, cards, new Set(), { now: WED, dayStartsAtHour: H }).deck).toBeUndefined();
  });
});

describe('practicing by line', () => {
  const lesson = (over: Partial<Cram> = {}) => cram({ themes: [talk('Work')], phrases: [{ text: 'อร่อยมาก', english: 'Really tasty' }], ...over });
  const ids = (c: Cram) => cramLines(c).map((l) => l.id);

  it('lists each talking point\'s lines to say, answers and questions, then the phrases, once each', () => {
    const lines = cramLines(lesson());
    expect(lines.map((l) => [l.kind, l.text])).toEqual([
      ['say', 'Work say 1'], ['say', 'Work say 2'], ['answer', 'Work answer 1'], ['answer', 'Work answer 2'], ['ask', 'Work ask 1'], ['ask', 'Work ask 2'], ['phrase', 'อร่อยมาก'],
    ]);
    expect(lines[2]).toMatchObject({ talk: 'Work', question: { text: 'Work q1' } });
    expect(lines[6].id).toBe('phrase:อร่อยมาก');
    // The same line twice is one line, and a line with no English isn't one to practice.
    const twice = cram({ themes: [talk('Work', { says: [{ text: 'Work ask 1', english: 'x' }, { text: 'no english', english: '' }] })] });
    expect(cramLines(twice).filter((l) => l.text === 'Work ask 1')).toHaveLength(1);
    expect(cramLines(twice).some((l) => l.text === 'no english')).toBe(false);
  });

  it('goes by lines once there is a talking point, and by words (phrases beside them) before', () => {
    expect(practiceItems(lesson(), ['a'])).toEqual({ ids: ids(lesson()), unit: 'line' });
    expect(practiceItems(cram({ phrases: [{ text: 'p', english: 'p' }] }), ['a'])).toEqual({ ids: ['a'], unit: 'word' });
    expect(practiceWords(cram({ phrases: [{ text: 'p', english: 'p' }] }), ['a'], CLOCK)).toEqual(['a', 'phrase:p']);
  });

  it('practices the lines not ready yet, and counts them as the meter does', () => {
    const all = ids(lesson());
    const c = lesson({ rounds: [round(WED, all, ['line:work say 1']), round(WED, all, [])] });
    expect(practiceWords(c, ['a'], CLOCK)).toEqual(['line:work say 1']);
    expect(practiceLabel(c, ['a'], CLOCK)).toBe('Practice 1 line');
    expect(practiceSummary(c, ['a'], CLOCK)).toBe('6 of 7 lines ready.');
    expect(cramReadiness(c, ['a'], new Set(['a']), CLOCK)).toEqual({ unit: 'line', total: 7, solid: 6, toPractice: 1, unseen: 0 });
    expect(readinessText(cramReadiness(c, ['a'], new Set(), CLOCK))).toBe('6 ready · 1 to practice');
    // A word missed in practice doesn't hold the cram back once it goes by lines.
    const clean = lesson({ rounds: [round(WED, all), round(WED, all)] });
    expect(practiceWords(clean, ['a'], CLOCK)).toEqual(all);
    expect(cramNextStep(clean, ['a'], new Date(2026, 10, 19, 9), H, { canListen: false, canRehearse: false, newToStart: 0 }).kind).toBe('done');
    expect(cramNextStep(c, ['a'], new Date(2026, 10, 19, 9), H, { canListen: false, canRehearse: false, newToStart: 0 }).kind).toBe('practice');
  });

  it('checks a line off where lesson mode reads it, and back', () => {
    const c = lesson();
    const [say, , answer, , ask, , phrase] = cramLines(c);
    let marked = [say, answer, ask, phrase].reduce((x, l) => withLineSaid(x, l, true), c);
    expect(marked.saidLines).toEqual([say.id, answer.id]);
    expect(marked.themes?.[0].asked).toEqual(['Work ask 1']);
    expect(marked.usedPhrases).toEqual(['อร่อยมาก']);
    expect([say, answer, ask, phrase].every((l) => lineSaid(marked, l))).toBe(true);
    expect(linesSaid(marked)).toEqual({ said: 4, total: 7 });
    marked = withLineSaid(withLineSaid(marked, ask, false), say, false);
    expect(lineSaid(marked, ask) || lineSaid(marked, say)).toBe(false);
    // Checking the same line twice keeps it once.
    expect(withLineSaid(withLineSaid(c, say, true), say, true).saidLines).toEqual([say.id]);
  });

  it('carries the lines not said into the next cram, and no words', () => {
    const c = lesson();
    const [say, , answer, answer2, ask, ask2, phrase] = cramLines(c);
    const said = [say, answer, answer2, ask, ask2, phrase].reduce((x, l) => withLineSaid(x, l, true), c);
    const done = finished(said, ['a', 'b'], ['a'], WED);
    expect(done).toMatchObject({ used: [], unused: [] });
    expect(leftoverOf(done)).toEqual({ talks: [{ title: 'Work', questions: [], says: [{ text: 'Work say 2', english: 's2' }] }], phrases: [] });
    expect(carryOver([done], new Set(['a', 'b']))).toEqual({ from: done, noteIds: [], talks: leftoverOf(done).talks, phrases: [], questions: [] });
    // All said: nothing to carry.
    const everything = cramLines(c).reduce((x, l) => withLineSaid(x, l, true), c);
    expect(carryOver([finished(everything, ['a'], [], WED)], new Set(['a']))).toBeUndefined();
  });

  it('keeps said lines and lesson notes through a save', () => {
    const c = lesson({ saidLines: ['line:work say 1'], lessonNotes: 'Tutor said use เพิ่ง before the verb.' });
    expect(parseCram(JSON.stringify(c))).toMatchObject({ saidLines: ['line:work say 1'], lessonNotes: 'Tutor said use เพิ่ง before the verb.' });
    expect(parseCram(JSON.stringify({ ...c, saidLines: 'x', lessonNotes: 3 }))).toMatchObject({ saidLines: undefined, lessonNotes: undefined });
  });
});
