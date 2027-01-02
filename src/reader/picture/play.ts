// A role-play with the tutor (docs/read-and-listen/architecture.md, Situations, "A role-play"): she and the learner go to a place
// Claude wrote (stage.ts draws it), with three things to get done there, and then go over what wasn't right in it, back at her
// table. Where it has got to is worked out here from its lines; the server (acting.py) says what each line did. Pure, so it's
// tested; nothing here grades a card.
import type { SituationFeedback, SituationTurn, Word } from '../api';
import type { components } from '../apiTypes.gen';
import { lineRight } from '../notMistake';
import type { Chat } from '../situations';
import { TUTOR } from './lesson';
import type { Mood } from './people';
import { drawnIn, readDrawings, readStage, type Stage } from './stage';

/** Lines in each of its two parts, as the server takes them (situations.py, MAX_LINES). */
export const PART_LINES = 40;
/** The most lines gone over, as the server's played.py has it: the ones a learner can keep in mind (the owner's choice, 2 January 2027). */
export const MAX_FIXES = 3;
/** How much help the line being put right has had: what's off in it, and how it's said. */
export const NONE = 0, SHOWN = 1, TOLD = 2;

/** One of the learner's lines to put right, and what the feedback says is off in it, which is the hint. */
export interface Fix { said: string; right: string; english: string; note: string }

/** What a chat keeps of a role-play, as Claude wrote it. */
export interface RolePlay {
  game: 'play';
  /** What was asked for, which is what it's kept and asked for again by. */
  place: string;
  title: string;
  you: string;
  who: string;
  goals: string[];
  /** What she knows of the place, sent with each turn and never shown. */
  facts: string[];
  stage: Stage;
  drawings: Record<string, string>;
  /** The drawings Claude made, which the learner can say look wrong, and the ones it still has to make. */
  made: string[];
  toDraw: { name: string; what: string }[];
  /** What she says before they go. */
  ready?: SituationTurn;
  /** They've gone there. */
  there?: true;
  /** Back at her table: the first line said there, and the lines to put right. */
  back?: { at: number; fixes: Fix[] };
  /** The goals that got done as the learner says it was, once they've put right what Claude took for done. */
  marked?: number[];
}

/** What a line did, as the server sends it with the tutor's answer: in the place, which goals it got done; at the table, where putting them right has got to. */
export type Heard = 'right' | 'almost' | 'hint' | 'other' | 'start';
export type How = 'own' | 'help';
export interface Played { goals: number[]; heard?: Heard; at: number; help: number; tries: number; /** How the line just finished went. */ how?: How }
const HEARD: readonly Heard[] = ['right', 'almost', 'hint', 'other', 'start'];
const count = (v: unknown, most = Infinity): number => (Number.isInteger(v) && (v as number) > 0 ? Math.min(v as number, most) : 0);
const numbers = (v: unknown): number[] => (Array.isArray(v) ? v : []).filter((n): n is number => Number.isInteger(n) && n > 0);
export function readPlayed(v: unknown): Played {
  const d = (v ?? {}) as Partial<Record<keyof Played, unknown>>, heard = HEARD.find((h) => h === d.heard);
  return { goals: numbers(d.goals), ...(heard ? { heard } : {}), at: count(d.at, MAX_FIXES), help: count(d.help, TOLD), tries: count(d.tries), ...(d.how === 'own' || d.how === 'help' ? { how: d.how } : {}) };
}

/** One to start, from what the server wrote for `place`. */
export const makePlay = (place: string, p: components['schemas']['PlaceOut']): RolePlay | undefined => readPlay({ ...p, game: 'play', place, toDraw: p.to_draw });

type Lines = Pick<Chat, 'lines'>;

// ==== where it has got to ====

/** The lines said in the place, and the ones back at her table. */
export const linesThere = <T>(lines: readonly T[], p: RolePlay): T[] => lines.slice(0, p.back?.at);
export const linesBack = <T>(lines: readonly T[], p: RolePlay): T[] => (p.back ? lines.slice(p.back.at) : []);
const playedIn = (lines: Chat['lines']): Played[] => lines.flatMap((l) => (l.speaker === 'them' && l.turn.played ? [l.turn.played] : []));

/** The goals that got done, counted from 1. Her first line can't have done any. */
export const goalsDone = ({ lines }: Lines, p: RolePlay): number[] =>
  p.marked ?? [...new Set(playedIn(linesThere(lines, p).slice(1)).flatMap((d) => d.goals))].filter((n) => n <= p.goals.length).sort();
/** With one of them said to be done after all, or not. */
export const withMarked = (chat: Lines, p: RolePlay, goal: number): RolePlay => {
  const done = goalsDone(chat, p);
  return { ...p, marked: done.includes(goal) ? done.filter((n) => n !== goal) : [...done, goal].sort() };
};

