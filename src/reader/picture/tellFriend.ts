// Calling the language's friend after an evening at the bar (docs/read-and-listen/architecture.md, Situations, "Meeting
// someone"), to tell them who was there: what How it went asks, and what an ordinary Just talk call is sent about last night.
// The friend hasn't heard any of it. They ask how it was, go on from what the learner says, and never ask about something the
// learner didn't find out. Pure, so it's tested; nothing here grades a card.
import { FRIENDS } from '../justTalk';
import type { Chat } from '../situations';
import { COUNTS } from './counted';
import { TUTOR, wordsWent, type Tutoring } from './lesson';
import { eveningOf, upper, whatIs, whoSaid, type Evening } from './meeting';
import { countOf, listed } from './foods';
import { goalsDone, type RolePlay } from './play';
import { wasSaid } from './remembered';
import { called, FACTS, factOf, isChanged, they, type Fact, type Meeting } from './strangers';

/** What a call is sent of the evening before it, in English: the server's `SituationLastNight`. */
export interface LastNight {
  /** They'd met before that night. */
  again: boolean;
  /** What the learner found out, a sentence each. */
  facts: string[];
  /** What they didn't: "what she does". */
  missing: string[];
  /** What's true of the friend too, of what the learner found out: "love dogs". */
  shared?: string;
  /** It was a lesson with their tutor (lesson.ts), and the facts are what it was about. */
  lesson?: boolean;
  /** The lesson was a role-play (play.ts), and they're what happened in it. */
  acted?: boolean;
}

/** One of the facts as a sentence, with how it was the last time where that's different. */
function factSaid(m: Meeting, fact: Fact): string {
  const { they: one, their } = they(m), what = factOf(m, fact), isNew = isChanged(m, fact), now = isNew ? ' now' : '';
  const said = { name: `${their} name is ${m.name}${m.spelled === m.name ? '' : ` (${m.spelled})`}.`, from: `${one}'s from ${what}.`, work: `${one}'s ${what}${now}.`, loves: `${one} loves ${what}${now}.`, hates: `${one} can't stand ${what}${now}.` }[fact];
  return `${upper(said)}${isNew ? ` ${wasSaid(m, fact)}` : ''}`;
}

/** The evening, for the friend to hear about. */
export function lastNight(chat: Pick<Chat, 'lines'>, m: Meeting): LastNight {
  const { known, tab } = eveningOf(chat, m);
  return {
    again: !!m.back,
    facts: [...FACTS.filter((f) => known.has(f)).map((f) => factSaid(m, f)), ...(tab.items.length ? [`They had ${listed(tab.items.map((i) => countOf(i.id, i.count)))}.`] : [])],
    missing: FACTS.filter((f) => !known.has(f)).map((f) => whatIs(f, m)),
    ...(known.has(m.shared) ? { shared: `${m.shared === 'loves' ? 'love' : "can't stand"} ${factOf(m, m.shared)}` } : {}),
  };
}

/** A lesson that has just been, for the friend to hear about: what it taught, and have them use it. */
export function lessonTold(chat: Pick<Chat, 'lines'>, t: Tutoring): LastNight {
  return {
    again: false,
    facts: [`Their tutor, ${TUTOR.name}, taught them the words that go after a number to count things.`, ...wordsWent(chat, t).map(({ word, how }) => `${word} counts ${COUNTS[word].on}.${how === 'help' ? ' They still needed help with it.' : ''}`)],
    missing: [],
    lesson: true,
  };
}

/** A role-play that has just been, for the friend to hear where they went and what came of it. */
export function playTold(chat: Pick<Chat, 'lines'>, p: RolePlay): LastNight {
  const done = goalsDone(chat, p), goals = (did: boolean) => p.goals.filter((_, i) => done.includes(i + 1) === did).join('; ');
  return {
    again: false,
    facts: [`The place was: ${p.title}. Their tutor, ${TUTOR.name}, played ${p.who.replace(/^The /, 'the ')}.`, ...(goals(true) ? [`They got this done: ${goals(true)}.`] : []), ...(goals(false) ? [`They didn't get this done: ${goals(false)}.`] : [])],
    missing: [],
    lesson: true,
    acted: true,
  };
}

/** What How it went says about telling the friend about a lesson, and the button for it. */
export function tellLesson(language: Chat['language'], what = 'what you learned'): { said: string; label: string } {
  const friend = FRIENDS[language];
  return { said: `Call ${friend.name} and tell ${they(friend).them} ${what}.`, label: `Tell ${friend.name} about it` };
}

/** The friend was there, which was how it went in the conversations from before 2 January 2027. */
const wasThere = (chat: Pick<Chat, 'lines'>): boolean => chat.lines.some((_, i) => whoSaid(chat, i) === 'friend');

/** What How it went says about telling the friend, and the button for it, or nothing where there's nobody to tell about. */
export function tellAsk(chat: Pick<Chat, 'lines'>, m: Meeting, now: Evening): { said: string; label: string } | undefined {
  if (!now.known.size || wasThere(chat)) return undefined;
  const friend = FRIENDS[m.language], { them } = they(m), tell = `tell ${they(friend).them} about your evening.`;
  return { said: m.back ? `Call ${friend.name} and ${tell}` : `${friend.name} hasn't met ${them}. Call and ${tell}`, label: `Tell ${friend.name} about ${called(m, now.known).them}` };
}

const texts = (v: unknown): string[] => (Array.isArray(v) ? v : []).filter((s): s is string => typeof s === 'string' && !!s);
/** One kept with its call (pastConversations.ts), or undefined when it isn't one. */
export function readLastNight(v: unknown): LastNight | undefined {
  const r = v as Partial<Record<keyof LastNight, unknown>> | null | undefined, facts = texts(r?.facts);
  return facts.length ? { again: r?.again === true, facts, missing: texts(r?.missing), ...(typeof r?.shared === 'string' && r.shared ? { shared: r.shared } : {}), ...(r?.lesson === true ? { lesson: true } : {}), ...(r?.acted === true ? { acted: true } : {}) } : undefined;
}
