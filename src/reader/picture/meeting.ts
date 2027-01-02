// Meeting someone at the bar (docs/read-and-listen/architecture.md, Situations, "Meeting someone"): the learner finds out
// five things about a stranger (strangers.ts), then introduces them to their friend from memory. What they've found out, what
// the stranger understood of them, when the friend walks in and what the friend has been told are worked out here from what
// each of the other two's lines did (`Met`), never by Claude. Someone they've met before (`Meeting.back`, regulars.ts) is
// talked with from memory: what they remember fills in, and the friend is only told what's different. Pure, so it's tested;
// nothing here grades a card.
import type { SituationFeedback, SituationTurn } from '../api';
import { FRIENDS } from '../justTalk';
import type { Chat } from '../situations';
import type { Bubble, BubbleId, Spot } from './bar';
import type { FoodId } from './foods';
import { afterServed, clearedFor, menuSent, newTab, owes, putDown, readServed, slipNote, tableSaid, totalOf, unsaid, withCaught, wrongOn, type Guest, type Served, type Tab } from './orders';
import type { Mood } from './people';
import { asBefore, CHANGING, FACTS, factDrawing, factOf, homeSpelled, isChanged, isFact, JOBS, LIKES, personSent, type Changing, type Fact, type Meeting } from './strangers';

/** Lines in a conversation here, more than in the others (the server's meeting.py has the same). */
export const MEETING_LINES = 80;
/** How many times the learner speaks before the friend walks in, whatever is still unknown. */
const SOON = 16;

/** Who a line can be by. The waiter is heard and not drawn. */
export type Who = 'stranger' | 'friend' | 'waiter';
/** Something the stranger took the learner to have said of themselves: what it's about, and what it was, in English, with its drawing where there's one. */
interface Understood { about: string; what: string; picture?: string; fixed?: true }
export interface Introduced { fact: Fact; what: string; right: boolean }
/** What one of their lines did, as the server sends it (meeting.py), with what it did with the menu (orders.ts). */
export interface Met extends Served {
  who: Who;
  /** What it told the learner about the stranger. */
  told: Fact[];
  /** What the learner's line before it was understood as, about the learner. */
  heard: Understood[];
  /** What the learner's line before it told the friend about the stranger. */
  introduced: Introduced[];
  /** What the learner's line before it remembered of someone they've met before, right when that's how it was then. Only for one of those. */
  recalled?: Introduced[];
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
  /** The friend is there. */
  here: boolean;
  /** What the friend has been told, or what the learner has tried to tell them. */
  told: Partial<Record<Fact, Told & { right: boolean; what: string }>>;
  /** What's been ordered, and what's on the table. */
  tab: Tab;
}

type Lines = Pick<Chat, 'lines'>;

/** How things stand before anything has been said. Of someone they've met before, the friend knows all that hasn't changed. */
const atFirst = (m: Meeting): Evening => ({
  known: new Set(), recalled: {}, heard: m.back?.heard ?? [], here: false, tab: newTab(m),
  told: m.back ? Object.fromEntries(FACTS.filter((f) => !isChanged(m, f)).map((f) => [f, { what: '', right: true }])) : {},
});
/** How things stand after what's been said. */
export const eveningOf = (chat: Lines, m: Meeting): Evening => chat.lines.reduce<Evening>((was, l, i) => (l.speaker === 'them' && l.turn.met ? after(was, l.turn, l.turn.met, i - 1, m) : was), atFirst(m));

/** Whether their name is in a line: one of its words, since in Thai and Japanese nothing stands between them. */
const saysName = (turn: Pick<SituationTurn, 'line' | 'words'>, name: string): boolean => turn.words.some((w) => w.text === name) || new RegExp(`(?<![\\p{L}\\p{M}])${name}(?![\\p{L}\\p{M}])`, 'u').test(turn.line);

/** What a line of the stranger's tells. A name said without the server marking it is a name told all the same: it's on the screen. */
const tells = (turn: Pick<SituationTurn, 'line' | 'words'>, met: Met, m: Meeting): Fact[] => [...met.told, ...(saysName(turn, m.spelled) ? ['name' as const] : [])];

