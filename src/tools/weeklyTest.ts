// The weekly test (docs/read-and-listen/architecture.md, "Weekly test"): a longer test, once a week or every two weeks
// in each language it's turned on for, on the grammar and words being studied. It opens in Today's plan from Monday
// until the week ends, once that day's reviews in the language are done, and one skipped isn't carried over.
//
// Questions come from the learner's own skill cards, drawn the way their drills draw them (which word fits, verb forms,
// saying a frame's sentence, hearing one), the grammar drills' stock on the server (a gap), and what the server writes
// for the week (a short passage with gaps, sentences with a mistake: server weekly_test.py). No topic label is shown,
// so the question doesn't give its grammar away. The answer shows after each one.
//
// Nothing here rates, schedules or writes a card (tests/tools/noGrading.test.ts): the results stay on the phone
// (weeklyTestStorage.ts), the first try of a week is the one kept, and a retake is practice.
import type { Aspect } from '../core/aspectTags';
import type { Language } from '../reader/api';
import { LANGUAGE_ORDER, LANGUAGES } from '../reader/languages';
import { grammarCue, grammarPoint, grammarPointForForms } from '../core/grammar';
import { compareTyped } from '../core/typedCompare';
import { dayNumberOf } from './plan';
import type { DrillQuestionIn } from '../core/grammarDrills';
import { levelsDone, type CourseProgress, type CourseUnit } from './courses';
import type { Card, Note } from '../core/types';
import type { Particle } from '../reader/lessons';
import type { Speaker } from '../core/speaker';
import { contrastSet, drawSentence, showSentence, type ContrastSet } from './contrasts';
import { drawFrameQuestion, frameView, type FrameFiller, type FrameQuestion } from './frames';
import { drawPointQuestion } from './grammarCards';
import { drillOfTags, frameStepPoint, type ContrastStep, type DrillStep, type FramesStep, type GrammarStep, type TenseStep } from './skills';
import { checkTense, tenseQuestions, tenseTitle, type Asked, type TenseQuestion, type TenseVerb } from './tenseCards';
import { cueWho, tenseCue } from './tenseCue';
import { stepTenses, taughtFillers, taughtVerbs, type Teaching } from './verbTeaching';

// ==== Settings ====

export type TestCadence = 'weekly' | 'fortnightly';
export type TestLength = 'short' | 'full';

export const TEST_QUESTIONS: Record<TestLength, number> = { short: 15, full: 30 };
export const TEST_MINUTES: Record<TestLength, number> = { short: 10, full: 20 };

/** How a language's test is answered: by picking only; typing too; typing and hearing sentences to type. Listening questions are typed, so there's no choice with sound and no typing. */
export type TestQuestions = 'pick' | 'type' | 'listen';

export interface TestPrefs {
  /** The languages a test is on in, and how often; a language not here has none. */
  languages: Partial<Record<Language, TestCadence>>;
  length: TestLength;
  /** The kinds of question in each language's test; a language not here has all of them (`questionsFor`). */
  questions: Partial<Record<Language, TestQuestions>>;
}

export const DEFAULT_TEST_PREFS: TestPrefs = { languages: {}, length: 'short', questions: {} };

export const questionsFor = (prefs: TestPrefs, language: Language): TestQuestions => prefs.questions[language] ?? 'listen';

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

export function parseTestPrefs(raw: string | null): TestPrefs {
  let saved: Record<string, unknown> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (isRecord(parsed)) saved = parsed;
  } catch {
    // Not JSON: the defaults.
  }
  const languages: TestPrefs['languages'] = {};
  if (isRecord(saved.languages)) {
    for (const l of LANGUAGE_ORDER) {
      const c = saved.languages[l];
      if (c === 'weekly' || c === 'fortnightly') languages[l] = c;
    }
  }
  // Saved before the choice was made for each language: Listening and Typed questions were one switch each for all of them.
  const before: TestQuestions | undefined = saved.typing === false ? 'pick' : saved.listening === false ? 'type' : undefined;
  const kept = isRecord(saved.questions) ? saved.questions : {};
  const questions: TestPrefs['questions'] = {};
  for (const l of LANGUAGE_ORDER) {
    const q = kept[l] ?? before;
    if (q === 'pick' || q === 'type' || q === 'listen') questions[l] = q;
  }
  return { languages, length: saved.length === 'full' ? 'full' : 'short', questions };
}

