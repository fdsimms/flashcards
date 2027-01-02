// One-minute talk (docs/read-and-listen/architecture.md, "One-minute talk"): the same topic talked about for a
// minute on three different days, so what was hard to say the first time comes faster the third, with at most two
// things to fix between them; then once more six weeks later, to hear the difference. The questions are ideas
// only, in English, so none of what's said is handed to the learner. Which topic and day comes next, what a
// day's screen shows and what is kept are decided here, pure so they're tested; the files are talkStorage.ts's
// and the microphone is useTalkMic.ts's. It never grades a card.
import { median } from '../core/answerTiming';
import type { Language, TalkCheck } from './api';
import { LANGUAGE_ORDER } from './languages';
import { onlyHesitation } from './hesitation';
import { spanOf, type Mark } from './talkHearing';

export const TALK_SECONDS = 60;
export const TALK_DAYS = 3;
/** Six weeks after its third day, a topic comes back once. */
export const AGAIN_AFTER_DAYS = 42;
/** A shorter talk isn't a day: Stop tapped by accident would use one up, and its speed says nothing. */
export const TALK_MIN_SECONDS = 20;

export interface TalkTopic {
  id: string;
  title: string;
  /** Ideas for what to say, never a script. */
  questions: readonly string[];
}

/** Things anyone can talk about with a beginner's words, mixing what is, what was and what's coming. The order they come up in. */
export const TALK_TOPICS: readonly TalkTopic[] = [
  { id: 'weekend', title: 'Your weekend', questions: ['What did you do?', 'Who were you with?', 'What was the best part?'] },
  { id: 'home', title: 'Where you live', questions: ['What is your home like?', 'What is nearby?', 'What would you change?'] },
  { id: 'food', title: 'Food you like', questions: ['What do you eat most days?', 'What can you cook?', "What don't you like?"] },
  { id: 'plans', title: 'Your next trip', questions: ['Where are you going?', 'What do you want to see?', 'What do you need to do before you go?'] },
  { id: 'person', title: 'Someone you know well', questions: ['Who are they?', 'What are they like?', 'What do you do together?'] },
  { id: 'day', title: 'A normal day', questions: ['What do you do first?', 'What takes the most time?', 'What do you do in the evening?'] },
  { id: 'trip', title: 'A trip you remember', questions: ['Where did you go?', 'How did you get there?', 'What happened there?'] },
  { id: 'free-time', title: 'What you do for fun', questions: ['How often do you do it?', 'How did you start?', 'Why do you like it?'] },
  { id: 'work', title: 'Your work or studies', questions: ['What do you do?', 'What is hard about it?', 'What do you like about it?'] },
  { id: 'language', title: 'Learning this language', questions: ['Why did you start?', 'What is hard?', 'What helps you most?'] },
  { id: 'meal', title: 'A meal you remember', questions: ['Where was it?', 'What did you eat?', 'Why do you remember it?'] },
  { id: 'show', title: 'A film or show you liked', questions: ['What is it about?', 'Who is in it?', 'Why did you like it?'] },
  { id: 'child', title: 'When you were a child', questions: ['Where did you live?', 'What did you play?', 'What were you like?'] },
  { id: 'bought', title: 'Something you bought', questions: ['What is it?', 'Where did you buy it?', 'Are you happy with it?'] },
  { id: 'city', title: 'Your city', questions: ['What is it known for?', 'Where would you take a visitor?', "What don't you like about it?"] },
  { id: 'next-year', title: 'Next year', questions: ['What do you want to do?', 'What will be different?', 'What are you looking forward to?'] },
];

const topicOf = (id: string): TalkTopic | undefined => TALK_TOPICS.find((t) => t.id === id);

/** One thing to say right next time. */
export interface TalkFix {
  said: string;
  corrected: string;
  english: string;
  note: string;
  /** Words the correction needed that they didn't have, to add from under it. */
  newWords?: { word: string; english: string }[];
  /** Where it is in the recording, in seconds, for Yours; none when it couldn't be found. */
  from?: number;
  to?: number;
  /** The correction kept for it on the server, to say it was no mistake, and for a case mistake the case and the word that decides it. */
  correction?: number;
  case?: string;
  governor?: string;
  /** The learner said it was no mistake (src/reader/notMistake.ts): it isn't one to say right next time. */
  dismissed?: boolean;
}