function after(was: Evening, turn: Pick<SituationTurn, 'line' | 'words'>, met: Met, mine: number, m: Meeting): Evening {
  const known = new Set(was.known), told = { ...was.told }, recalled = { ...was.recalled };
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
  // From memory only before it's been told, and while the bubbles are what the learner knows.
  for (const { fact, what, right } of was.here ? [] : met.recalled ?? []) {
    const before = recalled[fact];
    if (was.known.has(fact) || before?.right) continue;
    const first = before?.first ?? (right ? undefined : what);
    recalled[fact] = { right, ...(first ? { first } : {}) };
    // How it was isn't how it is, for what's different now: that's still to be found out.
    if (right && !isChanged(m, fact)) known.add(fact);
  }
  if (met.who === 'stranger') {
    for (const fact of tells(turn, met, m)) {
      // Putting the learner right isn't being asked again, and neither is saying no to something ordered.
      if (was.here && was.known.has(fact) && !told[fact]?.right && !met.refused && !met.introduced.some((i) => i.fact === fact)) told[fact] = { what: '', right: false, ...told[fact], again: true };
      known.add(fact);
    }
  }
  const tab = afterServed(here && !was.here ? clearedFor(was.tab) : was.tab, met, m, { here, told: was.known.has('hates') });
  return { known, recalled, heard, here, told, tab };
}

/** What they've said to the stranger: what was said to the waiter takes nothing off the time there is to get to know someone. */
const mineIn = (chat: Lines): number => chat.lines.filter((l, i) => l.speaker === 'you' && whoSaid(chat, i + 1) !== 'waiter').length;
const longEnough = (chat: Lines): boolean => mineIn(chat) >= SOON;

/** Whether the friend has just walked in: everything there is to find out has been, or it's gone on long enough, and it's the learner's turn, with no waiter to answer. They come over once the learner says so (`conversationOf`). */
export function walkedIn(chat: Pick<Chat, 'lines' | 'done'>, m: Meeting): boolean {
  const last = chat.lines[chat.lines.length - 1], now = eveningOf(chat, m);
  return !chat.done && last?.speaker === 'them' && last.turn.met?.who !== 'waiter' && !now.here && (now.known.size === FACTS.length || longEnough(chat));
}

/** What the button that brings them over says. */
export const introduceLabel = (now: Evening, m: Meeting): string => (m.back ? `Tell ${friendOf(m)} what's new` : `Introduce ${now.known.has('name') ? m.name : they(m).them} to ${friendOf(m)}`);
/** Who an answer being waited for can come from, as a name in a sentence. */
export const whoAnswers = (chat: Lines, m: Meeting): string => { const now = eveningOf(chat, m), name = inSentence(strangerName(now, m)), to = chat.lines[chat.lines.length - 1]; return to?.speaker === 'you' && to.about ? `${name} or the waiter` : now.here ? `${name} or ${friendOf(m)}` : name; };
/** What's in somebody's glass, and whose it is: "your", "Ploy's", or "her" while her name isn't known. */
export function inGlass(now: Evening, m: Meeting, guest: Guest): { food: FoodId; whose: string } {
  const { glasses } = now.tab;
  return {
    food: glasses[guest] ?? glasses.learner,
    whose: guest === 'learner' ? 'your' : guest === 'friend' ? `${friendOf(m)}'s` : now.known.has('name') ? `${m.name}'s` : they(m).their,
  };
}
/** Over what the stranger has understood of the learner. */
export function heardTitle(now: Evening, m: Meeting): string {
  const name = now.known.has('name') ? m.name : undefined;
  return m.back ? `What ${name ?? they(m).they} remembers about you` : `What ${name ? `${name} knows` : 'they know'} about you`;
}
/** One of those, for a tap on its picture: "Pet: a horse". */
export const heardLabel = ({ about, what }: Heard): string => `${upper(about)}: ${what}`;

