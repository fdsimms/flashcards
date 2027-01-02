// A lesson with a tutor (docs/read-and-listen/architecture.md, Situations, "A lesson"): what the tutor asks next, and how much
// she helps, worked out from what each of the learner's lines did. The server hears whether a line was right (counting.py) and
// says the tutor's line, but what follows is decided only here: each turn is sent the step it's at and the one every answer
// leads to, so there's no second copy of this. Pure, so it's tested; nothing here grades a card.
//
// A word never learned is taught, not hinted at, and the steps of help are only for one that's been met (the owner's choice, 2
// January 2027, over hints from the start, which leave somebody guessing at a word they've never heard).
import type { Particle } from '../lessons';
import type { Chat } from '../situations';
import { COUNT_WORDS, COUNTED, COUNTS, countedBy, isCounted, isCountWord, someOf, type CountedId, type CountWord } from './counted';
import type { Mood } from './people';

/** Lines in one: the server's tutoring.py has the same. */
export const LESSON_LINES = 80;
/** Exchanges after which the tutor says goodbye rather than starting on something new, and after which she says it whatever is under way, so there's always room for it. */
const MOST_TURNS = 30, LAST_TURN = 37;
/** So many lines in a row that couldn't be made out get help rather than another "Sorry?". */
const STUCK = 2;

type Kind = 'hello' | 'try' | 'meet' | 'again' | 'pick' | 'memory' | 'buy' | 'yours' | 'bye';
/** How much help the one being asked about has had: that something's off, where, two to pick from, and the answer. */
export const NONE = 0, ALMOST = 1, GAP = 2, CHOICE = 3, TOLD = 4;

export interface Draw { id: CountedId; count: number }
/** What a chat keeps of a lesson. Everything that's left to chance is settled when it's made, so that the lines alone say where it is. */
export interface Tutoring {
  game: 'lesson';
  topic: 'market';
  /** In the order they're asked about. */
  words: CountWord[];
  /** The ones taught in an earlier lesson, and of those the ones that needed help last time. */
  known: CountWord[];
  helped: CountWord[];
  /** What each is asked with, one after another. */
  things: Record<CountWord, Draw[]>;
  /** There's been a lesson before. */
  met?: true;
}

/** What one of the learner's lines did, as the server sends it with the tutor's answer (tutor_lesson.py, Verdict). */
export type Verdict = 'right' | 'part' | 'almost' | 'an' | 'unsure' | 'uncounted' | 'lost' | 'hint' | 'other';
export interface Judged {
  heard: Verdict;
  /** Which of the things asked about were counted right, in this line or before it. */
  done: number[];
  /** The one that's off. */
  thing?: number;
  /** The learner's own words around it, and which of them may have been misheard. */
  said?: string[];
  at?: number;
}
const VERDICTS: readonly Verdict[] = ['right', 'part', 'almost', 'an', 'unsure', 'uncounted', 'lost', 'hint', 'other'];
const isWhole = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;
export function readJudged(v: unknown): Judged {
  const d = (v ?? {}) as Partial<Record<keyof Judged, unknown>>;
  const said = Array.isArray(d.said) ? d.said.filter((w): w is string => typeof w === 'string') : [];
  return {
    heard: VERDICTS.find((h) => h === d.heard) ?? 'other',
    done: Array.isArray(d.done) ? d.done.filter(isWhole) : [],
    ...(isWhole(d.thing) ? { thing: d.thing } : {}), ...(said.length ? { said } : {}), ...(isWhole(d.at) ? { at: d.at } : {}),
  };
}

/** Who gives it, in a part of its own in each language: not the friend, who is somebody to tell about it (the owner's choice, 2 January 2027). */
export const TUTOR = { name: 'Pim', gender: 'female' } as const;
export const PAD_TITLE = 'Counting things';
export const LESSON_TITLE = 'Counting at the market';
/** The course unit it's for (src/tools/courses/thai.ts), which offers it with its other practice and never waits for it. */
export const LESSON_UNIT = 'th-market';

// ==== the steps ====