interface Fixing { at: number; help: number; tries: number }
/** Which line is being put right now, and how much help it has had. */
export function fixingNow({ lines }: Lines, p: RolePlay): Fixing {
  const now = playedIn(linesBack(lines, p)).pop();
  return { at: now?.at ?? 0, help: now?.help ?? NONE, tries: now?.tries ?? 0 };
}
/** How each of them went, and undefined for one that wasn't got to. */
export function fixesWent({ lines }: Lines, p: RolePlay): { fix: Fix; how?: How }[] {
  const went = playedIn(linesBack(lines, p)).flatMap((d) => (d.how ? [d.how] : []));
  return (p.back?.fixes ?? []).map((fix, i) => ({ fix, ...(went[i] ? { how: went[i] } : {}) }));
}

/** The lines to go over: up to three the feedback corrected, the ones that were wrong before the ones that were nearly right, in the order they were said. */
export function fixesOf(chat: Lines, feedback: Pick<SituationFeedback, 'lines'>): Fix[] {
  const off = feedback.lines.filter((l) => !lineRight(l) && !!l.corrected.trim());
  const first = [...off].sort((a, b) => Number(a.verdict !== 'wrong') - Number(b.verdict !== 'wrong') || a.index - b.index).slice(0, MAX_FIXES);
  return first.sort((a, b) => a.index - b.index).flatMap((l) => {
    const mine = chat.lines[l.index];
    return mine?.speaker === 'you' ? [{ said: mine.text, right: l.corrected, english: l.corrected_english ?? '', note: l.note }] : [];
  });
}
/** Back at her table, with the feedback that came on what was said. `marked` goes: Claude judges again after going back to a line. */
export const withBack = (p: RolePlay, chat: Lines, feedback: Pick<SituationFeedback, 'lines'>): RolePlay => ({ ...p, back: { at: chat.lines.length, fixes: fixesOf(chat, feedback) } });
/** As it was with only so many lines said: gone back into the place, there's nothing to go over yet. */
export function playAt({ back, marked: _, ...p }: RolePlay, lines: number): RolePlay {
  return back && lines >= back.at ? { ...p, back } : p;
}

/** They've come back to her table, and nothing has been said there yet. */
export const justBack = ({ picture: p, lines }: Pick<Chat, 'picture' | 'lines'>): boolean => p?.game === 'play' && p.back?.at === lines.length;

/** The most lines its conversation can have as it stands: each part has its own. */
export const playLines = (p: RolePlay): number => (p.back?.at ?? 0) + PART_LINES;

// ==== what the server is sent ====

export const playSent = (chat: Lines, p: RolePlay) => ({
  things: p.goals.length,
  play: {
    title: p.title, you: p.you, who: p.who, goals: p.goals, facts: p.facts, done: goalsDone(chat, p),
    ...(p.back ? { part: 'table' as const, fixes: p.back.fixes.map(({ note: _, ...f }) => f), ...fixingNow(chat, p) } : { part: 'there' as const, at: 0, help: NONE, tries: 0 }),
  },
});

// ==== on the pad, and under the picture ====

export type PlayPage =
  /** What there is to get done, and what got done once they're back, while she looks through the lines. */
  | { page: 'goals'; done: readonly number[] }
  /** A line to put right, with what's off in it once that's been asked for, and how it's said once she has told them. */
  | { page: 'fix'; words: readonly Word[]; note?: string; told?: boolean }
  /** The last one as it's said, or nothing was wrong. */
  | { page: 'over'; words: readonly Word[]; how?: How; none?: boolean };

/** A line as words before the server has sent them with their meanings, which is only until her first line there. */
const plain = (text: string): Word[] => [{ text, status: null, gloss: null, stretch: false, deck: false, grammar: null }];

/** What's on the pad: what there is to get done until there's feedback on how it went. */
export function playPage(chat: Lines, p: RolePlay): PlayPage {
  if (!p.back) return { page: 'goals', done: goalsDone(chat, p) };
  const { fixes } = p.back, now = fixingNow(chat, p), fix = fixes[now.at];
  const last = linesBack(chat.lines, p).findLast((l) => l.speaker === 'them'), pad = last?.speaker === 'them' ? last.turn.pad : undefined;
  if (!fixes.length) return { page: 'over', words: [], none: true };
  if (!fix) { const how = fixesWent(chat, p)[fixes.length - 1]?.how; return { page: 'over', words: pad ?? plain(fixes[fixes.length - 1]!.right), ...(how ? { how } : {}) }; }
  return { page: 'fix', words: pad ?? plain(fix.said), ...(now.help === SHOWN && fix.note ? { note: fix.note } : {}), ...(now.help === TOLD ? { told: true } : {}) };
}

const sentence = (words: readonly Word[]): string => words.map((w) => w.text).join('');
/** What's on it, for VoiceOver. */
export function playPageSaid(page: PlayPage, p: RolePlay): string {
  switch (page.page) {
    case 'goals': return `On the notepad: ${p.goals.map((g, i) => `${g}${page.done.includes(i + 1) ? ', done' : ''}`).join('. ')}.`;
    case 'fix': return `On the notepad: ${page.told ? "How it's said:" : 'What would you change?'} ${sentence(page.words)}.${page.note ? ` ${page.note}` : ''}`;
    case 'over': return page.none ? 'On the notepad: nothing to fix.' : `On the notepad: ${sentence(page.words)}. ${howSaid(page.how)}`;
  }
}
export const howSaid = (how: How | undefined): string => (how === 'own' ? 'You got this one on your own.' : how === 'help' ? 'You got this one with help.' : '');