/** One minute of talking. */
export interface TalkDay {
  /** When it ended, in ms since the epoch, and its study day. */
  at: number;
  day: string;
  /** How long they talked. */
  seconds: number;
  /** Times they went quiet for over 2 seconds. */
  pauses: number;
  /** How many words were heard: none until the server has split them. */
  words?: number;
  fixes: TalkFix[];
  /** What was heard, and when each part of it was: kept only until it's been checked. */
  text?: string;
  marks?: Mark[];
  /** Its recording's file, while it's still to be played. */
  file?: string;
}

/** A topic: its days, and the time it came back. */
export interface TalkRun {
  topic: string;
  days: TalkDay[];
  again?: TalkDay;
  /** It came back, and another topic was picked instead: it doesn't come back again. */
  skipped?: true;
}

export interface TalkState {
  /** Each language's topics, oldest first. */
  runs: Partial<Record<Language, TalkRun[]>>;
  /** The topic picked with Another topic, before its first day. */
  picked: Partial<Record<Language, string>>;
}

export const NO_TALKS: TalkState = { runs: {}, picked: {} };

/** What there is to talk about now. */
export interface TalkNow {
  topic: TalkTopic;
  /** Which of its days it is; 'again' for the time it comes back. */
  day: number | 'again';
  /** Today's talk, once it's done. */
  done?: TalkDay;
  run?: TalkRun;
}

const dayNumber = (day: string): number => {
  const [y, m, d] = day.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
};
const daysBetween = (from: string, to: string): number => dayNumber(to) - dayNumber(from);

const underWay = (run: TalkRun): boolean => run.days.length < TALK_DAYS;
const isBack = (run: TalkRun, today: string): boolean => !underWay(run) && !run.again && !run.skipped && daysBetween(run.days[TALK_DAYS - 1].day, today) >= AGAIN_AFTER_DAYS;

/** The first topic not talked about yet, or once all have been, the one from longest ago; never `not`. */
function freshTopic(runs: readonly TalkRun[], not?: string): TalkTopic {
  const last = (t: TalkTopic) => runs.reduce((at, r, i) => (r.topic === t.id ? i : at), -1);
  return [...TALK_TOPICS].filter((t) => t.id !== not).sort((a, b) => last(a) - last(b))[0];
}

/**
 * The talk for `today` (a study day's key) in a language: today's own once it's done, else the topic under way,
 * else one whose six weeks are up, else a new one. A day skipped in between only makes the next one later.
 */
export function talkNow(state: TalkState, language: Language, today: string): TalkNow {
  const runs = state.runs[language] ?? [];
  for (const run of [...runs].reverse()) {
    const topic = topicOf(run.topic);
    if (!topic) continue;
    if (run.again?.day === today) return { topic, day: 'again', done: run.again, run };
    const at = run.days.findIndex((d) => d.day === today);
    if (at >= 0) return { topic, day: at + 1, done: run.days[at], run };
  }
  const open = runs.find((r) => underWay(r) && topicOf(r.topic));
  if (open) return { topic: topicOf(open.topic)!, day: open.days.length + 1, run: open };
  const back = runs.find((r) => isBack(r, today) && topicOf(r.topic));
  if (back) return { topic: topicOf(back.topic)!, day: 'again', run: back };
  const picked = topicOf(state.picked[language] ?? '');
  return { topic: picked ?? freshTopic(runs), day: 1 };
}

/** How long a topic that's waiting goes ahead of the rest of Today's plan: past it, it takes turns, so one given up on doesn't fill every day. */
const FIRST_FOR_DAYS = 7;

/** Whether the talk is the next day of a topic under way, or one that's come back, and not left too long: it goes ahead in Today's plan (src/tools/plan.ts). */
export function talkIsWaiting({ day, run }: TalkNow, today: string): boolean {
  if (!run || day === 1) return false;
  // On the day it's done it's still the day's, so the plan keeps it, ticked.
  const before = day === 'again' ? run.days[TALK_DAYS - 1] : run.days[day - 2];
  const since = daysBetween(before.day, today) - (day === 'again' ? AGAIN_AFTER_DAYS : 0);
  return since <= FIRST_FOR_DAYS;
}

const withRuns = (state: TalkState, language: Language, runs: TalkRun[]): TalkState => ({ ...state, runs: { ...state.runs, [language]: runs } });

