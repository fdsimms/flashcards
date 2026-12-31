// What was missed in a picture described (reader/picture/picture.ts), so the next pictures have it again: the thing, where
// it was, what it was doing or its color, tallied like a tool's patterns (marks.ts). Pure, so it's tested; nothing here
// grades a card.
import { compare, drawingOf, makePicture, toSay, type Placed } from '../reader/picture/picture';
import { canBe, namesOf, RELATIONS, THING_IDS, THINGS, type ThingId } from '../reader/picture/things';
import { bracketed, type Chat } from '../reader/situations';
import type { Language } from '../reader/api';
import { markList, recordMark, weightOf, type Marks, type Tally } from './marks';

export const pictureList = (language: Language): string => markList('picture', language);

/** Pictures drawn to choose one from. Enough that something missed is in nearly every one while it's owed. */
const TRIES = 60;
/** The most kept for a language, the newest first, since every tool's are kept in one small value (storage.ts). */
export const MAX_KEPT = 16;

/** What's said to say a thing: its name, where it is and on or in what, and how it looks. */
const patternsOf = (p: Placed): string[] => [`thing:${p.thing}`, ...(p.place && p.of ? [`place:${p.place}`, `thing:${p.of}`] : []), ...(p.state ? [`state:${p.state}`] : []), ...(p.color ? [`color:${p.color}`] : [])];

/**
 * What a finished conversation missed and got right. An English word in [brackets] is one the learner didn't know, and so is
 * a thing they asked the name of, so it's missed even though the friend drew it. A thing never drawn says nothing about where it was or how it looked.
 */
export function pictureResults(chat: Pick<Chat, 'lines' | 'picture'>): { missed: string[]; right: string[] } {
  const missed = new Set<string>(), right = new Set<string>();
  if (!chat.picture) return { missed: [], right: [] };
  const drawing = drawingOf(chat);
  const asked = new Set(chat.lines.flatMap((l) => (l.speaker === 'you' ? bracketed(l.text) : [])).flatMap((a) => { const t = a.toLowerCase().trim(); return [t, ...t.split(/\s+/)]; }));
  const shown = new Set(chat.lines.flatMap((l) => (l.speaker === 'you' && l.about ? [l.about] : [])));
  const wasAsked = (pattern: string) => {
    const [kind, name] = pattern.split(':') as [string, string];
    return kind === 'thing' ? shown.has(name as ThingId) || namesOf(name as ThingId).some((n) => asked.has(n)) : asked.has(name);
  };
  const off = compare(chat.picture.things, drawing).off;
  for (const p of toSay(chat.picture.things)) {
    const what = off.find((o) => o.thing === p.thing)?.what;
    if (what === 'missing') { missed.add(`thing:${p.thing}`); continue; }
    const drawn = drawing.find((d) => d.thing === p.thing)!;
    const same = new Set(patternsOf(drawn));
    for (const pattern of patternsOf(p)) {
      // With nothing said of where it is, what it's on was never tried.
      if (pattern === `thing:${p.of}` && !drawn.place && !wasAsked(pattern)) continue;
      // A look drawn the way the picture has it is right even when it was never said (`compare`).
      const isRight = same.has(pattern) || (what !== 'looks' && /^(?:state|color):/.test(pattern));
      (isRight && !wasAsked(pattern) ? right : missed).add(pattern);
    }
    // Said to be on something when it's just in the room.
    if (what === 'where' && !p.place && drawn.place) missed.add(`place:${drawn.place}`);
  }
  return { missed: [...missed], right: [...right].filter((r) => !missed.has(r)) };
}

/**
 * The tallies with a finished conversation in them. In a second try only what's missed counts: saying it right a minute after
 * being told how says little, so it's still owed a later picture. A conversation picked up from one line again isn't a new one.
 */
export function recordPicture(marks: Marks, chat: Pick<Chat, 'language' | 'lines' | 'picture' | 'checkFrom'>, now: number): Marks {
  if (!chat.picture || chat.checkFrom !== undefined) return marks;
  const list = pictureList(chat.language);
  const { missed, right } = pictureResults(chat);
  const after = recordMark(chat.picture.last ? marks : recordMark(marks, list, right, true, now), list, missed, false, now);
  const kept = Object.entries(after[list] ?? {});
  if (kept.length <= MAX_KEPT) return after;
  // The newest, and of those marked together the most missed.
  return { ...after, [list]: Object.fromEntries(kept.sort(([, a], [, b]) => b.at - a.at || b.misses - a.misses).slice(0, MAX_KEPT)) };
}

/**
 * What a picture has to be able to have for something missed to be in it: the thing itself and what can hold it, or, for a
 * place, a look or a color, anything it can be said of, when nothing the learner knows can show it.
 */
function neededFor(pattern: string, known: ReadonlySet<ThingId>): ThingId[] {
  const [kind, name] = pattern.split(':') as [string, string];
  const holding = (place: string, id?: ThingId) => THING_IDS.filter((of) => THING_IDS.some((x) => (id === undefined || x === id) && RELATIONS.some((r) => r === place && canBe(x, r, of))));
  if (kind === 'thing') return [name as ThingId, ...RELATIONS.flatMap((r) => holding(r, name as ThingId))];
  const all = kind === 'place' ? holding(name) : THING_IDS.filter((id) => (kind === 'color' ? THINGS[id].colored : THINGS[id].states?.some((s) => s === name)));
  return all.some((id) => known.has(id)) ? [] : all;
}

/** A picture with as much in it as fits of what was missed lately; any picture at all when nothing was. */
export function pictureWithMissed(known: ReadonlySet<ThingId>, tallies: Record<string, Tally> | undefined, now: number, random: () => number = Math.random): Placed[] {
  const owed = Object.keys(tallies ?? {}).filter((p) => weightOf(tallies, [p], now) > 1);
  if (!owed.length) return makePicture(known, random);
  // A missed word may be one the deck doesn't have, asked for in brackets, and a picture has few of those.
  const can = new Set([...known, ...owed.flatMap((p) => neededFor(p, known))]);
  let best = makePicture(can, random);
  const worth = (things: readonly Placed[]) => {
    const has = new Set(toSay(things).flatMap(patternsOf));
    return owed.reduce((n, p) => n + (has.has(p) ? weightOf(tallies, [p], now) - 1 : 0), 0);
  };
  let most = worth(best);
  for (let i = 1; i < TRIES; i++) {
    const next = makePicture(can, random), n = worth(next);
    if (n > most) { best = next; most = n; }
  }
  return best;
}
