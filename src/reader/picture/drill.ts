// A drill with the tutor (docs/read-and-listen/architecture.md, Situations, "A drill"): one word or pattern in sentence after
// sentence, each use of it by itself and then all of them mixed. Claude wrote every round before it started (tutor_drill.py on
// the server); which one is asked next is decided only here, from the lines, and the server (drilling.py) says what each line
// did. What there is to drill is drillSubjects.ts. Pure, so it's tested; nothing here grades a card.
import type { Word } from '../api';
import type { components } from '../apiTypes.gen';
import type { Chat } from '../situations';
import type { Mood } from './people';
import { readDrawings } from './stage';

/** The most lines there are in one that goes on until the learner stops, which is as many as a copy of it can have (conversationCopies.ts). */
export const DRILL_LINES = 1000;
/** How much help the round being answered has had: how this use is said, and the sentence. */
export const NONE = 0, SHOWN = 1, TOLD = 2;
/** So many rounds later, one that needed help comes again. */
const COMES_BACK = 3;
/** With so few left, more are written for one that goes on. */
const FEW = 4;

export type DrillUse = components['schemas']['DrillUse'];
/** What's on the pad to answer with: a drawing by name, or a word with what it means. */
export type Cue = components['schemas']['DrillCue'];
type Written = components['schemas']['DrillRound'];
/** One thing she asks. `mixed`: nothing says which use it takes. It's known by its place in the list. */
export type Round = Omit<Written, 'words'>;
/** About how long it goes on, or until the learner stops it. */
export type Length = 5 | 10 | 'stop';
export const LENGTHS: readonly Length[] = [5, 10, 'stop'];

/** What a chat keeps of a drill. */
export interface Drill {
  game: 'drill';
  /** What's being drilled, as it heads the pad. */
  word: string;
  means: string;
  /** The ones picked, in the order they're drilled. */
  uses: DrillUse[];
  /** And the ones that weren't, for the next time. */
  rest: DrillUse[];
  length: Length;
  rounds: Round[];
  drawings: Record<string, string>;
}

/** What a line did, as the server sends it with the tutor's answer. `asks` is the round she's asking now, or null once it's over. */
export type Heard = 'right' | 'almost' | 'without' | 'hint' | 'other' | 'start';
/** How a round went: on their own, with help, or not said right in the end. */
export type Went = 'own' | 'help' | 'missed';
export interface Drilled { heard: Heard; asks: number | null; help: number; tries: number; how?: Went; /** The learner's own sentence put right, to say back. */ fixed?: { thai: string; english: string } }
const HEARD: readonly Heard[] = ['right', 'almost', 'without', 'hint', 'other', 'start'], WENT: readonly Went[] = ['own', 'help', 'missed'];
const text = (v: unknown): v is string => typeof v === 'string' && !!v.trim();
const count = (v: unknown, most = Infinity): number => (Number.isInteger(v) && (v as number) > 0 ? Math.min(v as number, most) : 0);
export function readDrilled(v: unknown): Drilled {
  const d = (v ?? {}) as Partial<Record<keyof Drilled, unknown>>, fixed = d.fixed as { thai?: unknown; english?: unknown } | null | undefined, how = WENT.find((h) => h === d.how);
  return {
    heard: HEARD.find((h) => h === d.heard) ?? 'other', asks: Number.isInteger(d.asks) && (d.asks as number) >= 0 ? (d.asks as number) : null, help: count(d.help, TOLD), tries: count(d.tries),
    ...(how ? { how } : {}), ...(text(fixed?.thai) ? { fixed: { thai: fixed.thai, english: text(fixed.english) ? fixed.english : '' } } : {}),
  };
}

type Lines = Pick<Chat, 'lines'>;

// ==== where it has got to ====

