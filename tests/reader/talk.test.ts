import { describe, expect, it } from 'vitest';
import {
  anotherTopicAsks, comparedTalks, dayLabel, filesOf, fixesHeading, fixesToUse, isCorrected, NO_TALKS, parseTalks, pruned, speakingSpeed, talkIsWaiting, talkNow, talkPlanDetail, TALK_TOPICS, unchecked,
  withAnotherTopic, withCheck, withFixDismissed, withTalk, wordsAMinute, type TalkDay, type TalkRun, type TalkState,
} from '../../src/reader/talk';

let at = 0;
const talk = (day: string, more: Partial<TalkDay> = {}): TalkDay => ({ at: ++at, day, seconds: 60, pauses: 5, words: 40, fixes: [], file: `${day}.wav`, ...more });
const after = (...talks: TalkDay[]): TalkState => talks.reduce((s, t) => withTalk(s, 'pl', t), NO_TALKS);
const [first, second] = TALK_TOPICS;
const WEEKEND = ['2026-12-01', '2026-12-02', '2026-12-04'].map((d) => talk(d));

describe('what to talk about', () => {
  it('is the same topic on three different days, then a new one', () => {
    expect(talkNow(NO_TALKS, 'pl', '2026-12-01')).toEqual({ topic: first, day: 1 });
    const one = after(WEEKEND[0]);
    expect(talkNow(one, 'pl', '2026-12-01')).toMatchObject({ topic: first, day: 1, done: WEEKEND[0] });
    expect(talkNow(one, 'pl', '2026-12-02')).toMatchObject({ topic: first, day: 2 });
    // A day skipped only makes the next one later.
    expect(talkNow(one, 'pl', '2026-12-09')).toMatchObject({ topic: first, day: 2 });
    const three = after(...WEEKEND);
    expect(talkNow(three, 'pl', '2026-12-04')).toMatchObject({ day: 3, done: WEEKEND[2] });
    expect(talkNow(three, 'pl', '2026-12-05')).toEqual({ topic: second, day: 1 });
    // Each language has its own.
    expect(talkNow(three, 'th', '2026-12-05')).toEqual({ topic: first, day: 1 });
  });

  it('keeps one talk a day', () => {
    const one = after(WEEKEND[0]);
    expect(withTalk(one, 'pl', talk('2026-12-01'))).toBe(one);
  });

  it('comes back once, six weeks after its third day', () => {
    const three = after(...WEEKEND);
    expect(talkNow(three, 'pl', '2027-01-14')).toMatchObject({ topic: second, day: 1 });
    expect(talkNow(three, 'pl', '2027-01-15')).toMatchObject({ topic: first, day: 'again' });
    const back = withTalk(three, 'pl', talk('2027-01-15'));
    expect(back.runs.pl![0].again?.day).toBe('2027-01-15');
    expect(talkNow(back, 'pl', '2027-01-15')).toMatchObject({ day: 'again', done: { day: '2027-01-15' } });
    expect(talkNow(back, 'pl', '2027-03-15')).toMatchObject({ topic: second, day: 1 });
  });

  it('finishes the topic under way before one comes back', () => {
    const state = [...WEEKEND, talk('2027-01-14')].reduce((s, t) => withTalk(s, 'pl', t), NO_TALKS);
    expect(talkNow(state, 'pl', '2027-01-15')).toMatchObject({ topic: second, day: 2 });
  });

  it('starts over from the topic used longest ago once all have been', () => {
    const runs = TALK_TOPICS.map((t): TalkRun => ({ topic: t.id, days: [talk('2027-01-01'), talk('2027-01-02'), talk('2027-01-03')] }));
    expect(talkNow({ runs: { pl: [...runs.slice(1), runs[0]] }, picked: {} }, 'pl', '2027-01-04').topic).toBe(second);
  });

  it('goes ahead in the plan while its topic is fresh, not a new one or one left for over a week', () => {
    const waiting = (state: TalkState, day: string) => talkIsWaiting(talkNow(state, 'pl', day), day);
    const one = after(WEEKEND[0]);
    expect(waiting(NO_TALKS, '2026-12-01')).toBe(false);
    expect(waiting(one, '2026-12-01')).toBe(false);
    expect(waiting(one, '2026-12-02')).toBe(true);
    expect(waiting(one, '2026-12-08')).toBe(true);
    expect(waiting(one, '2026-12-09')).toBe(false);
    // Still the day's once it's done.
    expect(waiting(after(WEEKEND[0], WEEKEND[1]), '2026-12-02')).toBe(true);
    const three = after(...WEEKEND);
    expect(waiting(three, '2027-01-15')).toBe(true);
    expect(waiting(three, '2027-01-22')).toBe(true);
    expect(waiting(three, '2027-01-23')).toBe(false);
    expect(talkPlanDetail(2)).toBe('One-minute talk, day 2 of 3');
    expect(talkPlanDetail('again')).toBe('One-minute talk, then and now');
  });

  it('has three questions for each topic, and no two topics alike', () => {
    expect(new Set(TALK_TOPICS.map((t) => t.id)).size).toBe(TALK_TOPICS.length);
    for (const t of TALK_TOPICS) expect(t.questions).toHaveLength(3);
  });
});