/** The weekly test's row in Settings: the language it's on in, how many, or Off. */
export function testSettingValue(prefs: TestPrefs): string {
  const on = LANGUAGE_ORDER.filter((l) => prefs.languages[l]);
  return on.length === 1 ? LANGUAGES[on[0]].name : on.length ? `${on.length} languages` : 'Off';
}

// ==== When a test is due ====

/** Whether a test comes up in the week whose key is `week` (its Monday, src/core/week.ts): every week, or every other one, counted from a fixed Monday so it doesn't move. */
export function isTestWeek(cadence: TestCadence, week: string): boolean {
  if (cadence === 'weekly') return true;
  // 3 January 2000 was a Monday: day 2 counted from 1 January.
  return Math.round((dayNumberOf(week) - 2) / 7) % 2 === 0;
}

/**
 * Where a language's test is this week: off, not this week, taken (with its result), locked until the day's reviews in
 * the language are done (`due`, as the deck list counts them), or open.
 */
export type TestStatus =
  | { state: 'off' }
  | { state: 'not-this-week' }
  | { state: 'taken'; result: TestResult }
  | { state: 'locked' }
  | { state: 'open' };

export function testStatus(prefs: TestPrefs, results: readonly TestResult[], language: Language, week: string, due: number): TestStatus {
  const cadence = prefs.languages[language];
  if (!cadence) return { state: 'off' };
  const result = resultFor(results, language, week);
  if (result) return { state: 'taken', result };
  if (!isTestWeek(cadence, week)) return { state: 'not-this-week' };
  return due > 0 ? { state: 'locked' } : { state: 'open' };
}

/**
 * Whether the test's screen asks its questions: a practice sitting always, and the week's first try once it's unlocked. One
 * whose questions are `drawn` stays open whatever comes due, on this phone or from a sync, or if the week ends during it:
 * locking it then would lose the answers given.
 */
export const isTestOpen = (t: { practice: boolean; drawn: boolean; state: TestStatus['state'] | undefined }): boolean => t.practice || t.drawn || t.state === 'open';

/** What a locked test says, here and in Today's plan. */
export const lockedText = (languageName: string): string => `Opens once today's ${languageName} reviews are done`;

/**
 * When each level of a language's course was first seen done (epoch ms), which the cards don't say: they say only that it is
 * (`levelsDone`). 0 for one that was done the first time the course was looked at, since it could have been long before.
 */
export type LevelDates = Partial<Record<Language, Partial<Record<CourseUnit['level'], number>>>>;

/** The dates with any level newly done added, at `now`; the same object when there is none. A level keeps its first date if a unit gains a word later. */
export function withLevels(dates: LevelDates, courses: readonly CourseProgress[], now: number): LevelDates {
  let out = dates;
  for (const p of courses) {
    const had = out[p.language];
    const fresh = levelsDone(p).filter((level) => had?.[level] === undefined);
    if (had && !fresh.length) continue;
    out = { ...out, [p.language]: { ...had, ...Object.fromEntries(fresh.map((level) => [level, had ? now : 0])) } };
  }
  return out;
}

/** Whether a level of the language's course was finished since `since` (epoch ms, the week's start). That week's test is Full length and covers the whole level. */
export const levelDoneSince = (dates: LevelDates, language: Language, since: number): boolean =>
  Object.values(dates[language] ?? {}).some((at) => at > 0 && at >= since);

export function parseLevelDates(raw: string | null): LevelDates {
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).flatMap(([language, levels]) => (!levels || typeof levels !== 'object' ? []
      : [[language, Object.fromEntries(Object.entries(levels).filter(([, at]) => typeof at === 'number'))]])));
  } catch {
    return {};
  }
}

