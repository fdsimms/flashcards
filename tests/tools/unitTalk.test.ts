import { describe, expect, it } from 'vitest';
import type { ReplyCheck } from '../../src/reader/api';
import { COURSES, courseProgress, type CourseCardState, type CourseProgress } from '../../src/tools/courses';
import {
  barWidths, changedLine, isTalkQuestion, isTalkStep, mistakesAfter, nextTalk, parseTalkSets, replyLines, sameReply, TALK_CARDS, talkKey, talkLines, talkPlaces, talkRating, talkSet, talksWanted, talkUnit, TALKS_ASKED,
  type TalkCardPlace, type TalkQuestion,
} from '../../src/tools/unitTalk';
import { LISTENING, REPLYING } from '../support/talks';

/** The question said with another first line, so it's another question. */
const said = (text: string): TalkQuestion => ({ ...REPLYING, opener: { ...REPLYING.opener, text } });
const KEYS = (q: readonly TalkQuestion[]) => q.map(talkKey);

describe('the cards', () => {
  it('are two per unit of every course, titled as the unit is', () => {
    const units = Object.values(COURSES).flat().length;
    expect(TALK_CARDS).toHaveLength(units * 2);
    expect(TALK_CARDS.every(isTalkStep)).toBe(true);
    expect(new Set(TALK_CARDS.map((c) => c.id)).size).toBe(TALK_CARDS.length);
    const family = COURSES.th!.find((u) => u.id === 'th-family')!;
    expect(TALK_CARDS.filter((c) => c.unit === 'th-family').map((c) => [c.id, c.language, c.title])).toEqual([['listening-th-family', 'th', family.title], ['replying-th-family', 'th', family.title]]);
  });

  it('say on the computer what to practice there, with the scene as it is written', () => {
    const eve = Object.values(COURSES).flat().find((u) => u.scene.startsWith("New Year's Eve"))!;
    expect(TALK_CARDS.filter((c) => c.unit === eve.id).map((c) => c.selfCheck)).toEqual([
      `${eve.scene}. Listen to something short on this, then say in English what it was about.`,
      `Imagine this scene. ${eve.scene}. Think of two things someone could say to you there, and answer each aloud.`,
    ]);
  });
});

describe('nextTalk', () => {
  const set = ['a', 'b', 'c'].map(said);
  it('asks each one in turn, then the one asked longest ago', () => {
    expect(nextTalk(set, [])).toBe(set[0]);
    expect(nextTalk(set, KEYS([set[0]]))).toBe(set[1]);
    expect(nextTalk(set, KEYS([set[1], set[0], set[2]]))).toBe(set[1]);
    // Asked again since: its latest time counts.
    expect(nextTalk(set, KEYS([set[1], set[0], set[2], set[1]]))).toBe(set[0]);
    expect(nextTalk([], [])).toBeUndefined();
  });
});

describe('what the server sent', () => {
  it('becomes the questions of its card, leaving out one that is not whole', () => {
    expect(talkSet('listening', 'th-family', { conversations: [LISTENING.talk, { ...LISTENING.talk, lines: [] }] })).toEqual([LISTENING]);
    expect(talkSet('replying', 'th-family', { openers: [REPLYING.opener, { ...REPLYING.opener, text: '' }] })).toEqual([REPLYING]);
    expect(talkSet('replying', 'th-family', {})).toEqual([]);
  });

  it('is only asked when the answer, the line with it and every speaker are there', () => {
    const talk = (over: object) => ({ ...LISTENING, talk: { ...LISTENING.talk, ...over } });
    expect(isTalkQuestion(LISTENING)).toBe(true);
    expect([{ answer: 3 }, { line: 2 }, { line: undefined }, { question: '' }, { choices: ['Her mom'] }, { people: [LISTENING.talk.people[0]] }].map((o) => isTalkQuestion(talk(o)))).toEqual(Array(6).fill(false));
    expect(isTalkQuestion(null)).toBe(false);
    expect(isTalkQuestion({ ...REPLYING, unit: undefined })).toBe(false);
  });

  it('is read back from the phone, dropping what this version cannot ask', () => {
    const saved = JSON.parse(JSON.stringify({ 'listening-th-family': [LISTENING, { kind: 'listening' }], 'replying-th-family': [{}], other: 'x' }));
    expect(parseTalkSets(saved)).toEqual({ 'listening-th-family': [LISTENING] });
    expect(parseTalkSets(null)).toEqual({});
  });
});

describe('what a card says', () => {
  it('is each line in its speaker\'s voice, and the example in the voice from Settings', () => {
    expect(talkLines(LISTENING).map((l) => l.voice)).toEqual(['th-TH-PremwadeeNeural', 'th-TH-NiwatNeural']);
    expect(talkLines(REPLYING)).toEqual([
      { text: REPLYING.opener.text, voice: 'th-TH-PremwadeeNeural' }, { text: REPLYING.opener.reply, voice: 'th-TH-PremwadeeNeural' }, { text: REPLYING.opener.example },
    ]);
  });

  it('is hidden behind bars as long as the lines are', () => {
    const [short, long] = barWidths([{ text: 'aaaa' }, { text: 'aaaaaaaaaaaaaaaa' }]);
    expect(long).toBe(92);
    expect(short).toBeGreaterThan(30);
    expect(short).toBeLessThan(long);
  });
});