describe('another topic', () => {
  it('goes through the list on a first day, without asking', () => {
    const now = talkNow(NO_TALKS, 'pl', '2026-12-01');
    expect(anotherTopicAsks(now)).toBeUndefined();
    let state = withAnotherTopic(NO_TALKS, 'pl', '2026-12-01');
    expect(talkNow(state, 'pl', '2026-12-01').topic).toBe(second);
    for (let i = 1; i < TALK_TOPICS.length; i++) state = withAnotherTopic(state, 'pl', '2026-12-01');
    expect(talkNow(state, 'pl', '2026-12-01').topic).toBe(first);
    // The one talked about is the one picked, and the next is chosen afresh.
    const picked = withTalk(withAnotherTopic(NO_TALKS, 'pl', '2026-12-01'), 'pl', talk('2026-12-01'));
    expect(picked.runs.pl![0].topic).toBe(second.id);
    expect(picked.picked).toEqual({});
  });

  it('says what it drops on a later day, and drops it', () => {
    const one = after(WEEKEND[0]);
    expect(anotherTopicAsks(talkNow(one, 'pl', '2026-12-02'))!.body).toContain('This is day 2 of 3 of Your weekend.');
    const next = withAnotherTopic(one, 'pl', '2026-12-02');
    expect(next.runs.pl).toEqual([]);
    expect(filesOf(next).size).toBe(0);
    expect(talkNow(next, 'pl', '2026-12-02')).toMatchObject({ topic: second, day: 1 });
  });

  it('leaves a topic that came back as it was, for good', () => {
    const three = after(...WEEKEND);
    expect(anotherTopicAsks(talkNow(three, 'pl', '2027-01-20'))!.body).toContain('comes back only once');
    const next = withAnotherTopic(three, 'pl', '2027-01-20');
    expect(next.runs.pl![0].days).toEqual(WEEKEND);
    expect(talkNow(next, 'pl', '2027-01-20')).toMatchObject({ topic: second, day: 1 });
  });

  it('changes nothing once the day has its talk', () => {
    const one = after(WEEKEND[0]);
    expect(withAnotherTopic(one, 'pl', '2026-12-01')).toBe(one);
  });
});