/** The test's length this week: Full the week a level of the language's course was finished (`levelDoneThisWeek`), else the length chosen. */
export const lengthFor = (prefs: TestPrefs, levelDoneThisWeek: boolean): TestLength => (levelDoneThisWeek ? 'full' : prefs.length);

// ==== Questions ====

export type TestKind = 'fits' | 'form' | 'which' | 'say' | 'heard' | 'gap' | 'passage' | 'mistake';

/** Each kind as the results name it. */
export const KIND_NAMES: Record<TestKind, string> = {
  fits: 'Which word fits',
  form: 'Verb forms',
  which: 'Right sentence',
  say: 'Saying it',
  heard: 'Listening',
  gap: 'Fill the gap',
  passage: 'Reading',
  mistake: 'Fixing mistakes',
};

/** What a question asks about, for the results: a grammar point (`grammar:<id>`, which a week's focus can be), a word set, or a tense. */
export interface TestTopic { key: string; label: string }

export interface TestQuestion {
  key: string;
  kind: TestKind;
  topic: TestTopic;
  /** What to do, above the question: "Which word fits?", "Type it in Spanish". */
  ask: string;
  /** A sentence with a gap: the text either side of it. */
  before?: string;
  after?: string;
  /** Shown as it is: the English to say, the sentence with a mistake, a verb's lines. */
  lines?: string[];
  /** A sentence to type whose verb has an aspect the English doesn't show (`FrameView.aspect`). */
  aspect?: Aspect;
  /** The grammar point a sentence to type is practicing, in English (`grammarCue`). Another way the app teaches to say it (`also`) is right too. */
  cue?: string;
  /** A passage's title and its sentences before this one, answers filled in. */
  title?: string;
  context?: string[];
  /** Answered by picking one of these; typed when there are none. */
  choices?: string[];
  /** The answer as it's shown. */
  answer: string;
  /** Other ways to say a sentence to type, counted right too (`FramePattern.also`). */
  also?: string[];
  /** A typed form's accepted answers, and the verb's other forms with their names (`checkTense`). */
  forms?: Asked;
  /** Played, not shown: typed as heard. */
  speak?: string;
  /** Shown with the question; once answered where it's heard (`speak`). */
  english?: string;
  /** One line on why, shown once answered. */
  reason?: string;
}

/** What a question is checked against: a pick is the answer; a form by `checkTense`; a sentence by its words, as Sentences counts it right. */
export function answeredRight(q: TestQuestion, given: string): boolean {
  const typed = given.trim();
  if (!typed) return false;
  if (q.choices) return typed === q.answer;
  if (q.forms) return checkTense(typed, q.forms) === 'right';
  return [q.answer, ...(q.also ?? [])].some((a) => compareTyped(a, typed).sameWords);
}

type Random = () => number;

