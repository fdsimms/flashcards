// Meeting someone at the bar (docs/read-and-listen/architecture.md, Situations, "Meeting someone"): the learner finds out
// five things about a stranger (strangers.ts), then introduces them to their friend from memory. What they've found out, what
// the stranger understood of them, when the friend walks in and what the friend has been told are worked out here from what
// each of the other two's lines did (`Met`), never by Claude. Pure, so it's tested; nothing here grades a card.
import type { SituationFeedback, SituationTurn } from '../api';
import { FRIENDS } from '../justTalk';
import type { Chat } from '../situations';
import type { Bubble, BubbleId } from './bar';
import type { Mood } from './people';
import { FACTS, factDrawing, factOf, isFact, JOBS, LIKES, personSent, type Fact, type Meeting } from './strangers';

/** Lines in a conversation here, more than in the others (the server's meeting.py has the same). */
export const MEETING_LINES = 80;
/** How many times the learner speaks before the friend walks in, whatever is still unknown. */
const SOON = 16;

export type Who = 'stranger' | 'friend';
/** Something the stranger took the learner to have said of themselves: what it's about, and what it was, in English, with its drawing where there's one. */
interface Understood { about: string; what: string; picture?: string; fixed?: true }
interface Introduced { fact: Fact; what: string; right: boolean }
/** What one of their lines did, as the server sends it (meeting.py). */
export interface Met {
  who: Who;
  /** What it told the learner about the stranger. */
  told: Fact[];
  /** What the learner's line before it was understood as, about the learner. */
  heard: Understood[];
  /** What the learner's line before it told the friend about the stranger. */
  introduced: Introduced[];
  mood: Mood;
}

export interface Heard {
  about: string;
  what: string;
  picture?: string;
  /** What it was taken for before the learner put it right. */
  first?: string;
}
export interface Told {
  /** The learner's line that said it right, by its index. */
  line?: number;
  /** What they said it was before the stranger put them right. */
  first?: string;
  /** They asked the stranger for it again, though they'd been told. */
  again?: true;
}
/** How the evening stands. */
export interface Evening {
  /** What the learner has been told about the stranger. */
  known: ReadonlySet<Fact>;
  heard: Heard[];
  /** The friend is there. */
  here: boolean;
  /** What the friend has been told, or what the learner has tried to tell them. */
  told: Partial<Record<Fact, Told & { right: boolean; what: string }>>;
}

type Lines = Pick<Chat, 'lines'>;
const START: Evening = { known: new Set(), heard: [], here: false, told: {} };

/** How things stand after what's been said. */
export const eveningOf = (chat: Lines, m: Meeting): Evening => chat.lines.reduce<Evening>((was, l, i) => (l.speaker === 'them' && l.turn.met ? after(was, l.turn, l.turn.met, i - 1, m) : was), START);

/** Whether their name is in a line: one of its words, since in Thai and Japanese nothing stands between them. */
const saysName = (turn: Pick<SituationTurn, 'line' | 'words'>, name: string): boolean => turn.words.some((w) => w.text === name) || new RegExp(`(?<![\\p{L}\\p{M}])${name}(?![\\p{L}\\p{M}])`, 'u').test(turn.line);

function after(was: Evening, turn: Pick<SituationTurn, 'line' | 'words'>, met: Met, mine: number, m: Meeting): Evening {
  const known = new Set(was.known), told = { ...was.told };
  let heard = was.heard;
  for (const { about, what, picture, fixed } of met.heard) {
    const before = heard.find((h) => h.about === about);
    const first = before && (before.first ?? (fixed && before.what !== what ? before.what : undefined));
    const now: Heard = { about, what, ...(picture ? { picture } : {}), ...(first && first !== what ? { first } : {}) };
    // Something changed goes last, with what's new: that's the end the strip shows.
    heard = before && before.what === what ? heard.map((h) => (h === before ? now : h)) : [...heard.filter((h) => h !== before), now];
  }
  const here = was.here || met.who === 'friend';
  for (const { fact, what, right } of met.introduced) {
    const before = told[fact];
    // Said right once, it stays so: the friend has heard it.
    if (before?.right) continue;
    const first = before?.first ?? (right ? undefined : what);
    told[fact] = { what, right, ...(before?.again ? { again: true as const } : {}), ...(first ? { first } : {}), ...(right ? { line: mine } : {}) };
  }
  if (met.who === 'stranger') {
    // A name said without the server marking it is a name told all the same: it's on the screen.
    for (const fact of [...met.told, ...(saysName(turn, m.spelled) ? ['name' as const] : [])]) {
      // Putting the learner right isn't being asked again.
      if (was.here && was.known.has(fact) && !told[fact]?.right && !met.introduced.some((i) => i.fact === fact)) told[fact] = { what: '', right: false, ...told[fact], again: true };
      known.add(fact);
    }
  }
  return { known, heard, here, told };
}