describe('checking', () => {
  const text = 'w weekend byłem w dom yyy film';
  const raw = (day: string) => talk(day, { words: undefined, text, marks: [[9, 2], [21, 6], [30, 12]] });
  const check = {
    words: ['w', 'weekend', 'byłem', 'w', 'dom', 'yyy', 'film'],
    fixes: [{ said: 'byłem w dom', corrected: 'byłem w domu', corrected_english: 'I was at home', note: 'Why.', mistake: null }],
  };

  it('keeps the words a fix needed', () => {
    const day = raw('2026-12-01');
    const newWords = [{ word: 'dom', english: 'house' }];
    const checked = withCheck(after(day), 'pl', day.at, { ...check, fixes: [{ ...check.fixes[0], new_words: newWords }] });
    expect(parseTalks(JSON.parse(JSON.stringify(checked))).runs.pl![0].days[0].fixes[0].newWords).toEqual(newWords);
  });

  it('counts the words without the thinking sounds, and finds each fix in the recording', () => {
    const day = raw('2026-12-01');
    const state = after(day);
    expect(unchecked(state, 'pl')).toEqual([{ language: 'pl', topic: first.title, talk: day, fix: true }]);
    const checked = withCheck(state, 'pl', day.at, check);
    const got = checked.runs.pl![0].days[0];
    expect(got.words).toBe(6);
    expect(got.fixes).toEqual([{ said: 'byłem w dom', corrected: 'byłem w domu', english: 'I was at home', note: 'Why.', from: 4, to: 6.5 }]);
    expect(got).not.toHaveProperty('text');
    expect(got).not.toHaveProperty('marks');
    expect(unchecked(checked, 'pl')).toEqual([]);
    // A second answer for the same talk changes nothing.
    expect(withCheck(checked, 'pl', day.at, { words: [], fixes: [] })).toEqual(checked);
  });

  it('leaves out of the next day a fix said to be no mistake, which can be taken back', () => {
    const day = raw('2026-12-01');
    const mistake = { kind: 'case', name: 'Locative ending', case: 'locative', governor: 'w' };
    const two = { ...check, fixes: [{ ...check.fixes[0], mistake, correction: 7 }, { ...check.fixes[0], said: 'film', correction: null }] };
    const checked = withCheck(after(day), 'pl', day.at, two);
    const fixes = (s: TalkState) => s.runs.pl![0].days[0].fixes;
    expect(fixes(checked)[0]).toMatchObject({ correction: 7, case: 'locative', governor: 'w' });
    expect(fixes(checked)[1]).not.toHaveProperty('correction');
    const marked = withFixDismissed(checked, 'pl', 7, true);
    expect(fixesToUse(talkNow(marked, 'pl', '2026-12-02'), '2026-12-02')?.fixes.map((f) => f.said)).toEqual(['film']);
    expect([checked, marked, withFixDismissed(after(day), 'pl', 7, true)].map((s) => fixesHeading(fixes(s)))).toEqual(['Fix these for tomorrow', 'Fix this for tomorrow', 'Nothing to fix for tomorrow']);
    // Kept with the talk, and gone once taken back.
    expect(parseTalks(JSON.parse(JSON.stringify(marked)))).toEqual(marked);
    expect(withFixDismissed(marked, 'pl', 7, false)).toEqual(checked);
  });

  it('asks for corrections only when there is another day to use them', () => {
    expect([1, 2, 3, 'again' as const].map(isCorrected)).toEqual([true, true, false, false]);
    const state = after(WEEKEND[0], WEEKEND[1], raw('2026-12-04'));
    expect(unchecked(state, 'pl').map((u) => u.fix)).toEqual([false]);
  });

  it('shows the last day\'s fixes, by when they are from', () => {
    const fix = { said: 'a', corrected: 'b', english: 'B', note: '' };
    const one = after(talk('2026-12-01', { fixes: [fix] }));
    expect(fixesToUse(talkNow(NO_TALKS, 'pl', '2026-12-01'), '2026-12-01')).toBeUndefined();
    expect(fixesToUse(talkNow(one, 'pl', '2026-12-02'), '2026-12-02')).toEqual({ label: 'From yesterday', fixes: [fix] });
    expect(fixesToUse(talkNow(one, 'pl', '2026-12-05'), '2026-12-05')?.label).toBe('From last time');
    expect(fixesToUse(talkNow(after(WEEKEND[0]), 'pl', '2026-12-02'), '2026-12-02')).toBeUndefined();
  });
});