const shuffled = <T>(items: readonly T[], random: Random): T[] => {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

/** A point's topic, by id: its name, or the id where this version doesn't know it. */
export const pointTopic = (id: string): TestTopic => ({ key: `grammar:${id}`, label: grammarPoint(id)?.name ?? id });

/** A word set's topic: "Por or para". */
export function setTopic(set: ContrastSet): TestTopic {
  const names = set.words.map((w) => w.word);
  const label = names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}` : names.join('');
  return { key: `contrast:${set.id}`, label: label.replace(/^./, (ch) => ch.toUpperCase()) };
}

/** A tense's topic: its grammar point where it has one ("preterite" is es.preterite), so it adds up with the point's other questions. */
export function tenseTopic(language: Language, tense: string): TestTopic {
  const point = grammarPointForForms(language, tense);
  return point ? { key: `grammar:${point.id}`, label: point.name } : { key: `tense:${tense}`, label: tenseTitle(language, tense) };
}

/**
 * Whether a question's English is on the card. Before the answer it says which word is asked for (a Thai sentence often
 * reads right with more than one), except where it would hand the answer over: a sentence to type as heard, and Which
 * word fits, whose sentences are written to be answered from the gap alone (contrasts.ts) and whose words English often
 * tells apart (ฟัง listen, ได้ยิน hear).
 */
export function translationShows(q: TestQuestion, answered: boolean): boolean {
  return !!q.english && (answered || (!q.speak && q.kind !== 'fits'));
}

/** Which word fits, from a sentence of a word set. */
export function fitsQuestion(set: ContrastSet, index: number, language: Language, random: Random): TestQuestion | undefined {
  const shown = showSentence(set, index, language);
  if (!shown) return undefined;
  return {
    key: `fits:${set.id}:${index}`,
    kind: 'fits',
    topic: setTopic(set),
    ask: 'Which word fits?',
    before: shown.before,
    after: shown.after,
    choices: shuffled(set.words.map((w) => w.word), random),
    answer: shown.answer.word,
    english: shown.english,
    reason: shown.answer.rule,
  };
}

/** A verb's form, typed: in its sentence where the note has one, else from its lines. */
export function formQuestion(language: Language, q: TenseQuestion): TestQuestion | undefined {
  const answer = q.answers[0];
  if (!answer) return undefined;
  const base = {
    key: `form:${q.noteId}|${q.key}`,
    kind: 'form' as const,
    topic: tenseTopic(language, q.tense),
    answer,
    forms: { answers: q.answers, otherForms: q.otherForms, person: q.person, entry: q.entry, ...(q.lead ? { lead: q.lead } : {}) },
  };
  // Without its translation, a sentence doesn't say which tense it wants.
  if (q.sentence?.translation) return { ...base, ask: `Type the right form of ${q.entry}`, before: q.sentence.before, after: q.sentence.after, english: q.sentence.translation };
  const cue = tenseCue(language, q);
  const verb = `${q.entry} (${q.meaning})`;
  if (!cue) return { ...base, ask: 'Type the form', lines: [verb, tenseTitle(language, q.tense), q.person] };
  const lines = [verb, cue.label, cue.english, cue.before && `${cue.before} ______`, cueWho(cue), cue.note];
  return { ...base, ask: 'Type the form', lines: lines.filter((line): line is string => !!line) };
}

/** Which sentence is right: a verb's sentence with its form, against the same sentence with three of its other forms. */
export function whichQuestion(language: Language, q: TenseQuestion, random: Random): TestQuestion | undefined {
  const answer = q.answers[0];
  if (!q.sentence || !answer) return undefined;
  const fill = (form: string) => `${q.sentence!.before}${form}${q.sentence!.after}`;
  const others = shuffled([...new Set(q.otherForms.map((o) => o.text))].filter((t) => !q.answers.includes(t)), random).slice(0, 3);
  if (others.length < 2) return undefined;
  return {
    key: `which:${q.noteId}|${q.key}`,
    kind: 'which',
    topic: tenseTopic(language, q.tense),
    ask: 'Which sentence is right?',
    choices: shuffled([fill(answer), ...others.map(fill)], random),
    answer: fill(answer),
    ...(q.sentence.translation ? { english: q.sentence.translation } : {}),
  };
}

/** A sentence from a frame or a grammar point. */
export interface TestSentence { key: string; english: string; text: string; /** Other ways to say it (`FrameView.also`). */ also?: string[]; point?: string; label?: string; aspect?: Aspect }

const sentenceTopic = (s: TestSentence): TestTopic => (s.point ? pointTopic(s.point) : { key: `frame:${s.key}`, label: s.label ?? 'Sentences' });

/** The English to say in the language, typed. */
export const sayQuestion = (s: TestSentence, languageName: string): TestQuestion => {
  const point = s.point ? grammarPoint(s.point) : undefined;
  const cue = point && grammarCue(point);
  return {
    key: `say:${s.key}`,
    kind: 'say',
    topic: sentenceTopic(s),
    ask: `Type it in ${languageName}`,
    lines: [s.english],
    answer: s.text,
    ...(s.also?.length ? { also: s.also } : {}),
    ...(s.aspect ? { aspect: s.aspect } : {}),
    ...(cue ? { cue } : {}),
  };
};

/** A sentence played and typed as heard. */
export const heardQuestion = (s: TestSentence): TestQuestion => ({
  key: `heard:${s.key}`,
  kind: 'heard',
  topic: sentenceTopic(s),
  ask: 'Type what you hear',
  speak: s.text,
  answer: s.text,
  english: s.english,
});

/** A gap from the grammar drills' stock (server drills.py). */
export function gapQuestion(q: Extract<DrillQuestionIn, { kind: 'gap' }>, random: Random): TestQuestion {
  return {
    key: `gap:${q.id}`,
    kind: 'gap',
    topic: pointTopic(q.for ?? q.point),
    ask: 'Which fits the gap?',
    before: q.before,
    after: q.after,
    choices: shuffled([q.answer, ...q.wrong], random),
    answer: q.answer,
    english: q.english,
  };
}

/** The week's questions the server wrote (server weekly_test.py, POST /api/weekly-test). */
export interface WrittenTest {
  passage: { title: string; sentences: { before: string; answer: string; after: string; english: string; wrong: string[]; point: string | null }[] } | null;
  mistakes: { before: string; wrong: string; right: string; after: string; english: string; point: string }[];
}

/** A passage's gaps, one question each, in order: each shows the sentences before it with their gaps filled in. */
export function passageQuestions(passage: NonNullable<WrittenTest['passage']>, random: Random): TestQuestion[] {
  const out: TestQuestion[] = [];
  passage.sentences.forEach((s, i) => {
    if (!s.point || !s.answer) return;
    const context = passage.sentences.slice(0, i).map((p) => `${p.before}${p.answer}${p.after}`);
    out.push({
      key: `passage:${passage.title}:${i}`,
      kind: 'passage',
      topic: pointTopic(s.point),
      ask: 'Which fits the gap?',
      title: passage.title,
      context,
      before: s.before,
      after: s.after,
      choices: shuffled([s.answer, ...s.wrong], random),
      answer: s.answer,
      english: s.english,
    });
  });
  return out;
}

/** A sentence with a mistake in it, typed corrected. */
export const mistakeQuestion = (m: WrittenTest['mistakes'][number], i: number): TestQuestion => ({
  key: `mistake:${i}:${m.before}${m.wrong}`,
  kind: 'mistake',
  topic: pointTopic(m.point),
  ask: 'This sentence has one mistake. Type it corrected.',
  lines: [`${m.before}${m.wrong}${m.after}`],
  answer: `${m.before}${m.right}${m.after}`,
  english: m.english,
  reason: `${m.wrong} should be ${m.right}.`,
});

/** What a test is made from: the questions each source can give, drawn by the screen from the learner's skill cards and the server. */
export interface TestSources {
  fits: TestQuestion[];
  forms: TestQuestion[];
  which: TestQuestion[];
  say: TestQuestion[];
  heard: TestQuestion[];
  gaps: TestQuestion[];
  passage: TestQuestion[];
  mistakes: TestQuestion[];
}

/** The drill steps of the language's skill cards that have been studied (answered at least once, not suspended): what a test asks about. */
export function studiedSteps(notes: readonly Note[], cards: readonly Pick<Card, 'noteId' | 'suspended' | 'retired' | 'sched'>[], language: Language): DrillStep[] {
  const studied = new Set(cards.filter((c) => !c.suspended && !c.retired && c.sched.state !== 0).map((c) => c.noteId));
  const out = new Map<string, DrillStep>();
  for (const n of notes) {
    const drill = studied.has(n.id) ? drillOfTags(n.tags) : undefined;
    if (drill && drill.language === language) out.set(drill.step.id, drill.step);
  }
  return [...out.values()];
}

/** The grammar points the studied steps are about, for the server's questions: a point's card, a frame's point, a tense's. */
export function stepPoints(steps: readonly DrillStep[], language: Language): string[] {
  const ids = steps.flatMap((step): string[] => {
    if (step.group === 'grammar') return [(step as GrammarStep).point];
    const framePoint = frameStepPoint(step);
    if (framePoint) return [framePoint];
    if (step.group === 'tenses') {
      const point = grammarPointForForms(language, (step as TenseStep).tense);
      return point ? [point.id] : [];
    }
    return [];
  });
  return [...new Set(ids)];
}

/** Sentences asked of each word set, grammar point or frame, and verbs of each tense. */
const PER_SET = 3;
const PER_TENSE = 4;

export interface DrawInput {
  language: Language;
  languageName: string;
  steps: readonly DrillStep[];
  /** The deck's words a frame's sentence can be made with, and its verbs with their forms. */
  fillers: readonly FrameFiller[];
  verbs: readonly TenseVerb[];
  /** What's been taught of its verbs, so a test asks nothing the cards don't yet. Undefined with no deck. */
  teaching: Teaching | undefined;
  particle: Particle;
  speaker: Speaker | null;
  dayStartsAtHour: number;
  listening: boolean;
  /** Off, the kinds answered by typing are left out (`TYPED_KINDS`). */
  typing: boolean;
  /** The grammar drills' stock, and the week's questions the server wrote (none offline). */
  gaps: readonly Extract<DrillQuestionIn, { kind: 'gap' }>[];
  written: WrittenTest | null;
}

/** Every question each source can give for the steps studied, drawn the way their drills draw them. */
export function drawSources(input: DrawInput, random: Random = Math.random): TestSources {
  const { language, steps, teaching } = input;
  const sources: TestSources = { fits: [], forms: [], which: [], say: [], heard: [], gaps: [], passage: [], mistakes: [] };
  const sentences: TestSentence[] = [];
  for (const step of steps) {
    if (step.group === 'contrast') {
      const set = contrastSet((step as ContrastStep).set)?.set;
      if (!set) continue;
      const seen = new Set<number>();
      let previous: number | undefined;
      for (let i = 0; i < PER_SET * 3 && seen.size < Math.min(PER_SET, set.sentences.length); i++) {
        const index = drawSentence(set, previous, input.speaker, random);
        previous = index;
        if (seen.has(index)) continue;
        seen.add(index);
        const q = fitsQuestion(set, index, language, random);
        if (q) sources.fits.push(q);
      }
    } else if (step.group === 'tenses') {
      const tense = (step as TenseStep).tense;
      const verbs = teaching ? taughtVerbs(teaching, stepTenses(step, language), input.verbs, 'met') : input.verbs;
      for (const q of tenseQuestions(language, tense, verbs, [], input.dayStartsAtHour, random, PER_TENSE)) {
        const form = formQuestion(language, q);
        if (form) sources.forms.push(form);
        const which = whichQuestion(language, q, random);
        if (which) sources.which.push(which);
      }
    } else if (step.group === 'grammar' || step.group === 'frames') {
      const point = step.group === 'grammar' ? (step as GrammarStep).point : frameStepPoint(step);
      const fillers = teaching ? taughtFillers(teaching, stepTenses(step, language), input.fillers, 'met') : input.fillers;
      const seen = new Set<string>();
      let previous: FrameQuestion | undefined;
      for (let i = 0; i < PER_SET * 3 && seen.size < PER_SET; i++) {
        const q = step.group === 'grammar'
          ? drawPointQuestion(language, (step as GrammarStep).point, fillers, false, previous, random)
          : drawFrameQuestion(language, (step as FramesStep).frame, fillers, previous, random);
        if (!q) break;
        previous = q;
        const view = frameView(language, q, input.particle);
        if (!view || seen.has(view.text)) continue;
        seen.add(view.text);
        sentences.push({ key: `${step.id}:${view.text}`, english: view.english, text: view.text, also: view.also.map((p) => p.text), ...(point ? { point } : { label: step.title }), ...(view.aspect ? { aspect: view.aspect } : {}) });
      }
    }
  }
  // Each sentence is said or heard, not both: every other one is heard while listening is on.
  shuffled(sentences, random).forEach((s, i) => {
    if (input.listening && i % 2 === 1) sources.heard.push(heardQuestion(s));
    else sources.say.push(sayQuestion(s, input.languageName));
  });
  sources.gaps = input.gaps.map((g) => gapQuestion(g, random));
  if (input.written?.passage) sources.passage = passageQuestions(input.written.passage, random);
  sources.mistakes = (input.written?.mistakes ?? []).map(mistakeQuestion);
  if (!input.typing) {
    sources.forms = [];
    sources.say = [];
    sources.heard = [];
    sources.mistakes = [];
  }
  return {
    ...sources,
    fits: shuffled(sources.fits, random),
    forms: shuffled(sources.forms, random),
    which: shuffled(sources.which, random),
    gaps: shuffled(sources.gaps, random),
    mistakes: shuffled(sources.mistakes, random),
  };
}

/** The order the kinds take turns in. */
const TURNS: readonly (keyof Omit<TestSources, 'passage'>)[] = ['fits', 'forms', 'gaps', 'say', 'which', 'mistakes', 'heard'];

/**
 * A test of `count` questions: the kinds in turn, so none fills it, a question about the same thing (a sentence, a
 * verb's form) never twice. The passage's gaps stay together, in their order, at the middle of the test, and it
 * comes in only whole. Fewer than `count` when the sources run out.
 */
export function buildTest(sources: TestSources, count: number): TestQuestion[] {
  const pools = TURNS.map((k) => [...sources[k]]);
  const passage = sources.passage.length && sources.passage.length <= count ? sources.passage : [];
  const want = count - passage.length;
  const out: TestQuestion[] = [];
  const seen = new Set<string>();
  // A verb's form and its "which sentence" share a key after the kind, as do a sentence said and heard.
  const sameAs = (q: TestQuestion) => q.key.slice(q.key.indexOf(':') + 1);
  let added = true;
  while (out.length < want && added) {
    added = false;
    for (const pool of pools) {
      if (out.length >= want) break;
      while (pool.length) {
        const q = pool.shift()!;
        if (seen.has(sameAs(q))) continue;
        seen.add(sameAs(q));
        out.push(q);
        added = true;
        break;
      }
    }
  }
  const middle = Math.ceil(out.length / 2);
  return [...out.slice(0, middle), ...passage, ...out.slice(middle)];
}

/** The minutes a test of `n` questions takes, as Today's plan counts it. */
export const testMinutes = (n: number): number => Math.max(1, Math.round((n * TEST_MINUTES.short) / TEST_QUESTIONS.short));

// ==== Results ====

/** One question as it was answered. */
export interface TestAnswer { key: string; kind: TestKind; topic: TestTopic; right: boolean; given: string; answer: string; shown: string }

/** A week's test as the phone keeps it: the first try only. */
export interface TestResult {
  language: Language;
  week: string;
  /** Epoch ms. */
  at: number;
  right: number;
  asked: number;
  /** Right and asked, by kind and by topic key. */
  byKind: Partial<Record<TestKind, [number, number]>>;
  byTopic: Record<string, { label: string; right: number; asked: number }>;
  /** What was missed: the question as shown, what was given, and the answer. */
  missed: { shown: string; given: string; answer: string }[];
}

/** A test's result from its answers. */
export function resultOf(language: Language, week: string, answers: readonly TestAnswer[], at: number): TestResult {
  const byKind: TestResult['byKind'] = {};
  const byTopic: TestResult['byTopic'] = {};
  for (const a of answers) {
    const k = byKind[a.kind] ?? [0, 0];
    byKind[a.kind] = [k[0] + (a.right ? 1 : 0), k[1] + 1];
    const t = byTopic[a.topic.key] ?? { label: a.topic.label, right: 0, asked: 0 };
    byTopic[a.topic.key] = { label: t.label, right: t.right + (a.right ? 1 : 0), asked: t.asked + 1 };
  }
  return {
    language,
    week,
    at,
    right: answers.filter((a) => a.right).length,
    asked: answers.length,
    byKind,
    byTopic,
    missed: answers.filter((a) => !a.right).map((a) => ({ shown: a.shown, given: a.given, answer: a.answer })),
  };
}

/** What a question is shown as in the list of what was missed: its sentence with the gap, or its lines. */
export function shownText(q: TestQuestion): string {
  if (q.speak) return 'A sentence you heard';
  if (q.before !== undefined || q.after !== undefined) return `${q.before ?? ''}___${q.after ?? ''}`;
  if (q.lines?.length) return q.lines.join(', ');
  return q.ask;
}

export const resultFor = (results: readonly TestResult[], language: Language, week: string): TestResult | undefined =>
  results.find((r) => r.language === language && r.week === week);

/** The last result in the language before `week`, for "Last test: 10 of 15". */
export const previousResult = (results: readonly TestResult[], language: Language, week: string): TestResult | undefined =>
  results.filter((r) => r.language === language && r.week < week).sort((a, b) => b.week.localeCompare(a.week))[0];

/** Results kept per language. */
const KEPT = 12;

/** `results` with a week's first try added; a week already taken keeps its first try. */
export function withResult(results: readonly TestResult[], result: TestResult): TestResult[] {
  if (resultFor(results, result.language, result.week)) return [...results];
  const mine = [...results.filter((r) => r.language === result.language), result].sort((a, b) => a.week.localeCompare(b.week)).slice(-KEPT);
  return [...results.filter((r) => r.language !== result.language), ...mine];
}

/** The topics in a result, the most missed first (by share missed, then count): the first is the one to work on. */
export function topicsByMissed(result: TestResult): { key: string; label: string; right: number; asked: number }[] {
  return Object.entries(result.byTopic)
    .map(([key, t]) => ({ key, ...t }))
    .sort((a, b) => (b.asked - b.right) / b.asked - (a.asked - a.right) / a.asked || (b.asked - b.right) - (a.asked - a.right) || a.label.localeCompare(b.label));
}

/** The grammar point to offer as next week's focus: the topic missed most that is a point. */
export function focusOffer(result: TestResult): { key: string; label: string } | undefined {
  const t = topicsByMissed(result).find((x) => x.key.startsWith('grammar:') && x.right < x.asked);
  return t ? { key: t.key, label: t.label } : undefined;
}

/** The studied skill card for a grammar point in the language, if there is one: the card a missed point's test question is compared with. */
export function pointCard<C extends Pick<Card, 'noteId' | 'suspended' | 'retired' | 'sched'>>(notes: readonly Note[], cards: readonly C[], language: Language, pointId: string): { card: C; note: Note } | undefined {
  for (const note of notes) {
    const drill = drillOfTags(note.tags);
    if (!drill || drill.language !== language || drill.step.group !== 'grammar' || (drill.step as GrammarStep).point !== pointId) continue;
    const card = cards.find((c) => c.noteId === note.id && !c.suspended && !c.retired && c.sched.state !== 0);
    if (card) return { card, note };
  }
  return undefined;
}

/** "Week of Dec 14", from a week's key. */
export function weekLabel(week: string): string {
  const [y, m, d] = week.split('-').map(Number);
  return `Week of ${new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
}

export function parseTestResults(raw: string | null): TestResult[] {
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((r): r is TestResult => isRecord(r)
      && LANGUAGE_ORDER.includes(r.language as Language) && typeof r.week === 'string'
      && typeof r.at === 'number' && typeof r.right === 'number' && typeof r.asked === 'number'
      && isRecord(r.byKind) && isRecord(r.byTopic) && Array.isArray(r.missed));
  } catch {
    return [];
  }
}