/** Who said the line at `index`. */
export function whoSaid(chat: Lines, index: number): Who {
  const l = chat.lines[index];
  return (l?.speaker === 'them' && l.turn.met?.who) || 'stranger';
}

export const friendOf = (m: Meeting): string => FRIENDS[m.language].name;
/** The friend's name as it's spelled in the language, for their plate. */
export const friendSpelled = (m: Meeting): string => FRIENDS[m.language].spelled ?? friendOf(m);
/** What the stranger is called before the learner has asked. */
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

/** The chat with an amount picked as what the waiter said (`checkWaiting`). Picking the right one once the friend has been told everything ends the evening, as nobody has more to say. */
export function pickedAmount<C extends Chat>(chat: C, m: Meeting, index: number, n: number): C {
  const next = withCaught(chat, index, n), now = eveningOf(next, m);
  return allTold(now) && n === totalOf(now.tab, m) ? { ...next, done: true } : next;
}

/** Who a line of theirs is by, as the screen writes it: a name once it's known, on the lines from before too. */
export const nameAbove = (chat: Lines, index: number, m: Meeting): string => { const who = whoSaid(chat, index); return who === 'friend' ? friendOf(m) : who === 'waiter' ? WAITER : strangerName(eveningOf(chat, m), m); };

// ==== as the picture shows it ====

/** What's in a bubble: the thing's drawing, or its words where there's none (`bubbleWords`), and whether it's different from last time. */
const filled = (m: Meeting, fact: BubbleId): Bubble => { const picture = factDrawing(m, fact); return { ...(picture ? { picture } : {}), ...(isChanged(m, fact) ? { isNew: true as const } : {}) }; };
/** The facts there to see: what the learner knows, or once the friend is there, what the friend does. */
export const shownFacts = (now: Evening): Fact[] => FACTS.filter((f) => (now.here ? now.told[f]?.right : now.known.has(f)));
export const bubblesOf = (now: Evening, m: Meeting): Partial<Record<BubbleId, Bubble>> => Object.fromEntries(shownFacts(now).flatMap((f) => (f === 'name' ? [] : [[f, filled(m, f)]])));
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
  if (!shownFacts(eveningOf(chat, m)).includes(fact)) return undefined;
  const line = chat.lines.findLast((l) => l.speaker === 'them' && l.turn.met?.who === 'stranger' && tells(l.turn, l.turn.met, m).includes(fact));
  return line?.speaker === 'them' ? line.turn : undefined;
}

/** What the newest line changed, for what drops into place: facts, what was understood of the learner, and what was put on the table. */
export function freshIn(chat: Lines, m: Meeting): { facts: Fact[]; about: string[]; spots: Spot[] } {
  if (chat.lines[chat.lines.length - 1]?.speaker !== 'them') return { facts: [], about: [], spots: [] };
  const was = eveningOf({ lines: chat.lines.slice(0, -1) }, m), now = eveningOf(chat, m);
  const had = was.here === now.here ? shownFacts(was) : shownFacts(now);
  return { facts: shownFacts(now).filter((f) => !had.includes(f)), about: now.heard.filter((h) => was.heard.find((w) => w.about === h.about)?.what !== h.what).map((h) => h.about), spots: putDown(was.tab, now.tab) };
}

/** How the two of them look: whoever spoke last as their line says, and the other one listening, as both do to the waiter. */
export function moodsIn(chat: Pick<Chat, 'lines' | 'done'>): Record<'stranger' | 'friend', Mood> {
  const last = chat.lines.map((l, i) => ({ l, who: whoSaid(chat, i) })).filter(({ l }) => l.speaker === 'them').at(-1);
  const mood = last?.l.speaker === 'them' ? last.l.turn.met?.mood ?? 'talking' : 'talking';
  // Everything told, they both laugh at what they have in common.
  const other: Mood = chat.done ? 'laughing' : 'listening';
  return last?.who === 'waiter' ? { stranger: other, friend: other } : last?.who === 'friend' ? { stranger: other, friend: mood } : { stranger: mood, friend: other };
}

export const they = (m: Pick<Meeting, 'gender'>) => (m.gender === 'female' ? { they: 'she', them: 'her', their: 'her' } : { they: 'he', them: 'him', their: 'his' });

