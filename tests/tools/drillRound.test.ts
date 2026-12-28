import { describe, expect, it } from 'vitest';
import { EVERY_FRAME_FILLERS } from '../support/frameFillers';
import { drillCleared, withRestored, isDrillQuestion, mergeRounds, parseRounds, marked, questionsToAsk, resumeOf, roundOf, singleHadRight, withMarks, withRight, withRound, withSorted, withSwapped, type CardRounds } from '../../src/tools/drillRound';
import { DRILL_STEPS, isOwnRound, drawRound, drillStep, questionKey, type DrillQuestion } from '../../src/tools/skills';
import { EAR_STEPS } from '../../src/tools/earTraining/cards';
import { LISTENING, REPLYING } from '../support/talks';
import { tenseQuestions } from '../../src/tools/tenseCards';

const step = drillStep('time-hours')!;
const round = (): DrillQuestion[] => drawRound(step, Math.random, 'th');
const DAY = '2026-11-22';

describe("a card's questions for the study day", () => {
  it('are found again on the same day and step, and not on another', () => {
    const r = round();
    const rounds = withRound({}, '7', DAY, step.id, r);
    expect(roundOf(rounds, '7', DAY, step.id)?.round).toEqual(r);
    expect(roundOf(rounds, '7', '2026-11-23', step.id)).toBeUndefined();
    expect(roundOf(rounds, '7', DAY, 'another-step')).toBeUndefined();
    expect(roundOf(rounds, '8', DAY, step.id)).toBeUndefined();
  });

  it('leave out what was had right, until it is taken back', () => {
    const r = round();
    let rounds = withRound({}, '7', DAY, step.id, r);
    expect(questionsToAsk(rounds['7'])).toEqual(r);
    rounds = withRight(rounds, '7', marked(rounds['7'].right, questionKey(r[1]), true));
    expect(questionsToAsk(rounds['7'])).toEqual(r.filter((q) => questionKey(q) !== questionKey(r[1])));
    rounds = withRight(rounds, '7', marked(rounds['7'].right, questionKey(r[1]), false));
    expect(questionsToAsk(rounds['7'])).toEqual(r);
  });

  it('are cleared once all are had right, the one on screen counting', () => {
    const r = round();
    const keys = r.map(questionKey);
    const rounds = withRound({}, '7', DAY, step.id, r);
    expect(drillCleared(rounds['7'])).toBe(false);
    expect(drillCleared(withRight(rounds, '7', keys.slice(1))['7'])).toBe(false);
    expect(drillCleared(withRight(rounds, '7', keys.slice(1))['7'], keys[0])).toBe(true);
    expect(drillCleared(withRight(rounds, '7', keys)['7'])).toBe(true);
    expect(drillCleared(undefined)).toBe(false);
  });

  it('are put back over a new round that replaced them', () => {
    const r = round();
    const next = round();
    const rounds = withRestored(withRound({}, '7', DAY, step.id, next), '7', r, [questionKey(r[0])], false);
    expect(rounds['7']).toEqual({ day: DAY, stepId: step.id, round: r, right: [questionKey(r[0])] });
    expect(withRestored({}, '7', r, [], false)).toEqual({});
  });

  it('know the meanings were sorted until the card is rated, and again after an undo', () => {
    const r = drawRound(drillStep('contrast-th-cold')!, Math.random, 'th');
    const start = withRound({}, '7', DAY, 'contrast-th-cold', r);
    const sorted = withSorted(start, '7', true);
    expect(sorted['7'].sorted).toBe(true);
    expect(withSorted(sorted, '7', true)).toBe(sorted);
    // A mark made after the sort, and that mark taken back, leave it sorted.
    const mark = { question: r[0], right: true, verdict: 'right' as const, ms: 900, spoken: false };
    const marked1 = withMarks(sorted, '7', [mark], []);
    expect(marked1['7'].sorted).toBe(true);
    expect(withMarks(marked1, '7', [], [])['7'].sorted).toBe(true);
    // Rated.
    expect(withSorted(sorted, '7', false)).toEqual(start);
    // Undone, then a round drawn anew.
    expect(withRestored(start, '7', r, [], true)['7'].sorted).toBe(true);
    expect(withRound(sorted, '7', DAY, 'contrast-th-cold', r)['7'].sorted).toBeUndefined();
    expect(withSorted({}, '7', true)).toEqual({});
    expect(parseRounds(JSON.parse(JSON.stringify(sorted)))).toEqual(sorted);
  });

  it('ask an ear training question again in another key, in its place in the round', () => {
    const r = drawRound(EAR_STEPS[2], Math.random);
    expect(r).toHaveLength(8);
    const rounds = withRight(withRound({}, '7', DAY, EAR_STEPS[2].id, r), '7', r.slice(1).map(questionKey));
    const [again, ...rest] = questionsToAsk(rounds['7']);
    expect(rest).toEqual([]);
    expect(questionKey(again)).toBe(questionKey(r[0]));
    expect(again.kind === 'ear' && r[0].kind === 'ear' && again.tonic !== r[0].tonic).toBe(true);
    expect(parseRounds(JSON.parse(JSON.stringify(rounds)))).toEqual(rounds);
  });

  it('ask nothing once the whole round was had right', () => {
    const r = round();
    const rounds = withRight(withRound({}, '7', DAY, step.id, r), '7', r.map(questionKey));
    expect(questionsToAsk(rounds['7'])).toEqual([]);
    expect(parseRounds(JSON.parse(JSON.stringify(rounds)))).toEqual(rounds);
  });

  it('come back with the marks not yet rated, misses included, and only the rest to ask', () => {
    const [a, b, c] = [6, 7, 8].map((hour): DrillQuestion => ({ kind: 'time', time: { hour, minute: 0 } }));
    const mark = (question: DrillQuestion, right: boolean) => ({ question, right, verdict: right ? 'right' as const : 'wrong' as const, ms: 900, spoken: false });
    let rounds = withRight(withRound({}, '7', DAY, step.id, [a, b, c]), '7', [questionKey(a)]);
    rounds = withMarks(rounds, '7', [mark(a, true), mark(b, false)], []);
    expect(resumeOf(rounds['7'])).toEqual({ marks: [mark(a, true), mark(b, false)], unasked: [c], before: [] });
    expect(parseRounds(JSON.parse(JSON.stringify(rounds)))).toEqual(rounds);
    // A skipped one isn't asked again while the round is unrated.
    expect(resumeOf(withMarks(rounds, '7', [mark(a, true), mark(b, false)], [questionKey(c)])['7']).unasked).toEqual([]);
    // Rated: the miss is asked again, and what was had right isn't.
    const rated = withMarks(rounds, '7', [], []);
    expect(resumeOf(rated['7'])).toEqual({ marks: [], unasked: [b, c], before: [questionKey(a)] });
    // Marks that aren't whole are all dropped.
    const broken = JSON.parse(JSON.stringify(rounds));
    delete broken['7'].marks[1].question;
    expect(parseRounds(broken)['7'].marks).toBeUndefined();
  });

  it('decide a showing with no marks by its typed answer, else its rating', () => {
    expect([1, 2, 3, 4].map((rating) => singleHadRight(rating, false, false))).toEqual([false, false, true, true]);
    expect(singleHadRight(1, true, false)).toBe(true);
    // A months card with every name had: Hard is still right.
    expect([1, 2].map((rating) => singleHadRight(rating, false, true))).toEqual([false, true]);
  });

  it('swap one question for another in its place, and back', () => {
    const [first, second, third] = [6, 7, 8].map((hour): DrillQuestion => ({ kind: 'time', time: { hour, minute: 0 } }));
    const rounds = withRight(withRound({}, '7', DAY, step.id, [first, second]), '7', [questionKey(first)]);
    const swapped = withSwapped(rounds, '7', questionKey(second), third);
    expect(swapped['7'].round).toEqual([first, third]);
    expect(questionsToAsk(swapped['7'])).toEqual([third]);
    expect(withSwapped(swapped, '7', questionKey(third), second)).toEqual(rounds);
    expect(withSwapped(rounds, '7', questionKey(third), first)).toBe(rounds);
    expect(withSwapped(rounds, '8', questionKey(first), third)).toBe(rounds);
  });

  it('change nothing for a card with no record', () => {
    const rounds: CardRounds = {};
    expect(withRight(rounds, '7', ['x'])).toBe(rounds);
  });

  it('drop every record from an earlier day when a new round is kept', () => {
    let rounds = withRound({}, '1', '2026-11-21', step.id, round());
    rounds = withRound(rounds, '2', DAY, step.id, round());
    rounds = withRound(rounds, '3', DAY, step.id, round());
    expect(Object.keys(rounds).sort()).toEqual(['2', '3']);
  });

  it('draw a new round each day', () => {
    // 48 times, 3 asked: two days running giving the same three is about 1 in 100,000.
    let same = 0;
    for (let i = 0; i < 20; i++) {
      const a = withRound({}, '7', DAY, step.id, round());
      const b = withRound(a, '7', '2026-11-23', step.id, round());
      if (JSON.stringify(a['7'].round) === JSON.stringify(b['7'].round)) same++;
    }
    expect(same).toBe(0);
  });
});