const mineIn = (chat: Lines): number => chat.lines.filter((l) => l.speaker === 'you').length;
const longEnough = (chat: Lines): boolean => mineIn(chat) >= SOON;

/** Whether the friend has just walked in: everything there is to find out has been, or it's gone on long enough, and it's the learner's turn. They come over once the learner says so (`conversationOf`). */
export function walkedIn(chat: Pick<Chat, 'lines' | 'done'>, m: Meeting): boolean {
  const last = chat.lines[chat.lines.length - 1], now = eveningOf(chat, m);
  return !chat.done && last?.speaker === 'them' && !now.here && (now.known.size === FACTS.length || longEnough(chat));
}

/** What the button that brings them over says. */
export const introduceLabel = (now: Evening, m: Meeting): string => `Introduce ${now.known.has('name') ? m.name : they(m).them} to ${friendOf(m)}`;
/** Who an answer being waited for can come from, as a name in a sentence. */
export const whoAnswers = (chat: Lines, m: Meeting): string => { const now = eveningOf(chat, m), name = strangerName(now, m); return now.here ? `${name} or ${friendOf(m)}` : name; };
/** Over what the stranger has understood of the learner. */
export const heardTitle = (now: Evening, m: Meeting): string => `What ${now.known.has('name') ? `${m.name} knows` : 'they know'} about you`;
/** One of those, for a tap on its picture: "Pet: a horse". */
export const heardLabel = ({ about, what }: Heard): string => `${about[0]!.toUpperCase()}${about.slice(1)}: ${what}`;

/** Who said the line at `index`. */
export function whoSaid(chat: Lines, index: number): Who {
  const l = chat.lines[index];
  return l?.speaker === 'them' && l.turn.met?.who === 'friend' ? 'friend' : 'stranger';
}

export const friendOf = (m: Meeting): string => FRIENDS[m.language].name;
/** What the stranger is called before the learner has asked. */
const NO_NAME = 'Someone new';
export const strangerName = (now: Evening, m: Meeting): string => (now.known.has('name') ? m.name : NO_NAME);
/** Who a line of theirs is by, as the screen writes it: a name once it's known, on the lines from before too. */
export const nameAbove = (chat: Lines, index: number, m: Meeting): string => (whoSaid(chat, index) === 'friend' ? friendOf(m) : strangerName(eveningOf(chat, m), m));

// ==== as the picture shows it ====

/** What's in a bubble: the thing's drawing, or its words where there's none (`bubbleWords`). */
const filled = (m: Meeting, fact: BubbleId): Bubble => { const picture = factDrawing(m, fact); return picture ? { picture } : {}; };
/** The facts there to see: what the learner knows, or once the friend is there, what the friend does. */
export const shownFacts = (now: Evening): Fact[] => FACTS.filter((f) => (now.here ? now.told[f]?.right : now.known.has(f)));
export const bubblesOf = (now: Evening, m: Meeting): Partial<Record<BubbleId, Bubble>> => Object.fromEntries(shownFacts(now).flatMap((f) => (f === 'name' ? [] : [[f, filled(m, f)]])));
/** A place's name, with a line for each of its words. */
export const bubbleWords = (m: Meeting, fact: Fact): string[] => (factDrawing(m, fact) ? [] : factOf(m, fact).split(' '));

/** What the newest line changed, for what drops into place: facts, and what was understood of the learner. */
export function freshIn(chat: Lines, m: Meeting): { facts: Fact[]; about: string[] } {
  if (chat.lines[chat.lines.length - 1]?.speaker !== 'them') return { facts: [], about: [] };
  const was = eveningOf({ lines: chat.lines.slice(0, -1) }, m), now = eveningOf(chat, m);
  const had = was.here === now.here ? shownFacts(was) : shownFacts(now);
  return { facts: shownFacts(now).filter((f) => !had.includes(f)), about: now.heard.filter((h) => was.heard.find((w) => w.about === h.about)?.what !== h.what).map((h) => h.about) };
}

/** How the two of them look: whoever spoke last as their line says, and the other one listening. */
export function moodsIn(chat: Pick<Chat, 'lines' | 'done'>): Record<Who, Mood> {
  const last = chat.lines.map((l, i) => ({ l, who: whoSaid(chat, i) })).filter(({ l }) => l.speaker === 'them').at(-1);
  const mood = last?.l.speaker === 'them' ? last.l.turn.met?.mood ?? 'talking' : 'talking';
  // Everything told, they both laugh at what they have in common.
  const other: Mood = chat.done ? 'laughing' : 'listening';
  return last?.who === 'friend' ? { stranger: other, friend: mood } : { stranger: mood, friend: other };
}

const they = (m: Meeting) => (m.gender === 'female' ? { they: 'she', them: 'her', their: 'her' } : { they: 'he', them: 'him', their: 'his' });