/** The state with a talk added as its day's (`talkNow`). A second one on a day that has its talk changes nothing. */
export function withTalk(state: TalkState, language: Language, talk: TalkDay): TalkState {
  const now = talkNow(state, language, talk.day);
  if (now.done) return state;
  const runs = state.runs[language] ?? [];
  if (!now.run) {
    const { [language]: _, ...picked } = state.picked;
    return { runs: { ...state.runs, [language]: [...runs, { topic: now.topic.id, days: [talk] }] }, picked };
  }
  return withRuns(state, language, runs.map((r) => (r !== now.run ? r : now.day === 'again' ? { ...r, again: talk } : { ...r, days: [...r.days, talk] })));
}

/** Another topic: a new one is picked, a topic under way is dropped with its days, and one that came back is left where it was. */
export function withAnotherTopic(state: TalkState, language: Language, today: string): TalkState {
  const now = talkNow(state, language, today);
  if (now.done) return state;
  const runs = state.runs[language] ?? [];
  const left = !now.run ? runs : now.day === 'again' ? runs.map((r) => (r === now.run ? { ...r, skipped: true as const } : r)) : runs.filter((r) => r !== now.run);
  const next = now.day === 1
    // Going through the list from where it is, so every topic can be reached.
    ? TALK_TOPICS[(TALK_TOPICS.indexOf(now.topic) + 1) % TALK_TOPICS.length]
    : freshTopic(left, now.topic.id);
  return { runs: { ...state.runs, [language]: left }, picked: { ...state.picked, [language]: next.id } };
}

/** What Another topic asks first, when it leaves something behind; nothing on a topic's first day. */
export function anotherTopicAsks(now: TalkNow): { title: string; body: string } | undefined {
  if (now.day === 1) return undefined;
  return now.day === 'again'
    ? { title: 'Start another topic?', body: `${now.topic.title} comes back only once, so you won't hear then and now.` }
    : { title: 'Start another topic?', body: `This is day ${now.day} of ${TALK_DAYS} of ${now.topic.title}. Its recordings and corrections will be deleted, and the new topic starts at day 1.` };
}

/** The overline over the topic. */
export const dayLabel = (day: TalkNow['day']): string => (day === 'again' ? 'Then and now' : `Day ${day} of ${TALK_DAYS}`);

/** The line under it in Today's plan. */
export const talkPlanDetail = (day: TalkNow['day']): string => (day === 'again' ? 'One-minute talk, then and now' : `One-minute talk, day ${day} of ${TALK_DAYS}`);

/** The last day's fixes, to say right this time, with when they're from. None on a first day, or when nothing needed one. */
export function fixesToUse(now: TalkNow, today: string): { label: string; fixes: TalkFix[] } | undefined {
  if (now.day === 'again') return undefined;
  const last = now.run?.days[now.day - 2];
  const fixes = last?.fixes.filter((f) => !f.dismissed);
  if (!last || !fixes?.length) return undefined;
  return { label: daysBetween(last.day, today) === 1 ? 'From yesterday' : 'From last time', fixes };
}

/** Over a talk's fixes: how many there still are for the next day. */
export function fixesHeading(fixes: readonly TalkFix[]): string {
  const left = fixes.filter((f) => !f.dismissed).length;
  return !left ? 'Nothing to fix for tomorrow' : left === 1 ? 'Fix this for tomorrow' : 'Fix these for tomorrow';
}

/** Whether a talk is corrected: the days that have another one after them. */
export const isCorrected = (day: TalkNow['day']): boolean => day !== 'again' && day < TALK_DAYS;

// ==== What the server makes of it ====

/** A talk the server hasn't split into words yet (it couldn't be reached), and whether to have it corrected. */
export interface Unchecked { language: Language; topic: string; talk: TalkDay; fix: boolean }

/** Every talk still to be checked, oldest first: a day talked offline is checked the next time there's a server. */
export function unchecked(state: TalkState, language: Language): Unchecked[] {
  return (state.runs[language] ?? []).flatMap((run) => [
    ...run.days.map((talk, i) => ({ talk, fix: isCorrected(i + 1) })),
    ...(run.again ? [{ talk: run.again, fix: false }] : []),
  ].filter(({ talk }) => talk.words === undefined && talk.text)
    .map(({ talk, fix }) => ({ language, topic: topicOf(run.topic)?.title ?? run.topic, talk, fix })));
}

