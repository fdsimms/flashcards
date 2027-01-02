// Meeting someone at the bar (docs/read-and-listen/architecture.md, Situations, "Meeting someone"): there are five things to
// find out about a stranger (strangers.ts). What's been found out and what the stranger understood of the learner are worked
// out here from what each of their lines did (`Met`), never by Claude. Someone they've met before (`Meeting.back`,
// regulars.ts) is talked with from memory: what they remember fills in. Pure, so it's tested; nothing here grades a card.
//
// It's only the two of them and the waiter, and it goes on until the learner ends it. The language's friend isn't there: the
// learner can call them afterwards and tell them about it (tellFriend.ts). The owner's choice, 2 January 2027, over the
// friend walking in partway to be introduced and told everything from memory, which cut the talk short and felt like a quiz,
// and over the friend coming over only when asked to.
import type { SituationFeedback, SituationTurn } from '../api';
import { FRIENDS } from '../justTalk';
import type { Chat } from '../situations';
import type { Bubble, BubbleId, Spot } from './bar';
import { listed, type FoodId } from './foods';
import { afterServed, menuSent, newTab, putDown, readServed, slipNote, tableSaid, unsaid, wrongOn, type Guest, type Served, type Tab } from './orders';
import type { Mood } from './people';
import { asBefore, called, CHANGING, FACTS, factDrawing, factOf, homeSpelled, isChanged, isFact, personSent, they, type Fact, type Meeting } from './strangers';

/** Lines in a conversation here, more than in the others (the server's meeting.py has the same). */
export const MEETING_LINES = 80;

/** Who a line can be by. The waiter is heard and not drawn. The friend is only in the conversations from before 2 January 2027, when they walked in. */
export type Who = 'stranger' | 'friend' | 'waiter';
/** Something the stranger took the learner to have said of themselves: what it's about, and what it was, in English, by itself and as a sentence to the learner, with its drawing where there's one. */
interface Understood { about: string; what: string; said?: string; picture?: string; fixed?: true }
/** One of the five as the learner had it. */
export interface Recalled { fact: Fact; what: string; right: boolean }
/** What one of their lines did, as the server sends it (meeting.py), with what it did with the menu (orders.ts). */
export interface Met extends Served {
  who: Who;
  /** What it told the learner about the stranger. */
  told: Fact[];
  /** What the learner's line before it was understood as, about the learner. */
  heard: Understood[];
  /** What the learner's line before it remembered of someone they've met before, right when that's how it was then. Only for one of those. */
  recalled?: Recalled[];
  mood: Mood;
}

export interface Heard {
  about: string;
  what: string;
  /** The same as a sentence: "You have a dog." None from a server older than it (`heardSaid`, aboutYou.ts). */
  said?: string;
  picture?: string;
  /** What it was taken for before the learner put it right. */
  first?: string;
}
/** What the learner said from memory of someone they've met before. */
export interface Recall {
  right: boolean;
  /** What they said it was before they had it right, or were told. */
  first?: string;
}
/** How the evening stands. */
export interface Evening {
  /** What the learner has been told about the stranger, or has remembered. */
  known: ReadonlySet<Fact>;
  recalled: Partial<Record<Fact, Recall>>;
  heard: Heard[];
  /** What's been ordered, and what's on the table. */
  tab: Tab;
}

type Lines = Pick<Chat, 'lines'>;

/** How things stand before anything has been said. */
const atFirst = (m: Meeting): Evening => ({ known: new Set(), recalled: {}, heard: m.back?.heard ?? [], tab: newTab(m) });
/** How things stand after what's been said. */
export const eveningOf = (chat: Lines, m: Meeting): Evening => chat.lines.reduce<Evening>((was, l) => (l.speaker === 'them' && l.turn.met ? after(was, l.turn, l.turn.met, m) : was), atFirst(m));

/** Whether their name is in a line: one of its words, since in Thai and Japanese nothing stands between them. */
const saysName = (turn: Pick<SituationTurn, 'line' | 'words'>, name: string): boolean => turn.words.some((w) => w.text === name) || new RegExp(`(?<![\\p{L}\\p{M}])${name}(?![\\p{L}\\p{M}])`, 'u').test(turn.line);

/** What a line of the stranger's tells. A name said without the server marking it is a name told all the same: it's on the screen. */
const tells = (turn: Pick<SituationTurn, 'line' | 'words'>, met: Met, m: Meeting): Fact[] => [...met.told, ...(saysName(turn, m.spelled) ? ['name' as const] : [])];