/** The line under the picture: what there is to do with the friend there, or that they've walked in. */
export function barNote(now: Evening, m: Meeting, done: boolean): string {
  const friend = friendOf(m), name = strangerName(now, m);
  const left = FACTS.filter((f) => !now.told[f]?.right);
  if (!left.length) return `${friend} knows all about ${m.name}.`;
  if (done) return `You told ${friend} ${shownFacts(now).length} of ${FACTS.length} things.`;
  // A name has no bubble that's still empty to see.
  return left.length === 1 ? `One thing left: ${lower(trayTitle(left[0]!, now, m))}.` : `Tell ${friend} what you remember about ${name === NO_NAME ? 'them' : name}.`;
}

/** What VoiceOver says of the picture: who is there and what's known of them. */
export function barSaid(now: Evening, m: Meeting): string {
  const friend = friendOf(m), known = shownFacts(now).filter((f) => f !== 'name').map((f) => `${LABELS[f]}: ${factOf(m, f)}`);
  const who = now.here ? `${strangerName(now, m)} and ${friend} at the bar.` : `${strangerName(now, m)} at the bar.`;
  const what = now.here ? `What ${friend} knows: ` : 'What you know: ';
  return `${who} ${what}${known.length ? `${known.join('. ')}.` : 'nothing yet.'}`;
}

const lower = (s: string) => s[0]!.toLowerCase() + s.slice(1);

/** What a bubble is for, while it's empty. */
export const LABELS: Record<Fact, string> = { name: 'Name', from: 'From', work: 'Work', loves: 'Loves', hates: "Can't stand" };
/** What's over the ways to ask for each, which a tap on an empty one opens. */
const ASK_TITLES: Record<Fact, string> = { name: 'Ask for their name', from: "Ask where they're from", work: 'Ask what they do', loves: 'Ask what they love', hates: "Ask what they can't stand" };
export function trayTitle(fact: Fact, now: Evening, m: Meeting): string {
  if (!now.here) return ASK_TITLES[fact];
  const { they: one, their } = they(m);
  return { name: `Say ${their} name`, from: `Say where ${one}'s from`, work: `Say what ${one} does`, loves: `Say what ${one} loves`, hates: `Say what ${one} can't stand` }[fact];
}
/** What VoiceOver calls an empty one. */
export const waysLabel = (fact: Fact, now: Evening, m: Meeting): string => `Ways to ${lower(trayTitle(fact, now, m))}`;
/** Over the line that asks the stranger for it, with the friend there. */
export const askLabel = (fact: Fact, now: Evening, m: Meeting): string => (now.known.has(fact) ? `Forgot? Ask ${they(m).them} again.` : `You didn't find this out. Ask ${they(m).them} now.`);

// ==== what the server is sent ====

/** The most of these it's sent, the newest: as many as the feedback's facts about a picture (describing.py). */
const MOST_HEARD = 40;

/** What a turn is sent: who they are, and where things stand before the next line. */
export function meetingSent(chat: Lines, m: Meeting) {
  const now = eveningOf(chat, m), last = chat.lines[chat.lines.length - 1];
  const here = now.here ? 'yes' as const : last?.speaker === 'them' ? 'now' as const : 'no' as const;
  return {
    things: FACTS.length,
    meeting: {
      ...personSent(m), here, soon: !now.here && longEnough(chat), known: FACTS.filter((f) => now.known.has(f)),
      heard: now.heard.slice(-MOST_HEARD).map(({ about, what }) => ({ about, what })),
      told: FACTS.flatMap((fact) => { const t = now.told[fact]; return t?.what ? [{ fact, what: t.what, right: t.right }] : []; }),
    },
  };
}

/** One of the facts as a sentence said to the friend, in English. */
export function factSaid(m: Meeting, fact: Fact): string {
  switch (fact) {
    case 'name': return `This is ${m.name}.`;
    case 'from': return `${m.name} is from ${m.home}.`;
    case 'work': return `${m.name} is ${JOBS[m.work].english}.`;
    case 'loves': return `${m.name} loves ${LIKES[m.loves].english}.`;
    case 'hates': return `${m.name} can't stand ${LIKES[m.hates].english}.`;
  }
}

/** What the friend never heard, once they were there to. */
const untold = (now: Evening): Fact[] => (now.here ? FACTS.filter((f) => !now.told[f]?.right) : []);

/** What the feedback is sent besides: what the stranger understood of the learner, and what the friend never heard. */
export function meetingAnswer(chat: Lines, m: Meeting) {
  const now = eveningOf(chat, m);
  return {
    shows: now.heard.slice(-MOST_HEARD).map((h) => `${h.about}: ${h.first ? `${h.first}, until the learner put it right: ` : ''}${h.what}`),
    off: untold(now).map((f) => factSaid(m, f)),
  };
}