describe('talkUnit', () => {
  it('fits what the server takes, for every unit', () => {
    for (const unit of Object.values(COURSES).flat()) {
      const sent = talkUnit(unit);
      expect(sent.title.length, unit.id).toBeLessThanOrEqual(120);
      expect(Math.max(sent.goal.length, sent.scene.length), unit.id).toBeLessThanOrEqual(300);
      expect(sent.points!.length, unit.id).toBeLessThanOrEqual(20);
      expect(sent.words!.length, unit.id).toBeLessThanOrEqual(80);
    }
  });
});

describe('which cards the server writes for next', () => {
  const none = () => false;
  const card = (stepId: string, over: Partial<TalkCardPlace> = {}): TalkCardPlace => ({ stepId, language: 'th', live: false, soon: true, ...over });
  const units = COURSES.th!.map((u) => u.id);

  it('is one already in Review first, then the ones that start soon in the course\'s order', () => {
    const cards = [card(`replying-${units[1]}`), card(`listening-${units[1]}`), card(`listening-${units[5]}`, { live: true, soon: false }), card(`listening-${units[9]}`, { soon: false })];
    expect(talksWanted(cards, none)).toEqual([`listening-${units[5]}`, `listening-${units[1]}`, `replying-${units[1]}`]);
    expect(talksWanted(cards, (id) => id === `listening-${units[5]}`)).toEqual([`listening-${units[1]}`, `replying-${units[1]}`]);
  });

  it('is a few at a time for each language, and none for a unit no course has', () => {
    const all = units.map((u) => card(`listening-${u}`));
    expect(talksWanted([...all, card(`listening-${COURSES.pl![0].id}`, { language: 'pl' })], none)).toEqual([...units.slice(0, TALKS_ASKED).map((u) => `listening-${u}`), `listening-${COURSES.pl![0].id}`]);
    expect(talksWanted([card('listening-th-gone')], none)).toEqual([]);
  });

  it('is the first unit\'s, then a unit ahead of the words being learned', () => {
    const p = courseProgress('th', 'Thai', [], [], new Set())!;
    const course = (started: number, state: CourseCardState): CourseProgress => ({
      ...p, units: p.units.map((u, i) => ({ ...u, started: i < started ? u.words.length : 0, talks: u.talks.map((t) => ({ ...t, state })) })),
    });
    const soon = (started: number) => [...new Set(talkPlaces([course(started, 'waiting')]).filter((c) => c.soon).map((c) => units.findIndex((u) => c.stepId.endsWith(u))))];
    expect(soon(0)).toEqual([0]);
    expect(soon(2)).toEqual([0, 1, 2]);
    expect(talkPlaces([course(1, 'waiting')])[0]).toEqual({ stepId: `listening-${units[0]}`, language: 'th', live: false, soon: true });
    expect(talkPlaces([course(1, 'learning')])[0].live).toBe(true);
    // Not in the deck, or stopped by the learner: nothing is written for it.
    expect(talkPlaces([course(1, 'none')])).toEqual([]);
    expect(talkPlaces([course(1, 'stopped')])).toEqual([]);
  });
});

const check = (over: Partial<ReplyCheck>): ReplyCheck => ({ said: 'x', right: true, corrected: 'x', corrected_english: 'x', note: '', missed: false, reply: 'x', reply_english: 'x', mistake: null, correction: null, ...over });

describe('talkRating', () => {
  it('outlines Good for the right choice, and Again for a wrong one or I don\'t know', () => {
    expect([1, 0, -1].map((picked) => talkRating(LISTENING, { picked }))).toEqual([3, 1, 1]);
    expect(talkRating(LISTENING, {})).toBeUndefined();
  });
  it('outlines Again only for a mistake in what the unit teaches, or a reply that didn\'t answer the line', () => {
    expect(talkRating(REPLYING, { reply: { said: 'x', check: check({}) } })).toBe(3);
    expect(talkRating(REPLYING, { reply: { said: 'x', check: check({ right: false }) } })).toBe(3);
    expect(talkRating(REPLYING, { reply: { said: 'x', check: check({ right: false, missed: true }) } })).toBe(1);
    expect(talkRating(REPLYING, { reply: { said: 'x', check: check({ missed: true }) } })).toBe(1);
    // Said to be no mistake, which can be taken back.
    expect([true, false].map((dismissed) => talkRating(REPLYING, { reply: { said: 'x', check: check({ right: false, missed: true }), dismissed } }))).toEqual([3, 1]);
  });
  it('outlines nothing when nobody checked the reply, or only the example was shown', () => {
    expect(talkRating(REPLYING, { reply: { said: 'x', problem: "You're offline." } })).toBeUndefined();
    expect(talkRating(REPLYING, { reply: {} })).toBeUndefined();
  });
});