interface Step { kind: Kind | 'practice'; words: readonly CountWord[] }
export interface Moment {
  kind: Kind;
  things: readonly Draw[];
  /** The ones counted already. */
  done: readonly number[];
  /** The one the help is about, or -1. */
  target: number;
  help: number;
}
export type How = 'own' | 'help';
export interface Standing {
  now: Moment;
  rest: readonly Step[];
  /** Which part of the lesson it has got to (`PARTS`). It only goes forward. */
  part: number;
  /** How many times each word has been asked for. */
  used: Readonly<Partial<Record<CountWord, number>>>;
  /** The words that have needed teaching or help in this lesson, and the ones asked for once more because of it. */
  helped: readonly CountWord[];
  owed: readonly CountWord[];
  /** Of the things in `now`, the ones that have had help. */
  aided: readonly number[];
  /** How each word went when it was last said from memory. */
  how: Readonly<Partial<Record<CountWord, How>>>;
  /** Tries at saying a new word back, and lines in a row that couldn't be made out. */
  tries: number;
  quiet: number;
  turns: number;
}

export const PARTS = ['Catch up', 'Try first', 'Learn', 'Practice', 'For real', 'Wrap up'] as const;
const PART_OF: Record<Kind, number> = { hello: 0, try: 1, meet: 2, again: 2, pick: 3, memory: 3, buy: 4, yours: 4, bye: 5 };
const ASKED: readonly Kind[] = ['try', 'meet', 'again', 'pick', 'memory', 'buy'];
/** Said with nothing on the pad to copy from, which is what How it went is about. */
const FROM_MEMORY: readonly Kind[] = ['try', 'memory', 'buy'];
const BYE: Step = { kind: 'bye', words: [] };
const empty = (kind: Kind): Moment => ({ kind, things: [], done: [], target: -1, help: NONE });

/** Each word twice where that fills a pair, two kinds at a time. */
const pairs = (words: readonly CountWord[]): CountWord[][] => (words.length < 2 ? [[...words]] : Array.from({ length: Math.ceil(words.length / 2) }, (_, i) => [words[i * 2]!, words[(i * 2 + 1) % words.length]!]));

const atFirst = (t: Tutoring): Standing => ({
  now: empty('hello'), part: 0, used: {}, helped: [], owed: [], aided: [], how: {}, tries: 0, quiet: 0, turns: 0,
  rest: [...t.words.map((w): Step => ({ kind: 'try', words: [w] })), { kind: 'practice', words: [] }, { kind: 'yours', words: [] }, { kind: 'yours', words: [] }, BYE],
});

/** On to the next step. */
function next(s: Standing, t: Tutoring): Standing {
  const [first = BYE, ...after] = s.turns >= MOST_TURNS ? [BYE] : s.rest;
  if (first.kind === 'practice') {
    // The ones that needed help come first, and are said with the words in view before they're said from memory.
    const inOrder = [...t.words.filter((w) => s.helped.includes(w)), ...t.words.filter((w) => !s.helped.includes(w))];
    const steps = [
      ...s.helped.map((w): Step => ({ kind: 'pick', words: [w] })),
      ...pairs(inOrder).map((words): Step => ({ kind: 'memory', words })),
      ...pairs([...inOrder].reverse()).map((words): Step => ({ kind: 'buy', words })),
    ];
    return next({ ...s, rest: [...steps, ...after] }, t);
  }
  const used = { ...s.used };
  const things = first.words.map((w) => { const of = t.things[w], n = used[w] ?? 0; used[w] = n + 1; return of[n % of.length]!; });
  return { ...s, now: { ...empty(first.kind), things }, rest: after, used, aided: [], tries: 0, quiet: 0, part: Math.max(s.part, PART_OF[first.kind]) };
}

const wordAt = (m: Moment, i: number): CountWord => COUNTED[m.things[i]!.id].word;
const withWord = (list: readonly CountWord[], w: CountWord): readonly CountWord[] => (list.includes(w) ? list : [...list, w]);

/** With these counted, by themselves unless they've had help or the words were looked at. */
function counted(s: Standing, done: readonly number[], peeked: boolean): Standing {
  const { now } = s, how = { ...s.how };
  if (FROM_MEMORY.includes(now.kind)) for (const i of done) if (!now.done.includes(i)) how[wordAt(now, i)] = peeked || s.aided.includes(i) ? 'help' : 'own';
  const over = done.includes(now.target);
  return { ...s, how, now: { ...now, done, ...(over ? { target: -1, help: NONE } : {}) } };
}
const all = (m: Moment): number[] => m.things.map((_, i) => i);