/** The button over the microphone at her table: what's off first, then how it's said. None once she has told them. */
export function playHelp(chat: Lines, p: RolePlay): { label: string; tap: 'hint' } | null {
  const now = fixingNow(chat, p);
  return !p.back || !p.back.fixes[now.at] || now.help >= TOLD ? null : { label: now.help === NONE ? 'Give me a hint' : 'Just tell me', tap: 'hint' };
}

const newest = (lines: Chat['lines']): Played | undefined => { const l = lines.findLast((x) => x.speaker === 'them'); return l?.speaker === 'them' ? l.turn.played : undefined; };
/** How she looks at her table, and in the place: as the place has her to begin with, and pleased when something has just got done. */
export const padMood = (chat: Lines, p: RolePlay): Mood => (!p.back || newest(chat.lines)?.heard === 'right' ? 'laughing' : 'talking');
export const thereMood = ({ lines }: Lines, p: RolePlay): Stage['mood'] => {
  const said = linesThere(lines, p);
  return said.length < 2 ? p.stage.mood : newest(said)?.goals.length ? 'laughing' : 'talking';
};

/** The goal under the picture: the first one that isn't done. None once they all are. */
export function goalNow(chat: Lines, p: RolePlay): { at: number; goal: string } | null {
  const done = goalsDone(chat, p), i = p.goals.findIndex((_, n) => !done.includes(n + 1));
  return i < 0 ? null : { at: i + 1, goal: p.goals[i]! };
}
/** Who says a line: whoever she plays there, and herself before and after. */
export const playName = (p: RolePlay, index: number): string => (p.there && index < (p.back?.at ?? Infinity) ? p.who : TUTOR.name);
/** What the screen is called. */
export const playTitle = (p: RolePlay): string => (p.back ? 'Go over it' : p.there ? p.title : TUTOR.name);

// ==== drawings on their way ====

/** With the ones that have come. Asked for and not come, one is left out of the picture. */
export function withDrawn(p: RolePlay, drawn: Readonly<Record<string, string>>, asked: readonly string[]): RolePlay {
  const got = Object.fromEntries(Object.entries(readDrawings(drawn)).filter(([name]) => drawnIn(p.stage).includes(name)));
  return { ...p, drawings: { ...p.drawings, ...got }, made: [...new Set([...p.made, ...Object.keys(got)])], toDraw: p.toDraw.filter((t) => !asked.includes(t.name)) };
}

/** A chat that was sent off for an answer, with the drawings that came meanwhile (`now`). */
export const withDrawnSince = <T extends Pick<Chat, 'picture'>>(sent: T, { picture: now }: Pick<Chat, 'picture'>): T =>
  (sent.picture?.game === 'play' && now?.game === 'play' ? { ...sent, picture: { ...sent.picture, drawings: now.drawings, made: now.made, toDraw: now.toDraw } } : sent);

// ==== kept with its conversation ====

const text = (v: unknown): v is string => typeof v === 'string' && !!v.trim();
const texts = (v: unknown): string[] => (Array.isArray(v) ? v : []).filter(text);
function readBack(v: unknown): RolePlay['back'] {
  const b = v as Partial<NonNullable<RolePlay['back']>> | null | undefined;
  if (!b || !Number.isInteger(b.at) || b.at! < 0 || !Array.isArray(b.fixes)) return undefined;
  return { at: b.at!, fixes: b.fixes.flatMap((f) => (text(f?.said) && text(f.right) ? [{ said: f.said, right: f.right, english: text(f.english) ? f.english : '', note: text(f.note) ? f.note : '' }] : [])) };
}
/** A saved one, or undefined when it can't be read whole. */
export function readPlay(v: unknown): RolePlay | undefined {
  const p = v as Partial<RolePlay> | null | undefined, stage = readStage(p?.stage), goals = texts(p?.goals), back = readBack(p?.back);
  if (p?.game !== 'play' || !stage || !goals.length || !text(p.place) || !text(p.title) || !text(p.you) || !text(p.who) || (p.back && !back)) return undefined;
  return {
    game: 'play', place: p.place, title: p.title, you: p.you, who: p.who, goals, facts: texts(p.facts), stage, drawings: readDrawings(p.drawings), made: texts(p.made),
    toDraw: (Array.isArray(p.toDraw) ? p.toDraw : []).filter((t) => text(t?.name) && text(t.what)),
    ...(text(p.ready?.line) ? { ready: p.ready } : {}), ...(p.there ? { there: true } : {}), ...(back ? { back } : {}), ...(p.marked ? { marked: numbers(p.marked) } : {}),
  };
}