function after(was: Evening, turn: Pick<SituationTurn, 'line' | 'words'>, met: Met, m: Meeting): Evening {
  const known = new Set(was.known), recalled = { ...was.recalled };
  let heard = was.heard;
  for (const { about, what, said, picture, fixed } of met.heard) {
    const before = heard.find((h) => h.about === about);
    const first = before && (before.first ?? (fixed && before.what !== what ? before.what : undefined));
    const now: Heard = { about, what, ...(said ? { said } : {}), ...(picture ? { picture } : {}), ...(first && first !== what ? { first } : {}) };
    // Something changed goes last, with what's new: that's the end the strip shows.
    heard = before && before.what === what ? heard.map((h) => (h === before ? now : h)) : [...heard.filter((h) => h !== before), now];
  }
  // From memory only before it's been told.
  for (const { fact, what, right } of met.recalled ?? []) {
    const before = recalled[fact];
    if (was.known.has(fact) || before?.right) continue;
    const first = before?.first ?? (right ? undefined : what);
    recalled[fact] = { right, ...(first ? { first } : {}) };
    // How it was isn't how it is, for what's different now: that's still to be found out.
    if (right && !isChanged(m, fact)) known.add(fact);
  }
  if (met.who === 'stranger') for (const fact of tells(turn, met, m)) known.add(fact);
  return { known, recalled, heard, tab: afterServed(was.tab, met, m, { told: was.known.has('hates') }) };
}

/** Who an answer being waited for can come from, as a name in a sentence. */
export const whoAnswers = (chat: Lines, m: Meeting): string => { const name = inSentence(strangerName(eveningOf(chat, m), m)), to = chat.lines[chat.lines.length - 1]; return to?.speaker === 'you' && to.about ? `${name} or the waiter` : name; };
/** What's in somebody's glass, and whose it is: "your", "Ploy's", or "her" while her name isn't known. */
export function inGlass(now: Evening, m: Meeting, guest: Guest): { food: FoodId; whose: string } {
  const { glasses } = now.tab;
  return {
    food: glasses[guest],
    whose: guest === 'learner' ? 'your' : now.known.has('name') ? `${m.name}'s` : they(m).their,
  };
}
/** Who said the line at `index`. */
export function whoSaid(chat: Lines, index: number): Who {
  const l = chat.lines[index];
  return (l?.speaker === 'them' && l.turn.met?.who) || 'stranger';
}

/** What the stranger is called before the learner has asked, over their lines. */
const NO_NAME = 'Stranger', FORGOT_NAME = "Someone you've met";
export const strangerName = (now: Evening, m: Meeting): string => (now.known.has('name') ? m.name : m.back ? FORGOT_NAME : NO_NAME);
/** A speaker's name where a sentence says it: the label for someone not yet named takes "The". */
export const inSentence = (name: string): string => (name === NO_NAME ? 'The stranger' : name);
/** What the one who takes the orders is called, over their lines. */
const WAITER = 'Waiter';
/** Under the picture once the waiter has just put down something that wasn't ordered, until they answer what's said next. */
export function slipNow(chat: Lines, m: Meeting): string | undefined {
  const i = chat.lines.map((l) => l.speaker).lastIndexOf('them');
  const dish = i < 0 ? undefined : wrongOn(eveningOf({ lines: chat.lines.slice(0, i + 1) }, m).tab);
  return dish && !wrongOn(eveningOf({ lines: chat.lines.slice(0, i) }, m).tab) ? slipNote(dish) : undefined;
}

/** Who a line of theirs is by, as the screen writes it: a name once it's known, on the lines from before too. */
export const nameAbove = (chat: Lines, index: number, m: Meeting): string => { const who = whoSaid(chat, index); return who === 'friend' ? FRIENDS[m.language].name : who === 'waiter' ? WAITER : strangerName(eveningOf(chat, m), m); };

// ==== as the picture shows it ====

/** What's in a bubble: the thing's drawing, or its words where there's none (`bubbleWords`), and whether it's different from last time. */
const filled = (m: Meeting, fact: BubbleId): Bubble => { const picture = factDrawing(m, fact); return { ...(picture ? { picture } : {}), ...(isChanged(m, fact) ? { isNew: true as const } : {}) }; };
/** What the learner knows of the five, in the order it's shown. */
export const knownFacts = (now: Evening): Fact[] => FACTS.filter((f) => now.known.has(f));
export const bubblesOf = (now: Evening, m: Meeting): Partial<Record<BubbleId, Bubble>> => Object.fromEntries(knownFacts(now).flatMap((f) => (f === 'name' ? [] : [[f, filled(m, f)]])));
/** The words in one: where they're from, as it's said there, with how the app writes it where that's different. The others are drawn. */
export function bubbleWords(m: Meeting, fact: BubbleId): { word: string; english?: string } | undefined {
  if (fact !== 'from') return undefined;
  const word = homeSpelled(m);
  return { word, ...(word === m.home ? {} : { english: m.home }) };
}
/**
 * The stranger's line that filled a bubble, or the plate, the newest where there are several, to read and hear again. None for one
 * that's still empty, or that the learner remembered by themselves.
 */