/** A step of help with the thing at `i`. */
function helpWith(s: Standing, t: Tutoring, i: number, heard: Verdict): Standing {
  const { now } = s, word = wordAt(now, i);
  const helped: Standing = { ...s, helped: withWord(s.helped, word), how: { ...s.how, [word]: 'help' }, aided: s.aided.includes(i) ? s.aided : [...s.aided, i], quiet: 0 };
  // Said back twice and not right yet: it comes round again with something else, where the word is still on the pad.
  if (now.kind === 'meet') return s.tries ? next(helped, t) : { ...helped, tries: 1 };
  if (now.kind === 'try' && !t.known.includes(word)) {
    return { ...helped, now: { ...empty('meet'), things: now.things, target: 0 }, rest: [{ kind: 'again', words: [word] }, ...s.rest], part: Math.max(s.part, PART_OF.meet), tries: 0 };
  }
  const had = now.target === i ? now.help : NONE, to = heard === 'an' && had < TOLD ? TOLD : heard === 'almost' ? had + 1 : Math.max(had + 1, GAP);
  const owes = to >= TOLD ? owing(helped, now.kind, word) : helped;
  if (to <= TOLD) return { ...owes, now: { ...now, target: i, help: to } };
  // Told, and still not right: she says it and goes on.
  const done = [...now.done, i].sort();
  return done.length === now.things.length ? next(owes, t) : { ...owes, now: { ...now, done, target: -1, help: NONE } };
}

/** A word that had to be told while practicing is asked for once more, before the market. One told earlier than that has all of the practice to come back in. */
function owing(s: Standing, kind: Kind, word: CountWord): Standing {
  const buy = s.rest.findIndex((r) => r.kind === 'buy');
  if (kind === 'buy' || s.owed.includes(word) || buy < 0) return s;
  return { ...s, owed: [...s.owed, word], rest: [...s.rest.slice(0, buy), { kind: 'memory', words: [word] }, ...s.rest.slice(buy)] };
}

/** How things stand once the learner has said a line that did this. */
function after(was: Standing, t: Tutoring, did: Judged, peeked: boolean): Standing {
  const s = { ...was, turns: was.turns + 1 }, { now } = s;
  if (now.kind === 'bye') return s;
  if (s.turns >= LAST_TURN) return next(s, t);
  if (!ASKED.includes(now.kind)) return did.heard === 'right' ? next(s, t) : s;
  const done = did.heard === 'right' ? all(now) : [...new Set([...now.done, ...did.done])].filter((i) => i < now.things.length).sort();
  const so = counted(s, done, peeked), left = all(now).filter((i) => !done.includes(i));
  if (!left.length) return next(so, t);
  switch (did.heard) {
    case 'almost': case 'an': return helpWith(so, t, did.thing !== undefined && left.includes(did.thing) ? did.thing : left[0]!, did.heard);
    case 'lost': case 'hint': return helpWith(so, t, left.includes(so.now.target) ? so.now.target : left[0]!, did.heard);
    case 'unsure': case 'uncounted': return { ...so, quiet: s.quiet + 1 };
    default: return { ...so, quiet: 0 };
  }
}

type Lines = Pick<Chat, 'lines'>;
/** How a lesson stands after what's been said. */
export function standingOf({ lines }: Lines, t: Tutoring): Standing {
  return lines.reduce<Standing>((s, l, i) => {
    const mine = lines[i - 1];
    return l.speaker === 'them' && l.turn.judged && mine?.speaker === 'you' ? after(s, t, l.turn.judged, mine.tap === 'peek') : s;
  }, atFirst(t));
}

// ==== what's tapped rather than said ====

/** Kept with a line that a button said, or that was said with the words back on the pad. */
export const TAPS = ['hint', 'lost', 'peek'] as const;
export type Tap = (typeof TAPS)[number];
export const isTap = (v: unknown): v is Tap => TAPS.includes(v as Tap);

/** The button over the microphone: what it's called, and what it says for the learner. "Show me the words" says nothing: it puts them on the pad. */
export function helpOffered(s: Standing, t: Tutoring): { label: string; tap: Tap } | null {
  const { now } = s;
  if (now.kind === 'try' && !t.known.includes(wordAt(now, 0))) return { label: "I don't know this one", tap: 'lost' };
  if (now.kind === 'meet' || !ASKED.includes(now.kind) || now.help === TOLD) return null;
  if (now.help === CHOICE) return { label: 'Just tell me', tap: 'hint' };
  if (now.kind === 'pick' && !now.help) return { label: "I don't know this one", tap: 'lost' };
  return now.kind === 'memory' && !now.help ? { label: 'Show me the words', tap: 'peek' } : { label: 'Give me a hint', tap: 'hint' };
}
export const tapSays = (tap: Exclude<Tap, 'peek'>, particle: Particle): string => `${tap === 'lost' ? 'ไม่รู้' : 'ช่วยหน่อย'}${particle === 'kha' ? 'ค่ะ' : 'ครับ'}`;

