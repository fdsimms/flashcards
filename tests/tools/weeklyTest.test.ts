import { describe, expect, it } from 'vitest';
import type { Card, Note } from '../../src/core/types';
import { contrastSet } from '../../src/tools/contrasts';
import { courseProgress } from '../../src/tools/courses';
import { planDay, parsePlanState, DEFAULT_PLAN_PREFS, type PlanOffer } from '../../src/tools/plan';
import { drillTags, GRAMMAR_STEPS, TENSE_STEPS } from '../../src/tools/skills';
import type { TenseQuestion } from '../../src/tools/tenseCards';
import { teachingIn } from '../../src/tools/verbTeaching';
import { SPANISH, verbOf } from '../support/verbs';
import {
  isTestOpen,
  answeredRight, buildTest, drawSources, focusOffer, formQuestion, gapQuestion, isTestWeek, lengthFor, mistakeQuestion, parseTestPrefs, questionsFor,
  parseTestResults, passageQuestions, pointCard, previousResult, resultFor, resultOf, sayQuestion, stepPoints, studiedSteps, testMinutes,
  levelDoneSince, parseLevelDates, testSettingValue, testStatus, translationShows, topicsByMissed, weekLabel, whichQuestion, withLevels, withResult, DEFAULT_TEST_PREFS, type TestAnswer, type TestQuestion,
  type TestSources, type WrittenTest,
} from '../../src/tools/weeklyTest';

/** A seeded stand-in for Math.random, so a draw is the same each run. */
function seeded(seed = 1): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const WEEK = '2026-12-14';

const ON = { ...DEFAULT_TEST_PREFS, languages: { es: 'weekly' as const } };

describe('settings', () => {
  it('reads what was saved, and the defaults for anything else', () => {
    expect(parseTestPrefs(null)).toEqual(DEFAULT_TEST_PREFS);
    expect(parseTestPrefs('nope')).toEqual(DEFAULT_TEST_PREFS);
    expect(parseTestPrefs(JSON.stringify({ languages: { es: 'weekly', pl: 'fortnightly', xx: 'weekly', de: 'daily' }, length: 'full', questions: { es: 'pick', pl: 'type', de: 'sing' } })))
      .toEqual({ languages: { es: 'weekly', pl: 'fortnightly' }, length: 'full', questions: { es: 'pick', pl: 'type' } });
  });

  it('carries the old Listening and Typed switches over to every language', () => {
    const old = (listening: boolean, typing: boolean) => parseTestPrefs(JSON.stringify({ listening, typing }));
    expect(questionsFor(old(true, false), 'th')).toBe('pick');
    expect(questionsFor(old(false, true), 'pl')).toBe('type');
    expect(questionsFor(old(true, true), 'es')).toBe('listen');
  });

  it("says in Settings which languages it's on in", () => {
    expect(testSettingValue(DEFAULT_TEST_PREFS)).toBe('Off');
    expect(testSettingValue(ON)).toBe('Spanish');
    expect(testSettingValue({ ...ON, languages: { es: 'weekly', pl: 'fortnightly' } })).toBe('2 languages');
  });
});

describe('when a test is due', () => {
  it('comes every week, or every other week from a fixed Monday', () => {
    expect(isTestWeek('weekly', WEEK)).toBe(true);
    const weeks = ['2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28', '2027-01-04'];
    const fortnightly = weeks.map((w) => isTestWeek('fortnightly', w));
    expect(fortnightly).toEqual([fortnightly[0], !fortnightly[0], fortnightly[0], !fortnightly[0], fortnightly[0]]);
  });

  it("is locked until the day's reviews in the language are done, and taken once there's a result", () => {
    expect(testStatus(DEFAULT_TEST_PREFS, [], 'es', WEEK, 0)).toEqual({ state: 'off' });
    expect(testStatus(ON, [], 'es', WEEK, 3)).toEqual({ state: 'locked' });
    expect(testStatus(ON, [], 'es', WEEK, 0)).toEqual({ state: 'open' });
    const result = resultOf('es', WEEK, [], 1);
    expect(testStatus(ON, [result], 'es', WEEK, 3)).toEqual({ state: 'taken', result });
    // Last week's doesn't count for this one.
    expect(testStatus(ON, [resultOf('es', '2026-12-07', [], 1)], 'es', WEEK, 0)).toEqual({ state: 'open' });
    const other = isTestWeek('fortnightly', WEEK) ? '2026-12-21' : WEEK;
    expect(testStatus({ ...ON, languages: { es: 'fortnightly' } }, [], 'es', other, 0)).toEqual({ state: 'not-this-week' });
  });

  it('stays open once its questions are drawn, whatever comes due or if the week ends', () => {
    expect(isTestOpen({ practice: false, drawn: false, state: 'open' })).toBe(true);
    for (const state of ['locked', undefined] as const) {
      expect(isTestOpen({ practice: false, drawn: false, state })).toBe(false);
      expect(isTestOpen({ practice: false, drawn: true, state })).toBe(true);
      expect(isTestOpen({ practice: true, drawn: false, state })).toBe(true);
    }
  });

  it('is Full the week a level was finished', () => {
    expect(lengthFor(DEFAULT_TEST_PREFS, false)).toBe('short');
    expect(lengthFor(DEFAULT_TEST_PREFS, true)).toBe('full');
    expect(testMinutes(15)).toBe(10);
    expect(testMinutes(30)).toBe(20);
  });
});