export function lineTelling(chat: Lines, m: Meeting, fact: Fact): SituationTurn | undefined {
  if (!eveningOf(chat, m).known.has(fact)) return undefined;
  const line = chat.lines.findLast((l) => l.speaker === 'them' && l.turn.met?.who === 'stranger' && tells(l.turn, l.turn.met, m).includes(fact));
  return line?.speaker === 'them' ? line.turn : undefined;
}

/** What the newest line changed, for what drops into place: facts, what was understood of the learner, and what was put on the table. */
export function freshIn(chat: Lines, m: Meeting): { facts: Fact[]; about: string[]; spots: Spot[] } {
  if (chat.lines[chat.lines.length - 1]?.speaker !== 'them') return { facts: [], about: [], spots: [] };
  const was = eveningOf({ lines: chat.lines.slice(0, -1) }, m), now = eveningOf(chat, m);
  return { facts: knownFacts(now).filter((f) => !was.known.has(f)), about: now.heard.filter((h) => was.heard.find((w) => w.about === h.about)?.what !== h.what).map((h) => h.about), spots: putDown(was.tab, now.tab) };
}

/** How they look: as their own line says, and listening while somebody else has just spoken. */
export function moodIn(chat: Lines): Mood {
  const i = chat.lines.map((l) => l.speaker).lastIndexOf('them'), last = chat.lines[i];
  return last?.speaker !== 'them' ? 'talking' : whoSaid(chat, i) === 'stranger' ? last.turn.met?.mood ?? 'talking' : 'listening';
}

/** What VoiceOver says of the picture: who is there, what's known of them and what's on the table. */
export function barSaid(now: Evening, m: Meeting): string {
  const known = knownFacts(now).filter((f) => f !== 'name').map((f) => `${LABELS[f]}: ${factOf(m, f)}${isChanged(m, f) ? ', new' : ''}`);
  return `${inSentence(strangerName(now, m))} at the bar. What you know: ${known.length ? `${known.join('. ')}.` : 'nothing yet.'}${now.tab.open ? ` ${tableSaid(now.tab)}` : ''}`.trim();
}

const lower = (s: string) => s[0]!.toLowerCase() + s.slice(1);
export const upper = (s: string) => s[0]!.toUpperCase() + s.slice(1);

/** What a bubble is for, while it's empty. */
export const LABELS: Record<Fact, string> = { name: 'Name', from: 'From', work: 'Work', loves: 'Loves', hates: "Can't stand" };
/** What's over the ways to ask for each, which a tap on an empty one opens. */
const ASK_TITLES: Record<Fact, string> = { name: 'Ask for their name', from: "Ask where they're from", work: 'Ask what they do', loves: 'Ask what they love', hates: "Ask what they can't stand" };
/** What each of them is, for someone they've met before, over how to say what they remember. */
export const whatIs = (fact: Fact, m: Meeting): string => { const { they: one, their } = they(m); return { name: `${their} name`, from: `where ${one}'s from`, work: `what ${one} does`, loves: `what ${one} loves`, hates: `what ${one} can't stand` }[fact]; };
export const trayTitle = (fact: Fact, m: Meeting): string => (m.back ? upper(whatIs(fact, m)) : ASK_TITLES[fact]);
/** What VoiceOver calls an empty one. */
export const waysLabel = (fact: Fact, m: Meeting): string => `Ways to ${m.back ? 'ask ' : ''}${lower(trayTitle(fact, m))}`;
/** What VoiceOver calls a full one, which opens the line that filled it. */
export const lineLabel = (fact: Fact, m: Meeting): string => `${upper(they(m).their)} line about ${whatIs(fact, m)}`;
// ==== what the server is sent ====

/** The most of these it's sent, the newest: as many as the feedback's facts about a picture (describing.py). */
const MOST_HEARD = 40;

/** What a turn is sent: who they are, and where things stand before the next line. */
export function meetingSent(chat: Lines, m: Meeting) {
  const now = eveningOf(chat, m);
  return {
    things: FACTS.length,
    meeting: {
      ...personSent(m, now.tab.glasses), known: knownFacts(now),
      heard: now.heard.slice(-MOST_HEARD).map(({ about, what }) => ({ about, what })),
      ...menuSent(now.tab, m), ...(m.back ? { back: backSent(now, m) } : {}),
    },
  };
}

/** How things were last time, for what's different now, and what the learner has remembered so far. */
function backSent(now: Evening, m: Meeting) {
  const then = asBefore(m);
  return { was: CHANGING.filter((f) => isChanged(m, f)).map((fact) => ({ fact, what: factOf(then, fact) })), remembered: FACTS.filter((f) => now.recalled[f]?.right) };
}

