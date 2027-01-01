// Someone met at the bar who comes back (docs/read-and-listen/architecture.md, Situations, "Meeting someone"): who is kept,
// when they're there again, and what has changed about them by then, settled before the first line. The more of them was
// remembered, the longer until the next time. That's theirs alone: no card's date moves. Kept on the phone
// (regularsStorage.ts), and pure, so it's tested.
import { studyDayNumber } from '../../core/day';
import type { Language } from '../api';
import { daysAgo } from '../grammar';
import { FRIENDS } from '../justTalk';
import type { PastConversation } from '../pastConversations';
import type { Chat } from '../situations';
import { eveningOf, friendOf, they, whatIs, type Evening, type Heard } from './meeting';
import { makeMenu, NO_WORDS, wrongDish, type DeckWords } from './menu';
import { newTab } from './orders';
import { rememberedOf } from './remembered';
import { asBefore, CHANGING, FACTS, facesIn, goTogether, isChanged, jobNames, jobsFor, LIKE_IDS, likeNames, LIKES, mostlyKnown, PEOPLE, readHeard, readStranger, type Changing, type JobId, type LikeId, type Meeting } from './strangers';
import { MONEY } from './stalls';

/** Somebody the learner knows, as they were the last time they talked. */
export interface Regular {
  who: Meeting;
  /** What they understood of the learner. */
  heard: Heard[];
  /** When they last talked. */
  at: number;
  /** Which of `WAITS` it is until they're there again. */
  wait: number;
  /** How many times they've talked. */
  times: number;
}

/** Days until they're there again, longer each time most was remembered. */
export const WAITS = [3, 7, 14, 21] as const;
const WAIT_SAID = ['about 3 days', 'about a week', 'about 2 weeks', 'about 3 weeks'] as const;
/** Of the five things: enough for a longer wait, and so few that it's a shorter one. */
const MOST = 4, FEW = 1;
/** How many are kept in each language, where there are faces enough for somebody new as well. */
const KEPT = 4;

/** Which wait comes next: the first for somebody new, then by how much was remembered. */
export function nextWait(now: Pick<Evening, 'recalled'>, m: Meeting): number {
  if (!m.back) return 0;
  const right = rememberedOf(now).length;
  return Math.max(0, Math.min(WAITS.length - 1, m.back.wait + (right >= MOST ? 1 : right <= FEW ? -1 : 0)));
}

/**
 * Who a finished conversation leaves the learner knowing, or undefined: somebody new once all there is to know was found out
 * and the friend met them. What they never found out had changed is kept as it was, since that's what there is to remember.
 */
export function knownAfter(chat: Pick<Chat, 'lines'>, m: Meeting, at: number): Regular | undefined {
  const now = eveningOf(chat, m);
  if (!m.back && !(now.here && now.known.size === FACTS.length)) return undefined;
  const { back: _, menu: _menu, wrong: _wrong, glasses: _glasses, ...who } = m, then = asBefore(m);
  const learned = Object.fromEntries(CHANGING.filter((f) => isChanged(m, f) && !now.known.has(f)).map((f) => [f, then[f]]));
  const { learner, stranger } = now.tab.glasses;
  return {
    who: { ...who, ...learned, snacks: [], ...(learner || stranger ? { glasses: { ...(learner ? { learner } : {}), ...(stranger ? { stranger } : {}) } } : {}) },
    heard: now.heard.map(({ about, what, picture }) => ({ about, what, ...(picture ? { picture } : {}) })),
    at, wait: nextWait(now, m), times: (m.back?.times ?? 0) + 1,
  };
}

/** The same, out of the last conversations, from before anybody came back: newest first, as they're kept. */
export const fromPast = (past: readonly Pick<PastConversation, 'chat' | 'at'>[]): Regular[] =>
  past.reduceRight<Regular[]>((all, { chat, at }) => { const one = chat.picture?.game === 'meet' && knownAfter(chat, chat.picture, at); return one ? withRegular(all, one) : all; }, []);

const sameLanguage = (a: Regular, b: Regular) => a.who.language === b.who.language;
/** The same person, whatever has changed about them. */
const isThem = (who: Meeting, m: Meeting): boolean => who.language === m.language && who.face === m.face && who.name === m.name && who.home === m.home;

/**
 * The ones known, with one just talked with. Somebody who looks like them or has their name goes, as do the best known when there
 * are too many. An old conversation finished again doesn't undo what has happened since.
 */
export function withRegular(all: readonly Regular[], one: Regular): Regular[] {
  if (all.some((r) => isThem(r.who, one.who) && r.times > one.times)) return [...all];
  const room = Math.min(KEPT, facesIn(one.who.language).length - 1) - 1;
  const kept = all.filter((r) => sameLanguage(r, one) && r.who.face !== one.who.face && r.who.name !== one.who.name).sort((a, b) => a.wait - b.wait || b.at - a.at).slice(0, room);
  return [one, ...all.filter((r) => !sameLanguage(r, one) || kept.includes(r))];
}

const dueDay = (r: Regular, dayStartsAtHour: number): number => studyDayNumber(new Date(r.at), dayStartsAtHour) + WAITS[r.wait]!;