// ==== what the server is sent ====

const sentMoment = ({ kind, things, done, target, help }: Moment) => ({
  kind, done: [...done], target, help, other: help === CHOICE ? otherThan(COUNTED[things[target]!.id].word) : '',
  things: things.map(({ id, count }) => ({ thing: COUNTED[id].thing, name: COUNTED[id].name, english: someOf(id, count), count, word: COUNTED[id].word })),
});
/** The wrong one of two to pick from. */
const otherThan = (word: CountWord): CountWord => COUNT_WORDS[(COUNT_WORDS.indexOf(word) + 1) % COUNT_WORDS.length]!;

/** Every set of things that can have been counted right by the end of a line. */
const doneSets = (m: Moment): number[][] => all(m).filter((i) => !m.done.includes(i)).reduce<number[][]>((sets, i) => [...sets, ...sets.map((d) => [...d, i].sort())], [[...m.done]]);

/** What each answer leads to, named as tutoring.py's `next_moment` looks it up. */
function outcomes(s: Standing, t: Tutoring): Record<string, ReturnType<typeof sentMoment>> {
  const { now } = s, to = (did: Judged) => sentMoment(after(s, t, did, false).now);
  const out: Record<string, ReturnType<typeof sentMoment>> = { right: to({ heard: 'right', done: all(now) }) };
  if (!ASKED.includes(now.kind)) return out;
  for (const heard of ['lost', 'hint'] as const) out[heard] = to({ heard, done: [...now.done] });
  for (const done of doneSets(now)) for (const thing of all(now)) if (!done.includes(thing)) for (const heard of ['almost', 'an'] as const) out[`${heard}:${thing}/${done.join(',')}`] = to({ heard, thing, done });
  return out;
}

export function lessonSent(chat: Lines, t: Tutoring) {
  const s = standingOf(chat, t);
  return {
    things: t.words.length,
    lesson: { topic: 'counting things at the market', words: [...t.words], now: sentMoment(s.now), after: s.now.kind === 'bye' ? {} : outcomes(s, t), stuck: s.quiet >= STUCK, met: !!t.met, settled: settledIn(chat) },
  };
}

/** Lines the lesson put right as they were said, or that a button said: the feedback isn't about those. */
export function settledIn({ lines }: Lines): number[] {
  return lines.flatMap((l, i) => {
    if (l.speaker !== 'you') return [];
    const answer = lines[i + 1], heard = answer?.speaker === 'them' ? answer.turn.judged?.heard : undefined;
    return (l.tap && l.tap !== 'peek') || (heard && ['almost', 'an', 'lost', 'hint', 'unsure'].includes(heard)) ? [i] : [];
  });
}

// ==== on the pad ====

export type Page =
  | { page: 'title' | 'yours' }
  /** The three words with what they count, as she says goodbye. */
  | { page: 'notes'; words: readonly CountWord[] }
  /** Things to count, with the words in view where they can be. */
  | { page: 'draw'; things: readonly Draw[]; done: readonly number[]; words: readonly CountWord[] }
  | { page: 'meet'; word: CountWord }
  | { page: 'said'; said: readonly string[] }
  | { page: 'heard'; said: readonly string[]; at: number }
  | { page: 'gap' | 'told'; thing: Draw }
  | { page: 'choice'; thing: Draw; words: readonly CountWord[] };

const newest = ({ lines }: Lines): Judged | undefined => { const l = lines.findLast((x) => x.speaker === 'them'); return l?.speaker === 'them' ? l.turn.judged : undefined; };