describe('the week a level was finished', () => {
  const course = courseProgress('pl', 'Polski', [], [], new Set())!;
  const upTo = (level: 'A1' | 'A2' | undefined) => ({ ...course, units: course.units.map((u) => ({ ...u, done: !!level && (level === 'A2' || u.unit.level === 'A1') })) });
  const week = new Date(2026, 11, 21, 4).getTime();

  it('is the one its last unit was first seen done in', () => {
    const before = withLevels({}, [upTo(undefined)], week - 1000);
    const after = withLevels(before, [upTo('A1')], week + 1000);
    expect(levelDoneSince(after, 'pl', week)).toBe(true);
    expect(levelDoneSince(after, 'pl', week + 7 * 86_400_000)).toBe(false);
    expect(levelDoneSince(after, 'th', week)).toBe(false);
    // Seen again, nothing changes; the next level has a date of its own.
    expect(withLevels(after, [upTo('A1')], week + 5000)).toBe(after);
    expect(withLevels(after, [upTo('A2')], week + 5000)).toEqual({ pl: { A1: week + 1000, A2: week + 5000 } });
    expect(parseLevelDates(JSON.stringify(after))).toEqual(after);
  });

  it("isn't this one for a level already done when the course was first looked at", () => {
    const first = withLevels({}, [upTo('A1')], week + 1000);
    expect(levelDoneSince(first, 'pl', week)).toBe(false);
    expect(levelDoneSince(withLevels(first, [upTo('A2')], week + 2000), 'pl', week)).toBe(true);
  });

  it('reads nothing from what it cannot parse', () => {
    expect([parseLevelDates(null), parseLevelDates('no'), parseLevelDates('[1]')]).toEqual([{}, {}, {}]);
  });
});