/** The friend has been told everything there is to tell. */
export const allTold = (now: Evening): boolean => now.here && !untold(now).length;

/** What's different about someone they've met before: none for somebody new. */
export const newsOf = (m: Meeting): Changing[] => CHANGING.filter((f) => isChanged(m, f));

/** The line under the picture: what there is to do with the friend there, or that they've walked in. */
export function barNote(now: Evening, m: Meeting, done: boolean): string {
  const friend = friendOf(m), name = now.known.has('name') ? m.name : m.back ? they(m).them : 'them';
  const left = untold(now), toPay = owes(now.tab) && !done;
  if (!left.length) return toPay ? 'Ask for the check.' : m.back ? `${friend} knows what's new with ${m.name}.` : `${friend} knows all about ${m.name}.`;
  if (done) return m.back ? `You didn't tell ${friend} everything that's new.` : `You told ${friend} ${shownFacts(now).length} of ${FACTS.length} things.`;
  // A name has no bubble that's still empty to see. With only one thing that's new, it isn't what's left of anything.
  return left.length === 1 && newsOf(m).length !== 1 ? `One thing left: ${lower(trayTitle(left[0]!, now, m))}.` : `Tell ${friend} ${m.back ? "what's new with" : 'what you remember about'} ${name}.`;
}

/** What VoiceOver says of the picture: who is there, what's known of them and what's on the table. */
export function barSaid(now: Evening, m: Meeting): string {
  const friend = friendOf(m), known = shownFacts(now).filter((f) => f !== 'name').map((f) => `${LABELS[f]}: ${factOf(m, f)}${isChanged(m, f) ? ', new' : ''}`);
  const who = now.here ? `${inSentence(strangerName(now, m))} and ${friend} at the bar.` : `${inSentence(strangerName(now, m))} at the bar.`;
  const what = now.here ? `What ${friend} knows: ` : 'What you know: ';
  return `${who} ${what}${known.length ? `${known.join('. ')}.` : 'nothing yet.'}${now.tab.open ? ` ${tableSaid(now.tab)}` : ''}`.trim();
}

const lower = (s: string) => s[0]!.toLowerCase() + s.slice(1);
export const upper = (s: string) => s[0]!.toUpperCase() + s.slice(1);

/** What a bubble is for, while it's empty. */
export const LABELS: Record<Fact, string> = { name: 'Name', from: 'From', work: 'Work', loves: 'Loves', hates: "Can't stand" };
/** What's over the ways to ask for each, which a tap on an empty one opens. */
const ASK_TITLES: Record<Fact, string> = { name: 'Ask for their name', from: "Ask where they're from", work: 'Ask what they do', loves: 'Ask what they love', hates: "Ask what they can't stand" };
/** What each of them is, for someone they've met before, over how to say what they remember. */
export const whatIs = (fact: Fact, m: Meeting): string => { const { they: one, their } = they(m); return { name: `${their} name`, from: `where ${one}'s from`, work: `what ${one} does`, loves: `what ${one} loves`, hates: `what ${one} can't stand` }[fact]; };
export const trayTitle = (fact: Fact, now: Evening, m: Meeting): string => (now.here ? `Say ${whatIs(fact, m)}${m.back ? ' now' : ''}` : m.back ? upper(whatIs(fact, m)) : ASK_TITLES[fact]);
/** What VoiceOver calls an empty one. */
export const waysLabel = (fact: Fact, now: Evening, m: Meeting): string => `Ways to ${!now.here && m.back ? 'ask ' : ''}${lower(trayTitle(fact, now, m))}`;
/** What VoiceOver calls a full one, which opens the line that filled it. */
export const lineLabel = (fact: Fact, m: Meeting): string => `${upper(they(m).their)} line about ${whatIs(fact, m)}`;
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
      ...personSent(m, now.tab.glasses), here, soon: !now.here && longEnough(chat), known: FACTS.filter((f) => now.known.has(f)),
      heard: now.heard.slice(-MOST_HEARD).map(({ about, what }) => ({ about, what })),
      told: FACTS.flatMap((fact) => { const t = now.told[fact]; return t?.what ? [{ fact, what: t.what, right: t.right }] : []; }),
      ...menuSent(now.tab, m), ...(m.back ? { back: backSent(now, m) } : {}),
    },
  };
}