/** What's kept of a fix to say it was no mistake. */
const keptFor = ({ correction, mistake }: TalkCheck['fixes'][number]): Pick<TalkFix, 'correction' | 'case' | 'governor'> => ({
  ...(typeof correction === 'number' ? { correction } : {}), ...(mistake?.case ? { case: mistake.case } : {}), ...(mistake?.governor ? { governor: mistake.governor } : {}),
});

/** The state with a fix of one of its talks said to be no mistake, or that taken back. */
export function withFixDismissed(state: TalkState, language: Language, correction: number, dismissed: boolean): TalkState {
  const mark = (fix: TalkFix): TalkFix => {
    if (fix.correction !== correction) return fix;
    const { dismissed: _, ...rest } = fix;
    return dismissed ? { ...rest, dismissed } : rest;
  };
  const marked = (talk: TalkDay): TalkDay => ({ ...talk, fixes: talk.fixes.map(mark) });
  return withRuns(state, language, (state.runs[language] ?? []).map((r) => ({ ...r, days: r.days.map(marked) })));
}

/** The state with a talk's words counted (thinking sounds aren't words) and its fixes found in the recording. Its text goes: nothing needs it now. */
export function withCheck(state: TalkState, language: Language, at: number, check: TalkCheck): TalkState {
  const checked = (talk: TalkDay): TalkDay => {
    if (talk.at !== at || talk.words !== undefined) return talk;
    const { text = '', marks = [], ...rest } = talk;
    return {
      ...rest,
      words: check.words.filter((w) => !onlyHesitation(w)).length,
      fixes: check.fixes.map((f) => ({ said: f.said, corrected: f.corrected, english: f.corrected_english, note: f.note, ...(f.new_words?.length ? { newWords: f.new_words } : {}), ...spanOf(text, f.said, marks, talk.seconds), ...keptFor(f) })),
    };
  };
  return withRuns(state, language, (state.runs[language] ?? []).map((r) => ({ ...r, days: r.days.map(checked), ...(r.again ? { again: checked(r.again) } : {}) })));
}

// ==== How it went ====

export const wordsAMinute = (talk: TalkDay): number | undefined => (talk.words === undefined || talk.seconds <= 0 ? undefined : Math.round((talk.words * 60) / talk.seconds));

/** A talk's row in the two charts, and its recording to play. */
export interface TalkRow {
  label: string;
  /** Missing while it hasn't been checked. */
  speed?: number;
  pauses: number;
}

export interface TalkCompared {
  rows: TalkRow[];
  /** The first and the last, to hear one after the other; one whose recording is gone is left out. */
  play: { label: string; file: string }[];
}

/** A topic's third day against the ones before it, or the time it came back against its third day; nothing on the days before. */
export function comparedTalks(now: TalkNow): TalkCompared | undefined {
  if (!now.done || !now.run) return undefined;
  const row = (label: string, d: TalkDay): TalkRow => ({ label, speed: wordsAMinute(d), pauses: d.pauses });
  const plays = (pairs: [string, TalkDay][]) => pairs.flatMap(([label, d]) => (d.file ? [{ label, file: d.file }] : []));
  const { days } = now.run;
  if (now.day === 'again') {
    const then = days[TALK_DAYS - 1];
    return { rows: [row('Then', then), row('Now', now.done)], play: plays([['Then', then], ['Now', now.done]]) };
  }
  if (now.day !== TALK_DAYS) return undefined;
  return { rows: days.map((d, i) => row(`Day ${i + 1}`, d)), play: plays([['Day 1', days[0]], ['Today', now.done]]) };
}

/** Topics finished before a speed is given for them: fewer, and one easy topic would be the whole of it. */
export const SPEED_TOPICS = 3;

/**
 * How fast the learner speaks, for Your level: the middle of the last three topics on their third day, and of the
 * three before, each fact on its own line. `now` is missing with too few finished; undefined when none has been.
 */
export function speakingSpeed(runs: readonly TalkRun[] | undefined): { now?: number; lines: string[] } | undefined {
  const speeds = (runs ?? []).flatMap((r) => { const s = r.days[TALK_DAYS - 1] && wordsAMinute(r.days[TALK_DAYS - 1]); return s === undefined ? [] : [s]; });
  if (!speeds.length) return undefined;
  if (speeds.length < SPEED_TOPICS) return { lines: [`Not enough talks yet. Your speed shows once you have finished ${SPEED_TOPICS} topics in One-minute talk.`] };
  const middle = (part: readonly number[]) => Math.round(median(part)!);
  const before = speeds.slice(-2 * SPEED_TOPICS, -SPEED_TOPICS);
  return {
    now: middle(speeds.slice(-SPEED_TOPICS)),
    lines: [`The middle of your last ${SPEED_TOPICS} topics, on their third day.`, ...(before.length === SPEED_TOPICS ? [`It was ${middle(before)} for the ${SPEED_TOPICS} before.`] : [])],
  };
}

