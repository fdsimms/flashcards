// What was missed in a game with a picture (reader/picture/games.ts), so the next ones have it again: the thing, where
// it was, what it was doing or its color, tallied like a tool's patterns (marks.ts). Pure, so it's tested; nothing here
// grades a card.
import { differencesIn, foundBy, makeDifferences } from '../reader/picture/differing';
import type { ChatPicture, FriendGame } from '../reader/picture/games';
import { arranged } from '../reader/picture/layout';
import { makeRoom, PLACE_WORDS, wordsUsed } from '../reader/picture/moving';
import { byItself, compare, drawingOf, makePicture, sameness, scenesOf, toSay, whoWears, type Placed, type ToldPicture } from '../reader/picture/picture';
import { isWare, WARES } from '../reader/picture/stalls';
import { asWorn, canBe, GARMENTS, namesOf, RELATIONS, THING_IDS, THINGS, unusual, WORD_IDS, wornIn, type Garment, type KnownWord, type ThingId, type WordId } from '../reader/picture/things';
import { bracketed, type Chat } from '../reader/situations';
import type { Language } from '../reader/api';
import { markList, recordMark, weightOf, type Marks, type Tally } from './marks';

export const pictureList = (language: Language): string => markList('picture', language);

/** Pictures drawn to choose one from. Enough that something missed is in nearly every one while it's owed. */
const TRIES = 40;
/** And rooms to move into, which only what was in the last pictures chooses between. */
const ROOMS = 12;
/** The most kept for a language, the newest first, since every tool's are kept in one small value (storage.ts). */
export const MAX_KEPT = 16;

/** What's said to say one thing somebody has on. */
const wornPattern = (p: Placed, g: Garment): string[] => [`thing:${g}`, ...(p.wear?.[g] ? [`color:${p.wear[g]}`] : [])];
/** What's said to say a thing: its name, where it is and on or in what, and how it looks. What somebody has on is apart (`wornPattern`). */
const patternsOf = (p: Placed): string[] => [`thing:${p.thing}`, ...(p.place && p.of ? [`place:${p.place}`, `thing:${p.of}`] : []), ...(p.state ? [`state:${p.state}`] : []), ...(p.color ? [`color:${p.color}`] : [])];

type Results = { missed: string[]; right: string[] };

/** The English words in [brackets] in the learner's lines, each whole and in its parts: words they didn't know. */
const inBrackets = (chat: Pick<Chat, 'lines'>) => new Set(chat.lines.flatMap((l) => (l.speaker === 'you' ? bracketed(l.text) : [])).flatMap((a) => { const t = a.toLowerCase().trim(); return [t, ...t.split(/\s+/)]; }));

/**
 * What a finished conversation missed and got right. An English word in [brackets] is one the learner didn't know, and so is
 * a thing they asked the name of (`called`, which the feedback has), so either is missed however the rest went.
 */
export function pictureResults(chat: Pick<Chat, 'lines' | 'picture'>, called: readonly string[] = []): Results {
  const { picture } = chat;
  // At the bar there's nothing in the picture to say: what's talked about is up to the two of them.
  if (!picture || picture.game === 'meet') return { missed: [], right: [] };
  if (!picture.game) return toldResults(chat, picture);
  const brackets = inBrackets(chat);
  // What a stall sells is in the other pictures too, by another name. Buying by pointing says nothing of the word, so nothing's right.
  const names = picture.game === 'shop' ? called.flatMap((id) => (isWare(id) ? [WARES[id].thing] : [])) : called;
  const asked = WORD_IDS.filter((id) => names.some((n) => (asWorn(n)?.garment ?? n) === id) || namesOf(id).some((n) => brackets.has(n))).map((id) => `thing:${id}`);
  const words = PLACE_WORDS.filter((w) => brackets.has(w)).map((w) => `place:${w}`);
  // Moving day is for the place words, and Spot the difference for asking about each thing.
  const used = picture.game === 'move' ? wordsUsed(chat) : null, found = picture.game === 'differ' ? foundBy(chat, picture) : [];
  const right = [...(used ?? [])].map((w) => `place:${w}`).concat(found.map((id) => `thing:${id}`));
  const not = used ? PLACE_WORDS.filter((w) => !used.has(w)).map((w) => `place:${w}`) : picture.game === 'differ' ? differencesIn(picture).filter((d) => !found.includes(d.thing)).map((d) => `thing:${d.garment ?? d.thing}`) : [];
  const missed = new Set([...asked, ...words, ...not]);
  return { missed: [...missed], right: right.filter((r) => !missed.has(r)) };
}