describe('questions', () => {
  const forPara = contrastSet('es-for')!.set;

  it('checks a pick, a typed form and a typed sentence', () => {
    const gap = gapQuestion({ kind: 'gap', id: 7, point: 'es.preterite', before: 'Ayer ', answer: 'fuimos', after: ' al mercado.', english: 'We went.', wrong: ['íbamos', 'vamos', 'iremos'], hint: '' }, seeded());
    expect(gap.choices).toHaveLength(4);
    expect(answeredRight(gap, 'fuimos')).toBe(true);
    expect(answeredRight(gap, 'íbamos')).toBe(false);
    expect(gap.topic.key).toBe('grammar:es.preterite');

    const tense: TenseQuestion = {
      noteId: 'n1', entry: 'tener', meaning: 'to have', key: 'preterite · yo', tense: 'preterite', person: 'yo', answers: ['tuve'],
      otherForms: [{ text: 'tenía', name: 'imperfect · yo' }, { text: 'tengo', name: 'present · yo' }, { text: 'tendré', name: 'future · yo' }],
      irregular: true, sentence: { before: 'Ayer ', after: ' frío.', translation: 'I was cold yesterday.' },
    };
    const form = formQuestion('es', tense)!;
    expect(answeredRight(form, 'tuve')).toBe(true);
    expect(answeredRight(form, 'yo tuve')).toBe(true); // the person may be typed with it
    expect(answeredRight(form, 'tenía')).toBe(false);
    expect(form.topic.key).toBe('grammar:es.preterite');
    // Without a sentence (or a translation of it), the lines say which form and who by, as the tense's card does.
    const { sentence, ...bare } = tense;
    const lines = ['tener (to have)', 'Spanish preterite', 'I had.', 'yo ______'];
    expect(formQuestion('es', bare)!.lines).toEqual(lines);
    expect(formQuestion('es', { ...tense, sentence: { before: sentence!.before, after: sentence!.after } })!.lines).toEqual(lines);
    const which = whichQuestion('es', tense, seeded())!;
    expect(which.choices).toContain('Ayer tuve frío.');
    expect(which.choices).toHaveLength(4);
    expect(answeredRight(which, 'Ayer tuve frío.')).toBe(true);

    const mistake = mistakeQuestion({ before: 'Ayer ', wrong: 'vamos', right: 'fuimos', after: ' al mercado.', english: 'We went.', point: 'es.preterite' }, 0);
    expect(mistake.lines).toEqual(['Ayer vamos al mercado.']);
    expect(answeredRight(mistake, 'ayer fuimos al mercado')).toBe(true);
    expect(answeredRight(mistake, 'Ayer vamos al mercado.')).toBe(false);
    expect(answeredRight(mistake, '  ')).toBe(false);
  });
  it('counts another way to say a sentence as right', () => {
    const q = sayQuestion({ key: 'k', english: "I'm looking for the boat.", text: 'หาเรืออยู่ครับ', also: ['กำลังหาเรือครับ'] }, 'Thai');
    expect(answeredRight(q, 'หาเรืออยู่ครับ')).toBe(true);
    expect(answeredRight(q, 'กำลังหาเรือครับ')).toBe(true);
    expect(answeredRight(q, 'ไม่หาเรือครับ')).toBe(false);
  });

  it("keeps a passage's gaps in order, each with the sentences before it filled in", () => {
    const passage: NonNullable<WrittenTest['passage']> = {
      title: 'A day out',
      sentences: [
        { before: 'Ayer ', answer: 'fuimos', after: ' al mercado.', english: 'We went.', wrong: ['íbamos', 'vamos', 'iremos'], point: 'es.preterite' },
        { before: 'Hacía sol.', answer: '', after: '', english: 'It was sunny.', wrong: [], point: null },
        { before: 'Luego ', answer: 'comimos', after: ' pan.', english: 'Then we ate.', wrong: ['comíamos', 'comemos', 'comeremos'], point: 'es.preterite' },
      ],
    };
    const qs = passageQuestions(passage, seeded());
    expect(qs.map((q) => q.context)).toEqual([[], ['Ayer fuimos al mercado.', 'Hacía sol.']]);
    expect(qs.every((q) => q.title === 'A day out' && q.kind === 'passage')).toBe(true);
  });

  const q = (key: string, kind: TestQuestion['kind'] = 'fits'): TestQuestion => ({ key, kind, topic: { key: 'x', label: 'X' }, ask: '', answer: 'a', choices: ['a', 'b'] });
  const empty: TestSources = { fits: [], forms: [], which: [], say: [], heard: [], gaps: [], passage: [], mistakes: [] };

  it('takes the kinds in turn, never asks the same thing twice, and puts the passage whole in the middle', () => {
    const sources: TestSources = {
      ...empty,
      fits: [q('fits:1'), q('fits:2'), q('fits:3')],
      forms: [q('form:n1|a', 'form'), q('form:n2|a', 'form')],
      which: [q('which:n1|a', 'which')],
      passage: [q('passage:t:0', 'passage'), q('passage:t:2', 'passage')],
    };
    const test = buildTest(sources, 6);
    expect(test.map((x) => x.key)).toEqual(['fits:1', 'form:n1|a', 'passage:t:0', 'passage:t:2', 'fits:2', 'form:n2|a']);
    // Running out: fewer than asked, and the form's "which sentence" is never asked beside it.
    expect(buildTest(sources, 30).map((x) => x.key)).not.toContain('which:n1|a');
    expect(buildTest(sources, 30)).toHaveLength(7);
    // A passage longer than the test is left out.
    expect(buildTest(sources, 1).map((x) => x.key)).toEqual(['fits:1']);
    expect(buildTest(empty, 15)).toEqual([]);
  });

  it("draws from the language's studied skill cards, and the server's questions", () => {
    const steps = [
      { id: 'contrast-es-for', group: 'contrast' as const, title: 'por / para', language: 'es' as const, set: 'es-for', selfCheck: '' },
    ];
    const written: WrittenTest = { passage: null, mistakes: [{ before: 'Ayer ', wrong: 'vamos', right: 'fuimos', after: '.', english: 'We went.', point: 'es.preterite' }] };
    const sources = drawSources({
      language: 'es', languageName: 'Spanish', steps, fillers: [], verbs: [], teaching: undefined, particle: 'khrap', speaker: null, dayStartsAtHour: 4, listening: true, typing: true,
      gaps: [{ kind: 'gap', id: 1, point: 'es.preterite', before: 'Ayer ', answer: 'fui', after: '.', english: 'I went.', wrong: ['iba', 'voy', 'iré'], hint: '' }],
      written,
    }, seeded());
    expect(sources.fits).toHaveLength(3);
    expect(new Set(sources.fits.map((f) => f.key)).size).toBe(3);
    expect(sources.fits.every((f) => f.topic.label === 'Por or para' && forPara.words.some((w) => w.word === f.answer))).toBe(true);
    expect(sources.gaps).toHaveLength(1);
    expect(sources.mistakes).toHaveLength(1);
    expect(sources.passage).toEqual([]);
  });

  it('asks no verb whose group has not been taught, and none of its own not met yet', () => {
    const verbs = Object.values(SPANISH).map(verbOf);
    const steps = TENSE_STEPS.filter((s) => s.id === 'tense-es-present');
    const asked = (done: string[] | undefined) => new Set(Array.from({ length: 40 }, (_, i) => drawSources({
      language: 'es', languageName: 'Spanish', steps, fillers: [], verbs, teaching: done && teachingIn('es', verbs, done), particle: 'khrap', speaker: null, dayStartsAtHour: 4,
      listening: true, typing: true, gaps: [], written: null,
    }, seeded(i + 1)).forms.map((f) => f.key.split('|')[0].replace('form:', ''))).flat());
    expect(asked(['es|present|ar'])).toEqual(new Set(['cantar', 'lavar']));
    expect(asked(['es|present|ar', 'es|present|er', 'es|present|ir', 'es|present|ie', 'es|present|=tener'])).toEqual(new Set(['cantar', 'lavar', 'barrer', 'correr', 'subir', 'cerrar', 'tener']));
    expect(asked(undefined)).toEqual(new Set(Object.keys(SPANISH)));
  });

  it('leaves out every question answered by typing when typing is off', () => {
    const steps = [
      { id: 'contrast-es-for', group: 'contrast' as const, title: 'por / para', language: 'es' as const, set: 'es-for', selfCheck: '' },
    ];
    const written: WrittenTest = { passage: null, mistakes: [{ before: 'Ayer ', wrong: 'vamos', right: 'fuimos', after: '.', english: 'We went.', point: 'es.preterite' }] };
    const sources = drawSources({
      language: 'es', languageName: 'Spanish', steps, fillers: [], verbs: [], teaching: undefined, particle: 'khrap', speaker: null, dayStartsAtHour: 4, listening: true, typing: false,
      gaps: [{ kind: 'gap', id: 1, point: 'es.preterite', before: 'Ayer ', answer: 'fui', after: '.', english: 'I went.', wrong: ['iba', 'voy', 'iré'], hint: '' }],
      written,
    }, seeded());
    expect([...sources.forms, ...sources.say, ...sources.heard, ...sources.mistakes]).toEqual([]);
    expect(sources.fits.length + sources.gaps.length).toBeGreaterThan(0);
  });
});