/** What's on the pad. `peeked`: the learner has asked to see the words. */
export function pageNow(chat: Lines, t: Tutoring, peeked: boolean): Page {
  const s = standingOf(chat, t), { now } = s, did = newest(chat);
  if (!ASKED.includes(now.kind)) return now.kind === 'bye' ? { page: 'notes', words: t.words } : { page: now.kind === 'yours' ? 'yours' : 'title' };
  // Nothing is put right until it's clear what was said.
  if (did?.heard === 'unsure' && did.said) return { page: 'heard', said: did.said, at: did.at ?? did.said.length - 1 };
  if (now.kind === 'meet') return { page: 'meet', word: wordAt(now, 0) };
  const thing = now.things[now.target];
  if (thing && now.help === ALMOST && did?.said) return { page: 'said', said: did.said };
  if (thing && now.help === GAP) return { page: 'gap', thing };
  if (thing && now.help === TOLD) return { page: 'told', thing };
  if (thing && now.help === CHOICE) { const { word } = COUNTED[thing.id]; return { page: 'choice', thing, words: [word, otherThan(word)].sort() }; }
  return { page: 'draw', things: now.things, done: now.done, words: now.kind === 'pick' || (peeked && now.kind === 'memory') ? t.words : now.kind === 'again' ? [wordAt(now, 0)] : [] };
}

/** What's on it, for VoiceOver. */
export function pageSaid(p: Page): string {
  switch (p.page) {
    case 'title': return 'A notepad. Counting things.';
    case 'notes': return `On the notepad: ${p.words.map((w) => `${w}, ${COUNTS[w].short}`).join('. ')}.`;
    case 'yours': return 'A notepad. Your turn: count something of yours.';
    case 'draw': return `On the notepad: ${p.things.map(({ id, count }) => someOf(id, count)).join(' and ')}.`;
    case 'meet': return `On the notepad: ${p.word}. It counts ${countsOf(p.word)}.`;
    case 'said': return `On the notepad: almost. What would you change? ${p.said.join(' ')}.`;
    case 'heard': return `On the notepad: did you say this? ${p.said.join(' ')}.`;
    case 'gap': return `On the notepad: ${someOf(p.thing.id, p.thing.count)}, with the counting word left out.`;
    case 'told': return `On the notepad: ${someOf(p.thing.id, p.thing.count)}, with the counting word ${COUNTED[p.thing.id].word}.`;
    case 'choice': return `On the notepad: ${someOf(p.thing.id, p.thing.count)}. Pick ${p.words.join(' or ')}.`;
  }
}
const countsOf = (word: CountWord): string => countedBy(word).map((id) => COUNTED[id].many).join(', ');

/** How she looks: pleased after something right, puzzled only when she couldn't make a line out. */
export function tutorMood(chat: Lines): Mood {
  const heard = newest(chat)?.heard;
  return heard === 'right' || heard === 'part' ? 'laughing' : heard === 'unsure' ? 'surprised' : 'talking';
}

/** One thing that a word counts, to stand for it, and not the one being asked about, which would say which it is. */
export const standsFor = (word: CountWord, not?: CountedId): CountedId => countedBy(word).find((id) => id !== not)!;

// ==== how it went, and the next one ====

/** How each word went, and undefined for one that wasn't got to. */
export const wordsWent = (chat: Lines, t: Tutoring): { word: CountWord; how?: How }[] => { const { how } = standingOf(chat, t); return t.words.map((word) => ({ word, ...(how[word] ? { how: how[word] } : {}) })); };

/** What she asks with next time, or undefined when nothing needed help. */
export function nextTime(chat: Lines, t: Tutoring): string | undefined {
  const words = wordsWent(chat, t).flatMap(({ word, how }) => (how === 'help' ? [word] : []));
  const said = words.length === 1 ? countedBy(words[0]!).slice(0, 2).map((id, i) => someOf(id, i + 2)) : words.map((w, i) => someOf(standsFor(w), i + 2));
  return said.length ? said.join(', ').replace(/^./, (c) => c.toUpperCase()) : undefined;
}

/** What's kept of each word between lessons, on this phone. */
export type LessonMarks = Partial<Record<CountWord, { at: number; how: How }>>;
export function readMarks(v: unknown): LessonMarks {
  if (!v || typeof v !== 'object') return {};
  return Object.fromEntries(Object.entries(v).filter(([w, m]) => { const k = m as { at?: unknown; how?: unknown } | null; return isCountWord(w) && typeof k?.at === 'number' && (k.how === 'own' || k.how === 'help'); })) as LessonMarks;
}
/** With a finished lesson in it. One gone back to after its feedback changes nothing: its first go is how it went. */
export function withLesson(marks: LessonMarks, chat: Pick<Chat, 'lines' | 'checkFrom'>, t: Tutoring, now: number): LessonMarks {
  if (chat.checkFrom !== undefined) return marks;
  return { ...marks, ...Object.fromEntries(wordsWent(chat, t).flatMap(({ word, how }) => (how ? [[word, { at: now, how }]] : []))) };
}