// ==== What is kept ====

/**
 * The state with the recordings nothing will play again let go: a finished topic keeps its third day's until it
 * has come back, and the day it does or is finished it still has all it shows. The numbers stay.
 */
export function pruned(state: TalkState, today: string): TalkState {
  const without = (d: TalkDay): TalkDay => { const { file: _, ...rest } = d; return rest; };
  const runs = Object.fromEntries(Object.entries(state.runs).map(([language, list]) => [language, list.map((r): TalkRun => {
    if (underWay(r) || r.days[TALK_DAYS - 1].day === today || r.again?.day === today) return r;
    const over = !!r.again || !!r.skipped;
    return { ...r, days: r.days.map((d, i) => (i === TALK_DAYS - 1 && !over ? d : without(d))), ...(r.again ? { again: without(r.again) } : {}) };
  })]));
  return { ...state, runs };
}

/** Every recording still to be played. */
export const filesOf = (state: TalkState): Set<string> => new Set(
  Object.values(state.runs).flatMap((list) => list.flatMap((r) => [...r.days, ...(r.again ? [r.again] : [])].flatMap((d) => (d.file ? [d.file] : [])))),
);

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function dayFrom(v: unknown): TalkDay | null {
  if (!isRecord(v) || !num(v.at) || typeof v.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v.day) || !num(v.seconds) || !num(v.pauses)) return null;
  const fixes = (Array.isArray(v.fixes) ? v.fixes : []).flatMap((f): TalkFix[] => (
    isRecord(f) && typeof f.said === 'string' && typeof f.corrected === 'string' && typeof f.english === 'string'
      ? [{ said: f.said, corrected: f.corrected, english: f.english, note: typeof f.note === 'string' ? f.note : '', ...(num(f.from) && num(f.to) ? { from: f.from, to: f.to } : {}),
        ...(Array.isArray(f.newWords) ? { newWords: f.newWords.filter((w): w is { word: string; english: string } => isRecord(w) && typeof w.word === 'string' && typeof w.english === 'string') } : {}),
        ...(num(f.correction) ? { correction: f.correction } : {}), ...(typeof f.case === 'string' ? { case: f.case } : {}), ...(typeof f.governor === 'string' ? { governor: f.governor } : {}), ...(f.dismissed === true ? { dismissed: true } : {}) }]
      : []));
  const marks = (Array.isArray(v.marks) ? v.marks : []).filter((m): m is Mark => Array.isArray(m) && num(m[0]) && num(m[1]));
  return {
    at: v.at, day: v.day, seconds: v.seconds, pauses: v.pauses, fixes,
    ...(num(v.words) ? { words: v.words } : {}),
    ...(typeof v.text === 'string' ? { text: v.text, marks } : {}),
    ...(typeof v.file === 'string' && v.file ? { file: v.file } : {}),
  };
}

/** The state as it was saved. A topic with a day that can't be read is left out: its days would be counted wrong. */
export function parseTalks(value: unknown): TalkState {
  if (!isRecord(value)) return NO_TALKS;
  const runs: TalkState['runs'] = {};
  const picked: TalkState['picked'] = {};
  for (const language of LANGUAGE_ORDER) {
    const list = isRecord(value.runs) ? value.runs[language] : undefined;
    if (Array.isArray(list)) {
      runs[language] = list.flatMap((r): TalkRun[] => {
        if (!isRecord(r) || typeof r.topic !== 'string' || !Array.isArray(r.days)) return [];
        const days = r.days.map(dayFrom);
        if (!days.length || days.length > TALK_DAYS || !days.every((d): d is TalkDay => d !== null)) return [];
        const again = r.again === undefined ? null : dayFrom(r.again);
        return [{ topic: r.topic, days, ...(again ? { again } : {}), ...(r.skipped === true ? { skipped: true as const } : {}) }];
      });
    }
    const pick = isRecord(value.picked) ? value.picked[language] : undefined;
    if (typeof pick === 'string') picked[language] = pick;
  }
  return { runs, picked };
}