describe('the English on a question', () => {
  const q: TestQuestion = { key: 'k', kind: 'gap', topic: { key: 't', label: 'T' }, ask: 'Fill the gap', answer: 'a', english: 'I heard a dog.' };

  it('waits for the answer on Which word fits, where it can name the word', () => {
    const fits: TestQuestion = { ...q, kind: 'fits' };
    expect(translationShows(fits, false)).toBe(false);
    expect(translationShows(fits, true)).toBe(true);
  });

  it('shows from the start where it says which word is asked for, unless the sentence is heard', () => {
    expect(translationShows(q, false)).toBe(true);
    expect(translationShows({ ...q, speak: 'a' }, false)).toBe(false);
    expect(translationShows({ ...q, speak: 'a' }, true)).toBe(true);
  });
});

describe('the skill cards a test asks about', () => {
  const note = (id: string, stepId: string, language = 'es'): Note => ({ id, deck: 'Spanish::Skills', model: 'Basic', fields: {}, tags: drillTags(stepId, language) });
  const card = (noteId: string, state: number, suspended = false): Card => ({
    id: `c-${noteId}`, noteId, kind: 'forward', suspended, retired: false,
    sched: { due: '', stability: 3, difficulty: 5, elapsedDays: 0, scheduledDays: 3, learningSteps: 0, reps: 2, lapses: 0, state, lastReview: '2026-12-10T10:00:00' },
  } as Card);
  const preterite = TENSE_STEPS.find((s) => s.id.startsWith('tense-es-preterite'))!;
  const point = GRAMMAR_STEPS.find((s) => s.language === 'es')!;

  it('are the ones studied in the language, not new or suspended ones', () => {
    const notes = [note('a', 'contrast-es-for'), note('b', preterite.id), note('c', 'contrast-es-be'), note('d', point.id), note('e', 'contrast-de-wo', 'de')];
    const cards = [card('a', 2), card('b', 2), card('c', 0), card('d', 2, true), card('e', 2)];
    const steps = studiedSteps(notes, cards, 'es');
    expect(steps.map((s) => s.id)).toEqual(['contrast-es-for', preterite.id]);
    expect(stepPoints(steps, 'es')).toEqual(['es.preterite']);
    expect(stepPoints([point], 'es')).toEqual([point.point]);
    expect(pointCard(notes, cards, 'es', point.point)).toBeUndefined(); // suspended
    expect(pointCard(notes, [card('d', 2)], 'es', point.point)?.note.id).toBe('d');
  });
});