describe('what a Replying card shows as the answer', () => {
  const WROTE = 'ทรายครับขอบคุณนะครับ';
  const TAKEN = 'ใส่ครับ ขอบคุณนะครับ';
  it('shows what the phone wrote and what it was taken as, when Claude read a word as another one', () => {
    expect(replyLines({ said: TAKEN, spoken: true, wrote: WROTE, check: check({ said: TAKEN, corrected: TAKEN }) })).toEqual([
      { label: 'Your phone wrote', text: WROTE, quiet: true },
      { label: 'Taken as', text: TAKEN },
    ]);
  });
  it('is one line when only the spaces, punctuation or capitals differ', () => {
    expect(replyLines({ said: 'Tak, poproszę.', spoken: true, wrote: 'tak poproszę', check: check({}) })).toEqual([{ label: 'You said', text: 'Tak, poproszę.' }]);
    expect(replyLines({ said: TAKEN, spoken: true, wrote: TAKEN.replaceAll(' ', ''), check: check({}) })).toEqual([{ label: 'You said', text: TAKEN }]);
  });
  it('calls an answer nobody could make out the phone\'s words, not the learner\'s', () => {
    expect(replyLines({ said: WROTE, spoken: true, wrote: WROTE, check: check({ said: WROTE, right: false, corrected: '', missed: true }) })).toEqual([{ label: 'Your phone wrote', text: WROTE }]);
  });
  it('is what they said once put right by typing, or when nobody checked it, and what they wrote when it was only typed', () => {
    expect(replyLines({ said: TAKEN, spoken: true, check: check({}) })).toEqual([{ label: 'You said', text: TAKEN }]);
    expect(replyLines({ said: WROTE, spoken: true, wrote: WROTE, problem: "You're offline." })).toEqual([{ label: 'You said', text: WROTE }]);
    expect(replyLines({ said: TAKEN, spoken: false, check: check({}) })).toEqual([{ label: 'You wrote', text: TAKEN }]);
  });
  it('is nothing when only the example was shown', () => {
    expect(replyLines({})).toEqual([]);
  });
  it('keeps the phone\'s words on the card while the answer is changed, and the ones put right when it\'s changed again', () => {
    expect(changedLine({ said: TAKEN, spoken: true, wrote: WROTE, check: check({}) })).toEqual({ label: 'Your phone wrote', text: WROTE, quiet: true });
    expect(changedLine({ said: TAKEN, spoken: true, check: check({}) })).toEqual({ label: 'You said', text: TAKEN });
  });
});

describe('an answer given in place of another', () => {
  const before = (over: Partial<ReplyCheck>, dismissed?: boolean) => ({ said: 'x', spoken: true, check: check({ right: false, ...over }), dismissed });
  const caseMistake = { kind: 'case', case: 'accusative', governor: 'na' } as ReplyCheck['mistake'];
  it('is checked again unless it is the one already corrected', () => {
    expect(sameReply(before({}), 'x')).toBe(true);
    expect(sameReply(before({}), 'y')).toBe(false);
    // Not made out, or not checked: pressing Check says those are the words.
    expect(sameReply(before({ corrected: '' }), 'x')).toBe(false);
    expect(sameReply({ said: 'x', spoken: true, problem: "You're offline." }, 'x')).toBe(false);
  });
  it('takes the earlier correction out of the mistakes, with its case', () => {
    expect(mistakesAfter(before({ correction: 7, mistake: caseMistake }), check({}))).toEqual({ counts: false, takeOut: { id: 7, case: 'accusative', governor: 'na' } });
    expect(mistakesAfter(before({ correction: 7 }), check({ right: false, correction: 8, mistake: caseMistake }))).toEqual({ counts: true, takeOut: { id: 7, case: undefined, governor: undefined } });
  });
  it('leaves the mistakes alone when the same correction came back, and counts it once', () => {
    expect(mistakesAfter(before({ correction: 7, mistake: caseMistake }), check({ right: false, correction: 7, mistake: caseMistake }))).toEqual({ counts: false, takeOut: undefined });
  });
  it('has nothing to take out when none was kept or the learner already said it was no mistake', () => {
    expect(mistakesAfter(before({ correction: null }), check({}))).toEqual({ counts: false, takeOut: undefined });
    expect(mistakesAfter(before({ correction: 7 }, true), check({})).takeOut).toBeUndefined();
    expect(mistakesAfter({ said: 'x', spoken: true, problem: "You're offline." }, check({ mistake: caseMistake, correction: 8 }))).toEqual({ counts: true, takeOut: undefined });
  });
  it('counts a first answer\'s mistake', () => {
    expect(mistakesAfter(undefined, check({ right: false, correction: 7, mistake: caseMistake }))).toEqual({ counts: true, takeOut: undefined });
  });
});