/** Who is at the bar again today, if anyone: the one who has been there longest. */
export function thereAgain(all: readonly Regular[], language: Language, now: Date, dayStartsAtHour: number): Regular | undefined {
  const today = studyDayNumber(now, dayStartsAtHour);
  return all.filter((r) => r.who.language === language && dueDay(r, dayStartsAtHour) <= today).sort((a, b) => dueDay(a, dayStartsAtHour) - dueDay(b, dayStartsAtHour) || a.at - b.at)[0];
}

/** After a conversation with `m`: when they can be met again, or undefined for somebody who won't be there, or whom they've talked with since. */
export function nextTime(all: readonly Regular[], m: Meeting, now: Date, dayStartsAtHour: number): string | undefined {
  const r = all.find((x) => isThem(x.who, m) && x.times === (m.back?.times ?? 0) + 1);
  if (!r) return undefined;
  const days = dueDay(r, dayStartsAtHour) - studyDayNumber(now, dayStartsAtHour);
  return days <= 0 ? `You can see ${m.name} again today.` : `You can see ${m.name} again ${days === WAITS[r.wait] ? `in ${WAIT_SAID[r.wait]!}` : days === 1 ? 'tomorrow' : `in ${days} days`}.`;
}

/** The bar as it is when they're there again, before a word: nothing known, what they both had last time, and the menu. */
export const beforeHello = (r: Regular): Evening => ({ known: new Set(), recalled: {}, heard: r.heard, here: false, told: {}, tab: { ...newTab(r.who), open: true } });

/** What the start screen says under "You two have met". */
export function startSaid(r: Regular, now: Date, dayStartsAtHour: number): string[] {
  const all = FACTS.map((f) => whatIs(f, r.who)), friend = friendOf(r.who);
  return [
    `You talked ${daysAgo(new Date(r.at), now, dayStartsAtHour)}. See what you remember: ${all.slice(0, -1).join(', ')} and ${all.at(-1)!}.`,
    'One or two of those have changed since then. Find out which.',
    `Then ${friend} comes over, and you tell ${they(FRIENDS[r.who.language]).them} what's new.`,
  ];
}
/** What VoiceOver says of the picture there, which has to be enough to know them by. */
export const seenAgain = ({ who }: Regular): string => `Someone you've met, at the bar: ${PEOPLE[who.face].looks}.`;

// ==== coming back ====

/**
 * One other thing for `fact`, and not something they loved or couldn't stand before. It goes with the rest of them as it was as well
 * as is now, since what the learner never finds out stays as it was (`knownAfter`).
 */
function another(fact: Changing, now: Meeting, before: Meeting, words: DeckWords, random: () => number): JobId | LikeId | undefined {
  const one = <T>(of: readonly T[]): T | undefined => of[Math.floor(random() * of.length)];
  const goes = (id: JobId | LikeId) => [now, before].every((m) => { const { work, loves, hates } = { ...m, [fact]: id } as Meeting; return goTogether(work, loves, hates); });
  if (fact === 'work') return one(mostlyKnown(jobsFor(now.face, now.language).filter((id) => id !== before.work && goes(id)), jobNames, words, random));
  const fits = (id: LikeId) => id !== before.loves && id !== before.hates && LIKES[id].can.includes(fact) && goes(id);
  return one(mostlyKnown(LIKE_IDS.filter(fits), likeNames, words, random));
}

/** Somebody the learner knows, there again: one or two things about them are different, and there's a new menu. */
export function comeBack(r: Regular, words: DeckWords = NO_WORDS, random: () => number = Math.random): Meeting {
  const many = random() < 0.5 ? 1 : 2, order = CHANGING.map((f) => [random(), f] as const).sort(([a], [b]) => a - b).map(([, f]) => f);
  let now = r.who;
  const was: NonNullable<Meeting['back']>['was'] = {};
  for (const fact of order) {
    if (Object.keys(was).length === many) break;
    const next = another(fact, now, r.who, words, random);
    if (!next) continue;
    Object.assign(was, { [fact]: r.who[fact] });
    now = { ...now, [fact]: next };
  }
  const liked = (['loves', 'hates'] as const).filter((f) => was[f] !== undefined), { loves, hates } = now;
  const menu = makeMenu(words, { loves, hates }, MONEY[now.language], random), wrong = wrongDish(menu, hates, random);
  return {
    ...now, menu, ...(wrong ? { wrong } : {}), shared: liked[Math.floor(random() * liked.length)] ?? now.shared,
    back: { at: r.at, times: r.times, wait: r.wait, was, heard: r.heard },
  };
}

// ==== reading them back ====

/** The saved ones, leaving out any this app can't read. */
export function parseRegulars(v: unknown): Regular[] {
  return (Array.isArray(v) ? v : []).flatMap((x): Regular[] => {
    const r = x as Partial<Record<keyof Regular, unknown>> | null, who = readStranger(r?.who);
    if (!r || !who || typeof r.at !== 'number' || typeof r.wait !== 'number' || WAITS[r.wait] === undefined || typeof r.times !== 'number' || !(r.times >= 1)) return [];
    return [{ who, heard: readHeard(r.heard), at: r.at, wait: r.wait, times: r.times }];
  });
}