describe('reading the file back', () => {
  it('keeps what survives a save and read, for every kind of question', () => {
    const rounds = withRound({}, '7', DAY, step.id, round());
    expect(parseRounds(JSON.parse(JSON.stringify(rounds)))).toEqual(rounds);
  });

  it('keeps a time asked in a sentence, and drops one with a use this version does not know', () => {
    const time = { hour: 6, minute: 0 };
    expect(isDrillQuestion({ kind: 'time', time, use: 'at' })).toBe(true);
    expect(isDrillQuestion({ kind: 'time', time })).toBe(true);
    expect(isDrillQuestion({ kind: 'time', time, use: 'on' })).toBe(false);
  });

  it('drops a record that is not whole, and a question this version cannot show', () => {
    const r = round();
    const raw = {
      ok: { day: DAY, stepId: step.id, round: r, right: ['a', 1] },
      noRound: { day: DAY, stepId: step.id, round: [], right: [] },
      badQuestion: { day: DAY, stepId: step.id, round: [r[0], { kind: 'weather' }], right: [] },
      noDay: { stepId: step.id, round: r, right: [] },
      text: 'x',
    };
    const parsed = parseRounds(raw);
    expect(Object.keys(parsed)).toEqual(['ok']);
    expect(parsed.ok.right).toEqual(['a']);
    expect(parseRounds(null)).toEqual({});
    expect(parseRounds([1])).toEqual({});
  });

  it('accepts every kind of question a step draws', () => {
    // A tense card's round is drawn from the learner's verbs (tenseQuestions), below.
    for (const s of DRILL_STEPS.filter((x) => !isOwnRound(x))) for (const q of drawRound(s, Math.random, 'pl', undefined, [], [], EVERY_FRAME_FILLERS)) expect(isDrillQuestion(JSON.parse(JSON.stringify(q)))).toBe(true);
    const verb = { noteId: 'n', entry: 'tener', meaning: 'to have', forms: [{ key: 'preterite · yo', group: 'preterite', label: 'yo', answers: ['tuve'], irregular: true }] };
    for (const q of tenseQuestions('es', 'preterite', [verb], [], 4)) expect(isDrillQuestion(JSON.parse(JSON.stringify({ kind: 'tense', ...q })))).toBe(true);
    expect(isDrillQuestion({ kind: 'tense', noteId: 'n', entry: 'tener', key: 'preterite · yo', answers: [] })).toBe(false);
  });

  it('keeps a Listening or Replying question whole, and drops one that is not', () => {
    expect(isDrillQuestion(JSON.parse(JSON.stringify(LISTENING)))).toBe(true);
    expect(isDrillQuestion(JSON.parse(JSON.stringify(REPLYING)))).toBe(true);
    expect(isDrillQuestion({ ...LISTENING, talk: { ...LISTENING.talk, choices: [] } })).toBe(false);
    expect(isDrillQuestion({ kind: 'replying', unit: 'th-family' })).toBe(false);
  });

  it('drops a frame question that this version no longer has, or that is not whole', () => {
    expect(isDrillQuestion({ kind: 'frame', frame: 'go-to', filler: EVERY_FRAME_FILLERS[0] })).toBe(true);
    expect(isDrillQuestion({ kind: 'frame', frame: 'gone', filler: EVERY_FRAME_FILLERS[0] })).toBe(false);
    expect(isDrillQuestion({ kind: 'frame', frame: 'go-to' })).toBe(false);
  });

  it('drops a Which word fits sentence that its set no longer has', () => {
    expect(isDrillQuestion({ kind: 'contrast', setId: 'th-jon', index: 0 })).toBe(true);
    expect(isDrillQuestion({ kind: 'contrast', setId: 'th-jon', index: 999 })).toBe(false);
    expect(isDrillQuestion({ kind: 'contrast', setId: 'th-gone', index: 0 })).toBe(false);
  });

  it('keeps a round made before the file was read over the one in it', () => {
    const stored = withRound({}, '7', DAY, step.id, round());
    const fresh = withRound({}, '7', DAY, step.id, round());
    expect(mergeRounds(stored, fresh)['7']).toBe(fresh['7']);
    expect(Object.keys(mergeRounds(stored, withRound({}, '8', DAY, step.id, round()))).sort()).toEqual(['7', '8']);
  });
});