/** How things were last time, for what's different now, and what the learner has remembered so far. */
function backSent(now: Evening, m: Meeting) {
  const then = asBefore(m);
  return { was: newsOf(m).map((fact) => ({ fact, what: factOf(then, fact) })), remembered: FACTS.filter((f) => now.recalled[f]?.right) };
}

/** One of the facts as a sentence said to the friend, in English. What's new with someone they both know is said as that. */
export function factSaid(m: Meeting, fact: Fact): string {
  if (isChanged(m, fact)) {
    const then = factOf(asBefore(m), fact), now = factOf(m, fact);
    return fact === 'work' ? `${m.name} is ${now} now, and not ${then} anymore.` : fact === 'loves' ? `${m.name} loves ${now} now, and not ${then} anymore.` : `${m.name} can't stand ${now} now. ${upper(then)} ${LIKES[m.back!.was.hates!].many ? 'are' : 'is'} fine.`;
  }
  switch (fact) {
    case 'name': return `This is ${m.name}.`;
    case 'from': return `${m.name} is from ${m.home}.`;
    case 'work': return `${m.name} is ${JOBS[m.work].english}.`;
    case 'loves': return `${m.name} loves ${LIKES[m.loves].english}.`;
    case 'hates': return `${m.name} can't stand ${LIKES[m.hates].english}.`;
  }
}

/** What the friend hasn't heard, once they're there to. */
export const untold = (now: Evening): Fact[] => (now.here ? FACTS.filter((f) => !now.told[f]?.right) : []);

/** What the feedback is sent besides: what the stranger understood of the learner, and what the friend never heard, then what the waiter didn't. */
export function meetingAnswer(chat: Lines, m: Meeting) {
  const now = eveningOf(chat, m);
  return {
    shows: now.heard.slice(-MOST_HEARD).map((h) => `${h.about}: ${h.first ? `${h.first}, until the learner put it right: ` : ''}${h.what}`),
    off: [...untold(now).map((f) => factSaid(m, f)), ...unsaid(now.tab)],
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
  /** How to say it wasn't what they ordered, where they never did; '' where Claude gave none. */
  wrongDish: string;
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
  return { title, said, told, wrongDish: feedback.said?.[missing.length] ?? '', heard: now.heard, mixed };
}

// ==== reading one back ====

const MOODS: readonly Mood[] = ['listening', 'talking', 'laughing', 'surprised', 'sorry'];
const items = (v: unknown): Partial<Record<string, unknown>>[] => (Array.isArray(v) ? v : []).filter((x) => typeof x === 'object' && !!x);
const isText = (v: unknown): v is string => typeof v === 'string' && !!v;

const readSaid = (v: unknown): Introduced[] => items(v).flatMap(({ fact, what, right }) => (isFact(fact) && isText(what) ? [{ fact, what, right: right === true }] : []));

/** What a line did, leaving out what this app doesn't have (a newer server's). */
export function readMet(v: unknown): Met {
  const r = v as Partial<Record<keyof Met, unknown>> | null | undefined;
  return {
    who: r?.who === 'friend' || r?.who === 'waiter' ? r.who : 'stranger',
    told: (Array.isArray(r?.told) ? r.told : []).filter(isFact),
    heard: items(r?.heard).flatMap(({ about, what, picture, fixed }) => (isText(about) && isText(what) ? [{ about, what, ...(isText(picture) ? { picture } : {}), ...(fixed === true ? { fixed } : {}) }] : [])),
    introduced: readSaid(r?.introduced),
    ...(Array.isArray(r?.recalled) ? { recalled: readSaid(r.recalled) } : {}),
    mood: MOODS.find((x) => x === r?.mood) ?? 'talking',
    ...readServed(v),
  };
}