/** A picture described: a thing the friend drew is missed all the same if its name was asked. A thing never drawn says nothing about where it was or how it looked. */
function toldResults(chat: Pick<Chat, 'lines'>, picture: ToldPicture): Results {
  const missed = new Set<string>(), right = new Set<string>();
  const drawing = drawingOf(chat, picture);
  const asked = inBrackets(chat);
  const shown = new Set(chat.lines.flatMap((l) => (l.speaker === 'you' && l.about ? [asWorn(l.about)?.garment ?? l.about] : [])));
  const wasAsked = (pattern: string) => {
    const [kind, name] = pattern.split(':') as [string, string];
    return kind === 'thing' ? shown.has(name as ThingId) || namesOf(name as WordId).some((n) => asked.has(n)) : asked.has(name);
  };
  const off = compare(picture.things, drawing).off;
  for (const p of toSay(picture.things)) {
    const what = off.find((o) => o.thing === p.thing && o.what !== 'wears')?.what;
    if (what === 'missing') { missed.add(`thing:${p.thing}`); continue; }
    const drawn = drawing.find((d) => d.thing === p.thing)!;
    const same = new Set(patternsOf(drawn));
    for (const g of wornIn(p.wear)) {
      const on = drawn.wear?.[g];
      const [name, color] = wornPattern(p, g) as [string, string | undefined];
      (on !== undefined && !wasAsked(name) ? right : missed).add(name);
      if (color && on !== undefined) (on === p.wear![g] && !wasAsked(color) ? right : missed).add(color);
    }
    for (const pattern of patternsOf(p)) {
      // With nothing said of where it is, what it's on was never tried.
      if (pattern === `thing:${p.of}` && !drawn.place && !wasAsked(pattern)) continue;
      // What a thing is doing, drawn the way the picture has it, is right even when it was never said (`compare`).
      const isRight = same.has(pattern) || (what !== 'looks' && pattern.startsWith('state:'));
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
export function recordPicture(marks: Marks, chat: Pick<Chat, 'language' | 'lines' | 'picture' | 'checkFrom'>, now: number, called: readonly string[] = []): Marks {
  if (!chat.picture || chat.checkFrom !== undefined) return marks;
  const list = pictureList(chat.language);
  const { missed, right } = pictureResults(chat, called);
  const after = recordMark(!chat.picture.game && chat.picture.last ? marks : recordMark(marks, list, right, true, now), list, missed, false, now);
  const kept = Object.entries(after[list] ?? {});
  if (kept.length <= MAX_KEPT) return after;
  // The newest, and of those marked together the most missed.
  return { ...after, [list]: Object.fromEntries(kept.sort(([, a], [, b]) => b.at - a.at || b.misses - a.misses).slice(0, MAX_KEPT)) };
}

/**
 * What a picture has to be able to have for something missed to be in it: the thing itself and what can hold it, or, for a
 * place, a look or a color, anything it can be said of, when nothing the learner knows can show it.
 */
function neededFor(pattern: string, known: ReadonlySet<KnownWord>): KnownWord[] {
  const [kind, name] = pattern.split(':') as [string, string];
  const holding = (place: string, id?: ThingId) => THING_IDS.filter((of) => THING_IDS.some((x) => (id === undefined || x === id) && RELATIONS.some((r) => r === place && canBe(x, r, of))));
  if (kind === 'thing') {
    const garment = GARMENTS.find((g) => g === name), worn = garment ? whoWears(garment) : [];
    const on = name in THINGS && !byItself(name as ThingId) ? RELATIONS.flatMap((r) => holding(r, name as ThingId)) : [];
    const where = name in THINGS ? scenesOf(name as ThingId) : [];
    return [name as WordId, ...[worn, on, where].flatMap((ids) => (ids.some((id) => known.has(id)) ? [] : ids))];
  }
  const all = kind === 'place' ? holding(name) : THING_IDS.filter((id) => (kind === 'color' ? unusual(id).some((c) => c === name) : THINGS[id].states?.some((s) => s === name)));
  return [...(kind === 'color' ? [name as KnownWord] : []), ...(all.some((id) => known.has(id)) ? [] : all)];
}

/** What was missed lately and not said right enough since. */
const owedIn = (tallies: Record<string, Tally> | undefined, now: number) => Object.keys(tallies ?? {}).filter((p) => weightOf(tallies, [p], now) > 1);

/** A new picture for a game: what was missed lately is in it where it fits, and as little as can be of what was in the learner's last ones (`recent`, the newest first). */
export function pictureFor(game: FriendGame, known: ReadonlySet<KnownWord>, tallies: Record<string, Tally> | undefined, now: number, recent: readonly (readonly Placed[])[], random: () => number = Math.random): ChatPicture {
  if (game === 'move') {
    const owed = new Set(owedIn(tallies, now).flatMap((p) => (p.startsWith('thing:') ? [p.slice('thing:'.length) as ThingId] : [])));
    const rooms = Array.from({ length: ROOMS }, () => makeRoom(known, owed, random));
    return leastLike(rooms, ({ things, carried }) => [...things, ...carried], recent);
  }
  const make = () => pictureWithMissed(known, tallies, now, recent, random);
  return game === 'differ' ? makeDifferences(make, random) : { things: make(), waits: true };
}

const leastLike = <T>(from: readonly T[], thingsOf: (x: T) => readonly Placed[], recent: readonly (readonly Placed[])[]): T =>
  from.map((x) => ({ x, same: sameness(thingsOf(x), recent) })).reduce((a, b) => (b.same < a.same ? b : a)).x;

/**
 * A picture with as much in it as fits of what was missed lately, and of the ones with as much, the one least like the last
 * ones: a word to practice again comes back in another scene. Set out so everything in it can be seen.
 */
export function pictureWithMissed(known: ReadonlySet<KnownWord>, tallies: Record<string, Tally> | undefined, now: number, recent: readonly (readonly Placed[])[] = [], random: () => number = Math.random): Placed[] {
  const owed = owedIn(tallies, now);
  // A missed word may be one the deck doesn't have, asked for in brackets: then it's one of the picture's new ones.
  const wanted = new Set(owed.flatMap((p) => neededFor(p, known)));
  for (;;) {
    const some = Array.from({ length: TRIES }, () => makePicture(known, random, wanted)).map((things) => {
      const has = new Set(toSay(things).flatMap((p) => [...patternsOf(p), ...wornIn(p.wear).flatMap((g) => wornPattern(p, g))]));
      return { things, worth: owed.reduce((n, p) => n + (has.has(p) ? weightOf(tallies, [p], now) - 1 : 0), 0), same: sameness(things, recent) };
    });
    for (const { things } of some.sort((a, b) => b.worth - a.worth || a.same - b.same)) {
      const set = arranged(things, random);
      if (set) return set;
    }
  }
}