describe('results', () => {
  const answer = (key: string, topic: string, right: boolean, kind: TestAnswer['kind'] = 'fits'): TestAnswer =>
    ({ key, kind, topic: { key: topic, label: topic.replace('grammar:', '') }, right, given: right ? 'a' : 'b', answer: 'a', shown: key });

  it('counts by kind and by topic, and lists what was missed', () => {
    const r = resultOf('es', WEEK, [
      answer('1', 'grammar:es.preterite', false, 'form'),
      answer('2', 'grammar:es.preterite', false, 'gap'),
      answer('3', 'grammar:es.preterite', true, 'gap'),
      answer('4', 'contrast:es-for', false),
      answer('5', 'contrast:es-for', true),
      answer('6', 'grammar:es.subjunctive', true),
    ], 5);
    expect([r.right, r.asked]).toEqual([3, 6]);
    expect(r.byKind).toEqual({ form: [0, 1], gap: [1, 2], fits: [2, 3] });
    expect(r.missed.map((m) => m.shown)).toEqual(['1', '2', '4']);
    expect(topicsByMissed(r).map((t) => t.key)).toEqual(['grammar:es.preterite', 'contrast:es-for', 'grammar:es.subjunctive']);
    expect(focusOffer(r)).toEqual({ key: 'grammar:es.preterite', label: 'es.preterite' });
    expect(focusOffer(resultOf('es', WEEK, [answer('1', 'contrast:es-for', false)], 5))).toBeUndefined();
  });

  it('keeps the first try of a week, and a dozen weeks a language', () => {
    const first = resultOf('es', WEEK, [], 1);
    const again = resultOf('es', WEEK, [answer('1', 'x', true)], 2);
    expect(withResult(withResult([], first), again)).toEqual([first]);
    let all = [first];
    for (let i = 1; i <= 15; i++) all = withResult(all, resultOf('es', `2027-01-${String(i).padStart(2, '0')}`, [], i));
    all = withResult(all, resultOf('pl', WEEK, [], 1));
    expect(all.filter((r) => r.language === 'es')).toHaveLength(12);
    expect(resultFor(all, 'pl', WEEK)).toBeDefined();
    expect(previousResult(all, 'es', '2027-01-10')?.week).toBe('2027-01-09');
    expect(parseTestResults(JSON.stringify(all))).toEqual(all);
    expect(parseTestResults('[{"language":"xx"}]')).toEqual([]);
    expect(weekLabel(WEEK)).toBe('Week of Dec 14');
  });
});

describe("in Today's plan", () => {
  const offer: PlanOffer = { due: 0, fresh: 0, secondsPerReview: 8, secondsPerNew: 20, drill: { tool: 'counting', title: 'Counting', missed: true }, speak: true, write: true };

  it("takes the day's drill, Speak or Write's place", () => {
    expect(planDay(DEFAULT_PLAN_PREFS, offer, 0).map((i) => i.kind)).toEqual(['drill']);
    const items = planDay(DEFAULT_PLAN_PREFS, { ...offer, test: { questions: 15, minutes: 10 } }, 0);
    expect(items).toEqual([{ kind: 'test', title: 'Weekly test', detail: '15 questions on what you studied', minutes: 10 }]);
  });

  it('keeps the week a plan was made knowing about', () => {
    const state = parsePlanState(JSON.stringify({ saved: { day: '2026-12-14', language: 'es', minutes: 30, test: WEEK, items: [{ kind: 'test', title: 'Weekly test', detail: '', minutes: 10 }] } }));
    expect(state.saved?.test).toBe(WEEK);
    expect(state.saved?.items.map((i) => i.kind)).toEqual(['test']);
  });
});