// ==== how it went ====

/** What was said of a fact to the friend: the learner's own line, or for one they never told, how to say it. */
export interface ToldLine {
  fact: Fact;
  /** '' where Claude gave none for one never told. */
  line: string;
  english: string;
  /** What's worth knowing about how it went, each a line of its own. */
  notes: string[];
}
/** Something the stranger understood, for the strip, with the two words where one was taken for another. */
export interface MixUp {
  heard: Heard;
  /** The word they heard and the one that was meant, in the language, each with its English. */
  words: { word: string; english: string }[];
  said: string;
}
export interface Went {
  title: string;
  said: string[];
  told: ToldLine[];
  heard: Heard[];
  mixed: MixUp[];
}

type Fed = Pick<SituationFeedback, 'said' | 'mixed'> & { lines: readonly Pick<SituationFeedback['lines'][number], 'index' | 'corrected' | 'corrected_english' | 'meant'>[] };

/** How it went: who was introduced to whom, what the learner told the friend, and what the stranger took them to have said. */
export function wentAtBar(chat: Lines, m: Meeting, feedback: Fed): Went {
  const now = eveningOf(chat, m), friend = friendOf(m), { them } = they(m), right = shownFacts(now);
  const count = (n: number) => `${n} of ${FACTS.length} things`;
  const both = m.shared === 'loves' ? `${m.name} and ${friend} both love ${LIKES[m.loves].english}.` : `Neither of them can stand ${LIKES[m.hates].english}.`;
  const title = now.here && right.length ? `You introduced ${m.name} to ${friend}` : `You met ${m.name}`;
  const said = !now.here ? [now.known.size === FACTS.length ? `You found out all ${FACTS.length} things about ${them}.` : `You found out ${count(now.known.size)} about ${them}.`]
    : [...(right.length === FACTS.length ? [] : [`You told ${friend} ${count(right.length)} about ${them}.`]), ...(now.told[m.shared]?.right ? [both] : [])];
  const lineOf = (i: number | undefined): { line: string; english: string } | undefined => {
    const l = i === undefined ? undefined : chat.lines[i], f = feedback.lines.find((x) => x.index === i);
    return l?.speaker === 'you' ? { line: f?.corrected || l.text, english: f?.corrected_english || f?.meant || '' } : undefined;
  };
  const missing = untold(now);
  const told = now.here ? FACTS.map((fact): ToldLine => {
    const t = now.told[fact], mine = t?.right ? lineOf(t.line) : undefined;
    if (!mine) return { fact, line: feedback.said?.[missing.indexOf(fact)] ?? '', english: factSaid(m, fact), notes: [`You didn't tell ${friend} this. You could say it like this.`] };
    const notes = [...(t!.again ? [`You asked ${them} again first.`] : []), ...(t!.first ? [`You said “${t!.first}” first, and ${m.name} corrected you.`] : [])];
    return { fact, ...mine, english: mine.english || factSaid(m, fact), notes };
  }) : [];
  const shown = now.heard.slice(-MOST_HEARD);
  const mixed = (feedback.mixed ?? []).flatMap(({ number, heard, heard_english, meant, meant_english }): MixUp[] => {
    const at = shown[number - 1];
    if (!at) return [];
    return [{ heard: at, words: [{ word: meant, english: meant_english }, { word: heard, english: heard_english }], said: at.first ? `${m.name} heard “${heard_english}” first. You corrected ${them}.` : `${m.name} heard “${heard_english}”, not “${meant_english}”, and still thinks so.` }];
  });
  return { title, said, told, heard: now.heard, mixed };
}

// ==== reading one back ====

const MOODS: readonly Mood[] = ['listening', 'talking', 'laughing', 'surprised', 'sorry'];
const items = (v: unknown): Partial<Record<string, unknown>>[] => (Array.isArray(v) ? v : []).filter((x) => typeof x === 'object' && !!x);
const isText = (v: unknown): v is string => typeof v === 'string' && !!v;

/** What a line did, leaving out what this app doesn't have (a newer server's). */
export function readMet(v: unknown): Met {
  const r = v as Partial<Record<keyof Met, unknown>> | null | undefined;
  return {
    who: r?.who === 'friend' ? 'friend' : 'stranger',
    told: (Array.isArray(r?.told) ? r.told : []).filter(isFact),
    heard: items(r?.heard).flatMap(({ about, what, picture, fixed }) => (isText(about) && isText(what) ? [{ about, what, ...(isText(picture) ? { picture } : {}), ...(fixed === true ? { fixed } : {}) }] : [])),
    introduced: items(r?.introduced).flatMap(({ fact, what, right }) => (isFact(fact) && isText(what) ? [{ fact, what, right: right === true }] : [])),
    mood: MOODS.find((x) => x === r?.mood) ?? 'talking',
  };
}