export interface Standing {
  /** The rounds that are done, in the order they were, and how each went. */
  done: { id: number; how: Went }[];
  /** The one being asked. Null before the first, and once it's over. */
  now: number | null;
  help: number;
  tries: number;
  fixed?: Drilled['fixed'];
  over: boolean;
}
export function standingOf({ lines }: Lines): Standing {
  const s: Standing = { done: [], now: null, help: NONE, tries: 0, over: false };
  for (const l of lines) {
    const d = l.speaker === 'them' ? l.turn.drilled : undefined;
    if (!d) continue;
    if (d.how && s.now !== null) s.done.push({ id: s.now, how: d.how });
    s.now = d.asks;
    s.help = d.help;
    s.tries = d.tries;
    s.fixed = d.fixed;
    s.over = d.asks === null;
  }
  return s;
}

/** What she asks once the one being answered is done, or null when that's the last. One that needed help comes again a little later, once. */
export function nextRound({ done, now }: Pick<Standing, 'done' | 'now'>, d: Pick<Drill, 'rounds' | 'length'>): number | null {
  const ids = done.map((r) => r.id), asked = new Set(now === null ? ids : [...ids, now]);
  const again = done.flatMap(({ id, how }, i) => (how !== 'own' && id !== now && ids.filter((x) => x === id).length === 1 ? [{ id, since: done.length - i }] : []));
  const ready = again.find((r) => r.since >= COMES_BACK), fresh = d.rounds.findIndex((_, i) => !asked.has(i));
  if (ready) return ready.id;
  if (fresh >= 0) return fresh;
  if (again.length) return again[0]!.id;
  // More didn't come in time: the one from longest ago.
  return d.length === 'stop' ? ids.find((id, i) => id !== now && ids.lastIndexOf(id) === i) ?? null : null;
}

/** Whether it's time to have more written, for one that goes on. */
export const wantsMore = (chat: Lines, d: Drill): boolean => {
  const { done, now, over } = standingOf(chat), asked = new Set([...done.map((r) => r.id), ...(now === null ? [] : [now])]);
  return d.length === 'stop' && !over && d.rounds.filter((_, i) => !asked.has(i)).length <= FEW;
};

// ==== what the server is sent ====

/** The newest lines, which is all she needs: each round stands by itself. */
export const LINES_SENT = 4;

const sentRound = (d: Drill, id: number | null) => {
  const r = id === null ? undefined : d.rounds[id], use = r && d.uses.find((u) => u.key === r.use);
  return r && use ? { id: id!, kind: r.kind, word: use.word, use: `${use.means}, as in ${use.text} (${use.english})`, ask: { thai: r.ask, english: r.ask_english }, answer: { thai: r.answer, english: r.answer_english }, also: r.also, glosses: r.glosses } : null;
};
export function drillSent(chat: Lines, d: Drill) {
  const s = standingOf(chat);
  return { things: 1, drill: { title: d.word, now: sentRound(d, s.now), then: sentRound(d, nextRound(s, d)), help: s.help, tries: s.tries, fixed: s.fixed ?? null, turn: s.done.length } };
}

// ==== the strip over the picture ====

/** A use in a word or two: "it's so now, and wasn't before" is "It's so now". */
export const useLabel = (u: Pick<DrillUse, 'means'>): string => capital(u.means.split(',')[0]!.trim());
const capital = (s: string): string => s.replace(/^./, (c) => c.toUpperCase());
const MIXED_NAMES = ['About you', 'About you', 'Both', 'All three'];

export interface Part { name: string; /** Of it that's done, 0 to 1. */ done: number; now: boolean }
/** Each use by itself, then the mixed part. The one being asked is the furthest one got to: a round that comes back doesn't go back to its own. */
export function partsOf(chat: Lines, d: Drill): Part[] {
  const s = standingOf(chat), done = new Set(s.done.map((r) => r.id)), asked = [...done, ...(s.now === null ? [] : [s.now])];
  const partOf = (r: Round): number => (r.mixed ? d.uses.length : Math.max(0, d.uses.findIndex((u) => u.key === r.use)));
  const at = Math.max(0, ...asked.flatMap((id) => (d.rounds[id] ? [partOf(d.rounds[id])] : [])));
  return [...d.uses.map(useLabel), MIXED_NAMES[d.uses.length] ?? 'All of them'].map((name, i) => {
    const ids = d.rounds.flatMap((r, id) => (partOf(r) === i ? [id] : [])), so = ids.filter((id) => done.has(id)).length;
    const total = i === d.uses.length && d.length === 'stop' ? so + FEW : ids.length;
    return { name, done: s.over ? 1 : total ? so / total : 0, now: !s.over && i === at };
  });
}