/** What the feedback is sent besides: what the stranger understood of the learner, and what the waiter never heard. */
export function meetingAnswer(chat: Lines, m: Meeting) {
  const now = eveningOf(chat, m);
  return {
    shows: now.heard.slice(-MOST_HEARD).map((h) => `${h.about}: ${h.first ? `${h.first}, until the learner put it right: ` : ''}${h.what}`),
    off: unsaid(now.tab),
  };
}

// ==== how it went ====

/** Something the stranger understood, for the strip, with the two words where one was taken for another. */
export interface MixUp {
  heard: Heard;
  /** The word they heard and the one that was meant, in the language, each with its English. */
  words: { word: string; english: string }[];
  said: string;
}
export interface Went {
  title: string;
  /** What was found out, or '' for nothing. */
  said: string;
  /** How to say it wasn't what they ordered, where they never did; '' where Claude gave none. */
  wrongDish: string;
  heard: Heard[];
  mixed: MixUp[];
}

/** What was found out of somebody new, and what wasn't is left out: there's no telling what didn't come up. */
function foundOut(now: Evening, m: Meeting): string {
  const { they: one } = they(m), found = (f: Fact): string => (f === 'name' || f === 'from' ? whatIs(f, m) : f === 'work' ? `that ${one}'s ${factOf(m, f)}` : f === 'loves' ? `that ${one} loves ${factOf(m, f)}` : `that ${one} can't stand ${factOf(m, f)}`);
  const facts = knownFacts(now);
  return facts.length ? `You found out ${listed(facts.map(found))}.` : '';
}

/** How it's going, while there's more to find out: how much of somebody new has been. Of somebody met before nothing is said, since what's left to remember would be given away. */
export function soFarAtBar(now: Evening, m: Meeting): { title: string; said: string } {
  const { length } = knownFacts(now), { them } = they(m);
  return m.back ? { title: '', said: '' } : { title: metTitle(now, m), said: length ? `You found out ${length} of ${FACTS.length} things about ${them}.` : `You haven't found out anything about ${them} yet.` };
}

const metTitle = (now: Evening, m: Meeting): string => (now.known.has('name') ? `You met ${m.name}` : 'You met someone new');

/** How it went: who was met and what was found out, and what they took the learner to have said. */
export function wentAtBar(chat: Lines, m: Meeting, feedback: Pick<SituationFeedback, 'said' | 'mixed'>): Went {
  const now = eveningOf(chat, m), { them } = they(m), one = upper(called(m, now.known).they);
  const shown = now.heard.slice(-MOST_HEARD);
  const mixed = (feedback.mixed ?? []).flatMap(({ number, heard, heard_english, meant, meant_english }): MixUp[] => {
    const at = shown[number - 1];
    if (!at) return [];
    return [{ heard: at, words: [{ word: meant, english: meant_english }, { word: heard, english: heard_english }], said: at.first ? `${one} heard “${heard_english}” first. You corrected ${them}.` : `${one} heard “${heard_english}”, not “${meant_english}”, and still thinks so.` }];
  });
  // Last, where a conversation from before 2 January 2027 has what the friend never heard first.
  return { title: metTitle(now, m), said: foundOut(now, m), wrongDish: (unsaid(now.tab).length && feedback.said?.at(-1)) || '', heard: now.heard, mixed };
}

// ==== reading one back ====

const MOODS: readonly Mood[] = ['listening', 'talking', 'laughing', 'surprised', 'sorry'];
const items = (v: unknown): Partial<Record<string, unknown>>[] => (Array.isArray(v) ? v : []).filter((x) => typeof x === 'object' && !!x);
const isText = (v: unknown): v is string => typeof v === 'string' && !!v;

const readSaid = (v: unknown): Recalled[] => items(v).flatMap(({ fact, what, right }) => (isFact(fact) && isText(what) ? [{ fact, what, right: right === true }] : []));

/** What a line did, leaving out what this app doesn't have (a newer server's). */
export function readMet(v: unknown): Met {
  const r = v as Partial<Record<keyof Met, unknown>> | null | undefined;
  return {
    who: r?.who === 'friend' || r?.who === 'waiter' ? r.who : 'stranger',
    told: (Array.isArray(r?.told) ? r.told : []).filter(isFact),
    heard: items(r?.heard).flatMap(({ about, what, said, picture, fixed }) => (isText(about) && isText(what) ? [{ about, what, ...(isText(said) ? { said } : {}), ...(isText(picture) ? { picture } : {}), ...(fixed === true ? { fixed } : {}) }] : [])),
    ...(Array.isArray(r?.recalled) ? { recalled: readSaid(r.recalled) } : {}),
    mood: MOODS.find((x) => x === r?.mood) ?? 'talking',
    ...readServed(v),
  };
}