/** The start screen's line on the last lesson, or undefined when there's nothing in it to come back to. */
export function lastLesson(marks: LessonMarks): string | undefined {
  const words = COUNT_WORDS.filter((w) => marks[w]?.how === 'help');
  return words.length ? `Last time you needed help with ${words.length > 1 ? `${words.slice(0, -1).join(', ')} and ` : ''}${words[words.length - 1]}.` : undefined;
}

/** What Why? says, over its list. */
export const WHY_TEXT = 'To count things in Thai, you need an extra word after the number, called a classifier. English does this in “two glasses of milk”. Thai does it for everything.';

/** What Why? lists: the lesson's own words among the ones a beginner needs most, each with something counted to hear. */
export const WHY_ROWS: readonly { word: string; counts: string; example: string; english: string }[] = [
  { word: 'คน', counts: 'people', example: 'เพื่อนสองคน', english: 'two friends' },
  { word: 'ตัว', counts: 'animals and clothes', example: 'แมวสามตัว', english: 'three cats' },
  { word: 'ลูก', counts: COUNTS['ลูก'].on, example: 'มะม่วงสามลูก', english: 'three mangoes' },
  { word: 'ใบ', counts: COUNTS['ใบ'].on, example: 'กระเป๋าสองใบ', english: 'two bags' },
  { word: 'แก้ว', counts: COUNTS['แก้ว'].on, example: 'กาแฟสองแก้ว', english: 'two coffees' },
  { word: 'ขวด', counts: 'bottles', example: 'น้ำหนึ่งขวด', english: 'one bottle of water' },
];

/** Enough for the longest lesson to ask each word with something else every time. */
const DRAWS = 9, LEAST = 2, MOST = 4;
/** Which of the things a word is asked with has a new name, when there are others: not the first, which is for hearing the word itself. */
const NEW_AT = 2;
/** A new one. `known`: what the words known in the deck mean (pictureWords.ts), whose things come first but for one. */
export function makeLesson(marks: LessonMarks, known: ReadonlySet<string>, random: () => number = Math.random): Tutoring {
  const helped = COUNT_WORDS.filter((w) => marks[w]?.how === 'help');
  const draws = (word: CountWord): Draw[] => {
    const all = shuffled(countedBy(word), random), isKnown = (id: CountedId) => known.has(COUNTED[id].name);
    const own = all.filter(isKnown), news = all.filter((id) => !isKnown(id));
    const ids = own.length >= NEW_AT ? [...own.slice(0, NEW_AT), ...news.slice(0, 1), ...own.slice(NEW_AT), ...news.slice(1)] : [...own, ...news];
    let last = 0;
    return Array.from({ length: DRAWS }, (_, i): Draw => {
      let count = LEAST + Math.floor(random() * (MOST - LEAST + 1));
      if (count === last) count = count === MOST ? LEAST : count + 1;
      last = count;
      return { id: ids[i % ids.length]!, count };
    });
  };
  return {
    game: 'lesson', topic: 'market',
    words: [...helped, ...COUNT_WORDS.filter((w) => !helped.includes(w))],
    known: COUNT_WORDS.filter((w) => marks[w]),
    helped,
    things: { ลูก: draws('ลูก'), ใบ: draws('ใบ'), แก้ว: draws('แก้ว') },
    ...(Object.keys(marks).length ? { met: true as const } : {}),
  };
}
function shuffled<T>(list: readonly T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [out[i], out[j]] = [out[j]!, out[i]!]; }
  return out;
}

/** A saved one, or undefined when it can't be read whole. */
export function readTutoring(v: unknown): Tutoring | undefined {
  const t = v as Partial<Tutoring> | null | undefined;
  const words = (l: unknown): l is CountWord[] => Array.isArray(l) && l.every(isCountWord);
  if (t?.game !== 'lesson' || t.topic !== 'market' || !words(t.words) || !t.words.length || !words(t.known) || !words(t.helped)) return undefined;
  const things = COUNT_WORDS.map((w) => t.things?.[w]);
  if (!things.every((l) => Array.isArray(l) && l.length > 0 && l.every((d) => isCounted(d?.id) && Number.isInteger(d.count) && d.count > 0 && d.count <= 10))) return undefined;
  return { game: 'lesson', topic: 'market', words: t.words, known: t.known, helped: t.helped, things: t.things!, ...(t.met ? { met: true } : {}) };
}