// ==== on the pad ====

export type DrillPage =
  /** Before the first round. */
  | { page: 'title' }
  /** What to say, and what to say it about: nothing for one that's about the learner. */
  | { page: 'ask'; tell: string; cues: readonly Cue[]; kind: Round['kind'] }
  /** The same with how this use is said, once help has been asked for. */
  | { page: 'like'; tell: string; cues: readonly Cue[]; kind: Round['kind']; use: DrillUse }
  /** The sentence, to say back. */
  | { page: 'told'; words: readonly Word[]; tell: string }
  | { page: 'over'; said: number };

const plain = (said: string): Word[] => [{ text: said, status: null, gloss: null, stretch: false, deck: false, grammar: null }];
export function drillPage(chat: Lines, d: Drill): DrillPage {
  const s = standingOf(chat), r = s.now === null ? undefined : d.rounds[s.now];
  if (s.over) return { page: 'over', said: sentencesSaid(chat) };
  if (!r) return { page: 'title' };
  if (s.help === TOLD) {
    const last = chat.lines.findLast((l) => l.speaker === 'them' && !!l.turn.pad);
    return { page: 'told', words: (last?.speaker === 'them' && last.turn.pad) || plain(s.fixed?.thai ?? r.answer), tell: r.tell };
  }
  const use = d.uses.find((u) => u.key === r.use);
  if (s.help === SHOWN && use) return { page: 'like', tell: r.tell, cues: r.cues, kind: r.kind, use };
  return { page: 'ask', tell: r.tell, cues: r.cues, kind: r.kind };
}

/** What's on it, for VoiceOver. */
export function drillPageSaid(p: DrillPage, d: Pick<Drill, 'word' | 'means'>): string {
  const cue = (c: Cue) => (c.drawing ? `a drawing: ${c.drawing.replace(/-/g, ' ')}` : c.word);
  const about = (q: { tell: string; cues: readonly Cue[] }) => `${q.tell}.${q.cues.length ? ` ${capital(q.cues.map(cue).join(', then '))}.` : ''}`.replace(/\.\./g, '.');
  switch (p.page) {
    case 'title': return `On the notepad: ${d.word}, ${d.means}.`;
    case 'ask': return `On the notepad: ${about(p)}`;
    case 'like': return `On the notepad: ${p.use.text}, ${p.use.english} ${about(p)}`;
    case 'told': return `On the notepad: ${p.words.map((w) => w.text).join('')}.`;
    case 'over': return `On the notepad: ${saidIt(p.said)}`;
  }
}

/** The button over the microphone: how this use is said first, then the sentence. None once she has told them. */
export function drillHelp(chat: Lines): { label: string; tap: 'hint' } | null {
  const s = standingOf(chat);
  return s.now === null || s.help >= TOLD ? null : { label: s.help === NONE ? 'Give me a hint' : 'Just tell me', tap: 'hint' };
}

/** How she looks: pleased after something right. */
export const drillMood = ({ lines }: Lines): Mood => {
  const last = lines.findLast((l) => l.speaker === 'them');
  return last?.speaker === 'them' && last.turn.drilled?.how && last.turn.drilled.how !== 'missed' ? 'laughing' : 'talking';
};

// ==== how it went ====

/** The sentences that were said right, with help or without. */
export const sentencesSaid = (chat: Lines): number => standingOf(chat).done.filter((r) => r.how !== 'missed').length;
export const saidIt = (said: number): string => `You said it in ${said} ${said === 1 ? 'sentence' : 'sentences'}.`;

/** Each use, and how it went the last time it was asked for: undefined for one that wasn't got to. */
export function usesWent(chat: Lines, d: Drill): { use: DrillUse; how?: 'own' | 'help' }[] {
  const { done } = standingOf(chat);
  return d.uses.map((use) => {
    const last = done.findLast((r) => d.rounds[r.id]?.use === use.key);
    return { use, ...(last ? { how: last.how === 'own' ? 'own' as const : 'help' as const } : {}) };
  });
}