describe('how it went', () => {
  const days = [talk('2026-12-01', { words: 31, pauses: 9 }), talk('2026-12-02', { words: 38, pauses: 7 }), talk('2026-12-03', { words: 24, seconds: 30, pauses: 4 })];

  it('compares the three days once the third is done', () => {
    const state = after(...days);
    expect(comparedTalks(talkNow(after(days[0], days[1]), 'pl', '2026-12-02'))).toBeUndefined();
    expect(comparedTalks(talkNow(state, 'pl', '2026-12-03'))).toEqual({
      rows: [{ label: 'Day 1', speed: 31, pauses: 9 }, { label: 'Day 2', speed: 38, pauses: 7 }, { label: 'Day 3', speed: 48, pauses: 4 }],
      play: [{ label: 'Day 1', file: '2026-12-01.wav' }, { label: 'Today', file: '2026-12-03.wav' }],
    });
  });

  it('compares then with now when it comes back', () => {
    const state = withTalk(pruned(after(...days), '2027-01-20'), 'pl', talk('2027-01-20', { words: undefined, text: 'x', file: undefined }));
    expect(comparedTalks(talkNow(state, 'pl', '2027-01-20'))).toEqual({
      rows: [{ label: 'Then', speed: 48, pauses: 4 }, { label: 'Now', speed: undefined, pauses: 5 }],
      play: [{ label: 'Then', file: '2026-12-03.wav' }],
    });
    expect(dayLabel('again')).toBe('Then and now');
    expect(dayLabel(2)).toBe('Day 2 of 3');
  });

  it('gives the middle of the last three topics, and of the three before', () => {
    const run = (words: number): TalkRun => ({ topic: 'day', days: [talk('2026-12-01', { words: 1 }), talk('2026-12-02', { words: 1 }), talk('2026-12-03', { words })] });
    expect(speakingSpeed(undefined)).toBeUndefined();
    expect(speakingSpeed([{ topic: 'day', days: [talk('2026-12-01')] }])).toBeUndefined();
    expect(speakingSpeed([run(40)])).toEqual({ lines: ['Not enough talks yet. Your speed shows once you have finished 3 topics in One-minute talk.'] });
    expect(speakingSpeed([run(50), run(40), run(47)])).toEqual({ now: 47, lines: ['The middle of your last 3 topics, on their third day.'] });
    expect(speakingSpeed([run(30), run(38), run(90), run(50), run(40), run(47)])!.lines[1]).toBe('It was 38 for the 3 before.');
    expect(wordsAMinute(talk('2026-12-01', { words: undefined }))).toBeUndefined();
  });
});

describe('what is kept', () => {
  it('lets a finished topic\'s other recordings go the next day, and the last once it has come back', () => {
    const state = after(...WEEKEND);
    expect(pruned(state, '2026-12-04')).toEqual(state);
    const next = pruned(state, '2026-12-05');
    expect([...filesOf(next)]).toEqual(['2026-12-04.wav']);
    expect(next.runs.pl![0].days.map((d) => d.words)).toEqual([40, 40, 40]);
    const back = withTalk(next, 'pl', talk('2027-01-20'));
    expect(filesOf(pruned(back, '2027-01-20')).size).toBe(2);
    expect(filesOf(pruned(back, '2027-01-21')).size).toBe(0);
    expect(filesOf(pruned(withAnotherTopic(next, 'pl', '2027-01-20'), '2027-01-20')).size).toBe(0);
    // A topic under way keeps both its days.
    expect(filesOf(pruned(after(WEEKEND[0], WEEKEND[1]), '2026-12-20')).size).toBe(2);
  });

  it('reads back what was saved, and nothing it can\'t', () => {
    const state = withAnotherTopic(withCheck(after(...WEEKEND, talk('2026-12-06', { words: undefined, text: 'a b', marks: [[3, 1]] })), 'pl', -1, { words: [], fixes: [] }), 'th', '2026-12-06');
    expect(parseTalks(JSON.parse(JSON.stringify(state)))).toEqual(state);
    expect(parseTalks(null)).toEqual(NO_TALKS);
    expect(parseTalks({ runs: { pl: [{ topic: 'day', days: [{ at: 'soon' }] }, 7, { topic: 'day', days: [] }], xx: [] }, picked: { pl: 3 } })).toEqual({ runs: { pl: [] }, picked: {} });
  });
});