/** The same, each with somewhere to start again from: the ones that needed help. */
export const neededHelp = (chat: Lines, d: Drill): DrillUse[] => usesWent(chat, d).flatMap(({ use, how }) => (how === 'help' ? [use] : []));

/** What a talk with the friend is led to after it (`SituationFocus`, as long as the server takes), so the word comes up there. */
export const drillFocus = (d: Pick<Drill, 'word' | 'means' | 'uses'>): { title: string; lead: string } => ({ title: `${d.word} (${d.means})`.slice(0, 80), lead: d.uses.reduce((said, u) => { const next = `${said ? `${said}; ` : ''}${u.text}: ${u.english}`; return next.length <= 160 ? next : said; }, '') });

// ==== kept with its conversation ====

const USE_KEYS = ['key', 'word', 'means', 'text', 'english', 'where'] as const;
export const readUse = (v: unknown): DrillUse | undefined => { const u = v as DrillUse | null | undefined; return USE_KEYS.every((k) => text(u?.[k])) ? (Object.fromEntries(USE_KEYS.map((k) => [k, u![k]])) as unknown as DrillUse) : undefined; };
export const readUses = (v: unknown): DrillUse[] => (Array.isArray(v) ? v : []).flatMap((u) => { const got = readUse(u); return got ? [got] : []; });
const KINDS: readonly Round['kind'][] = ['picture', 'change', 'join', 'free'];
function readRound(v: unknown): Round | undefined {
  const r = v as Partial<Round> | null | undefined, kind = KINDS.find((k) => k === r?.kind);
  if (!r || !kind || ![r.use, r.ask, r.tell, r.answer].every(text)) return undefined;
  return {
    use: r.use!, mixed: r.mixed === true, kind, ask: r.ask!, ask_english: r.ask_english ?? '', tell: r.tell!, answer: r.answer!, answer_english: r.answer_english ?? '',
    cues: (Array.isArray(r.cues) ? r.cues : []).filter((c) => text(c?.drawing) || text(c?.word)), also: (Array.isArray(r.also) ? r.also : []).filter(text),
    glosses: Object.fromEntries(Object.entries(r.glosses ?? {}).filter(([, e]) => text(e))),
  };
}
/** The rounds as they're kept, each use's together and then the mixed ones. */
export const keepRounds = (written: readonly unknown[], uses: readonly DrillUse[]): Round[] => {
  const all = written.flatMap((r) => { const got = readRound(r); return got && uses.some((u) => u.key === got.use) ? [got] : []; });
  return [...uses.flatMap((u) => all.filter((r) => !r.mixed && r.use === u.key)), ...all.filter((r) => r.mixed)];
};
/** With more rounds at the end, and their drawings. */
export const withMore = (d: Drill, more: Pick<Drill, 'rounds' | 'drawings'>): Drill => ({ ...d, rounds: [...d.rounds, ...more.rounds], drawings: { ...d.drawings, ...more.drawings } });
/** A chat that was sent off for an answer, with the rounds that came meanwhile (`now`). */
export const withMoreSince = <T extends Pick<Chat, 'picture'>>(sent: T, { picture: now }: Pick<Chat, 'picture'>): T =>
  (sent.picture?.game === 'drill' && now?.game === 'drill' && now.rounds.length > sent.picture.rounds.length ? { ...sent, picture: now } : sent);

/** A saved one, or undefined when it can't be read whole: a round is known by its place, so every one has to be there. */
export function readDrill(v: unknown): Drill | undefined {
  const d = v as Partial<Drill> | null | undefined, uses = readUses(d?.uses), rounds = (Array.isArray(d?.rounds) ? d.rounds : []).map(readRound), length = LENGTHS.find((l) => l === d?.length);
  if (d?.game !== 'drill' || !text(d.word) || !text(d.means) || !length || !uses.length || !rounds.length || rounds.some((r) => !r)) return undefined;
  return { game: 'drill', word: d.word, means: d.means, uses, rest: readUses(d.rest), length, rounds: rounds as Round[], drawings: readDrawings(d.drawings) };
}
