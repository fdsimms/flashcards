import { isOmnilanguage, speechLangFor } from './cards';
import { deckLineage, inheritedSetting, isInDeck } from './deckTree';
import { parseTags } from './noteEditing';
import { isDrillNote, isSpellingNote } from './skillTag';
import type { Card, DeckSettings, Note } from './types';

/**
 * "Tagged cards first" (Franki's own, `DeckSettings.priority*`): new cards whose note carries a tag
 * (words from a tutor lesson, say) come before the deck's other new cards. It only reorders cards
 * the daily limits already let in, never adds any, and never touches reviews, so FSRS keeps its
 * schedule. It ends on its own for each card: once the card has been studied (it's no longer New),
 * or `days` after Franki first saw the tag on its note, and it can't take more than `percent` of the
 * new cards a day allows.
 */
export const DEFAULT_PRIORITY_DAYS = 14;
export const DEFAULT_PRIORITY_PERCENT = 50;
export const MAX_PRIORITY_DAYS = 365;

/**
 * The words a skill's drills need (src/tools/skillWords.ts) are tagged with this and come first without
 * any setting: a skill can't be answered on words never studied, so some of them are guaranteed a place
 * among the new cards. Their share is `SKILL_WORDS_PERCENT` of the day's new words (`newWordsPart`), and like any
 * boost it never adds cards beyond the daily limit. It is the most they get, too, while any other word waits
 * (`Boosts.skill.capped`): their subdeck sorts ahead of a language's tiers, so with no limit they filled the rest of the day.
 */
export const SKILL_WORDS_TAG = 'skill::words';
/**
 * The same share goes to the new words a waiting sentence frames or grammar card could use
 * (`slotWordsWanted`, src/tools/slotWords.ts): a card held for "5 more food words" gets its food words
 * started first, and stops pulling them once it has enough.
 */
export const SKILL_WORDS_PERCENT = 25;

const DAY_MS = 86400000;

export interface PrioritySettings {
  on: boolean;
  /** The tags, any one of which puts a note's new cards first. */
  tags: string[];
  days: number;
  percent: number;
  /** The deck whose own switch decides this (nearest on the way up), where first-seen dates are kept. */
  owner: string | undefined;
}

/** The setting for a deck: its own, else its nearest ancestor's, as the other deck settings are. */
export function prioritySettings(deck: string, all: Map<string, DeckSettings>): PrioritySettings {
  const owner = deckLineage(deck).reverse().find((d) => all.get(d)?.priorityFirst !== undefined);
  return {
    on: owner !== undefined && all.get(owner)!.priorityFirst === true,
    tags: parseTags(inheritedSetting(deck, all, 'priorityTag') ?? ''),
    days: inheritedSetting(deck, all, 'priorityDays') ?? DEFAULT_PRIORITY_DAYS,
    percent: inheritedSetting(deck, all, 'priorityPercent') ?? DEFAULT_PRIORITY_PERCENT,
    owner,
  };
}

/** Anki's tag match: case-insensitive, and `tag` also matches `tag::child`. */
export function noteHasTag(note: Note, tag: string): boolean {
  const t = tag.trim().toLowerCase();
  if (!t) return false;
  return note.tags.some((x) => { const l = x.toLowerCase(); return l === t || l.startsWith(`${t}::`); });
}

/** Whether the note carries any of the tags, each matched as `noteHasTag` does. */
export function noteHasAnyTag(note: Note, tags: string[]): boolean {
  return tags.some((t) => noteHasTag(note, t));
}

/** How many notes in `deck` (and its subdecks) the tags would put first, for the line under the field. */
export function priorityMatchCount(notes: Iterable<Note>, deck: string, tags: string[]): number {
  let n = 0;
  for (const note of notes) if (isInDeck(note.deck, deck) && noteHasAnyTag(note, tags)) n++;
  return n;
}

export interface TagSuggestion {
  tag: string;
  /** Notes carrying exactly this tag, in any deck. */
  count: number;
}

/** Every tag in the collection with the notes carrying it (each spelling counted as one), most used first. */
export function tagCounts(notes: Iterable<Note>): TagSuggestion[] {
  const counts = new Map<string, TagSuggestion>();
  for (const note of notes) {
    for (const tag of note.tags) {
      const hit = counts.get(tag.toLowerCase());
      if (hit) hit.count++; else counts.set(tag.toLowerCase(), { tag, count: 1 });
    }
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.tag.toLowerCase().localeCompare(b.tag.toLowerCase()));
}

/**
 * The tags from `tagCounts` that contain what was typed (anywhere, any case), in that order,
 * leaving out the ones already chosen. An empty query lists the most used.
 */
export function suggestTags(counts: TagSuggestion[], query: string, chosen: string[], limit: number): TagSuggestion[] {
  const q = query.trim().toLowerCase();
  const taken = new Set(chosen.map((t) => t.toLowerCase()));
  return counts.filter((t) => !taken.has(t.tag.toLowerCase()) && (!q || t.tag.toLowerCase().includes(q))).slice(0, limit);
}

/** A whole number from what was typed, within `min`..`max`, or what to fix. */
export function parsePriorityNumber(text: string, min: number, max: number): { value: number } | { error: string } {
  const t = text.trim();
  const n = Number(t);
  if (!/^\d+$/.test(t) || n < min || n > max) return { error: `Enter a whole number from ${min} to ${max}.` };
  return { value: n };
}

/**
 * How many of a study day's `total` new cards a group with a share of `percent` gets that day. A share that isn't a whole
 * number of cards comes out exact over the days (30% of 5 is 1 and 2 on alternate days) with nothing stored: `day`
 * (`studyDayNumber`) says where in the run a day falls. Rounded up each day, the shares of a deck taking 5 new cards a day
 * came to 2 drills, 2 number words and 1 other word. `phase`, in hundredths of a card, moves which days get the extra
 * one, so two groups' don't all fall on the same day.
 */
export function shareOfDay(percent: number, total: number, day: number, phase: number): number {
  if (!Number.isFinite(total)) return Number.POSITIVE_INFINITY;
  const upTo = (d: number) => Math.floor((d * percent * total + phase) / 100);
  return upTo(day + 1) - upTo(day);
}

/**
 * The part of a day's `total` new cards that start a new word, on average: what's left once the drill cards and the second
 * cards of words already started (`releasedReverseCards`) have had their shares, or as many as there are. A share of words is
 * its percent of this, as a percent of the day's cards: taken of each day's own count of words it went wrong at one new card a
 * day, where the days that have a word are always the same ones. A course's words (`course`) come ahead of second cards.
 */
export function newWordsPart(a: { total: number; drills: number; seconds: number; course: number }): number {
  if (!Number.isFinite(a.total) || a.total <= 0) return 1;
  const drills = Math.min((a.total * DRILLS_FIRST_PERCENT) / 100, a.drills);
  const seconds = Math.min((a.total * RELEASED_FIRST_PERCENT) / 100, a.seconds, Math.max(0, a.total - drills - a.course));
  return (a.total - drills - seconds) / a.total;
}

/** `shareOfDay`'s phase for each group, spread evenly. */
export const SHARE_PHASE = { drills: 0, tagged: 25, skill: 50, released: 75 } as const;

export interface Boost {
  /** Notes whose new cards come first. */
  noteIds: Set<string>;
  percent: number;
}

/**
 * The new cards that come first in a deck, in the order they're gathered (`treeQueue`). Each group keeps to its own
 * share: in one group they shared the largest, and a course's words, which may take the whole day, let the number and
 * date words take it instead, for weeks (seen in `npm run sim`).
 */
export interface Boosts {
  /** Tagged cards first's notes. */
  tagged?: Boost;
  /**
   * The words the skill drills are said with, and in a language with no course the ones a waiting grammar or sentence card
   * could use. The percent is of the day's new words. `capped` are the first kind: past their share they come after every other new word.
   */
  skill?: Boost & { capped: ReadonlySet<string> };
  /** The course's words, and the ones its language's waiting grammar and sentence cards could use: all the room the others leave, and at least one card of a day that has two or more. */
  course?: Set<string>;
}

/**
 * What comes first in each deck studied: its tagged notes still inside their window, the skills' words and its
 * course's. The deck list and the review screen both call this, so a deck never counts cards it opens without.
 * A tagged note Franki hasn't recorded yet (`planPriorityStamps` writes it) counts from now.
 * `slotWords` is `slotWordsWanted`'s answer and `courseWords` `courseWordsIn`'s (src/tools/courses.ts): both
 * required, so neither screen can leave one out. A note in two groups comes with the first of them that has room.
 */
export function boostFor(a: { notes: Iterable<Note>; settings: Map<string, DeckSettings>; now: Date; slotWords: ReadonlySet<string>; courseWords: ReadonlySet<string> }): (root: string) => Boosts | undefined {
  const notes = [...a.notes];
  const memo = new Map<string, Boosts | undefined>();
  return (root) => {
    if (memo.has(root)) return memo.get(root);
    const s = prioritySettings(root, a.settings);
    const result: Boosts = {};
    if (s.on && s.tags.length) {
      const noteIds = new Set<string>();
      for (const n of notes) {
        if (!isInDeck(n.deck, root) || !noteHasAnyTag(n, s.tags)) continue;
        const owner = prioritySettings(n.deck, a.settings).owner;
        const since = owner ? a.settings.get(owner)?.priorityStamps?.[n.id] : undefined;
        if (!since || a.now.getTime() - new Date(since).getTime() < s.days * DAY_MS) noteIds.add(n.id);
      }
      if (noteIds.size) result.tagged = { noteIds, percent: s.percent };
    }
    // A skill's words, and the words a waiting frame or grammar card needs, come first whatever the deck's own setting says.
    // While a language's course has words waiting, the ones its cards need come with those: in the skills' share they took
    // the number and date words' places, which the course's own words don't.
    const courseWords = notes.filter((n) => isInDeck(n.deck, root) && a.courseWords.has(n.id));
    const onCourse = new Set(courseWords.map((n) => speechLangFor(n)));
    const slotWords = notes.filter((n) => isInDeck(n.deck, root) && a.slotWords.has(n.id));
    const capped = new Set(notes.filter((n) => isInDeck(n.deck, root) && n.tags.includes(SKILL_WORDS_TAG)).map((n) => n.id));
    const noteIds = new Set([...capped, ...slotWords.filter((n) => !onCourse.has(speechLangFor(n))).map((n) => n.id)]);
    if (noteIds.size) result.skill = { noteIds, percent: SKILL_WORDS_PERCENT, capped };
    // A course's words come before every other new card but those and a waiting drill card (`newDrillCards`): the course
    // picks which come and the limits still decide how many.
    if (courseWords.length) result.course = new Set([...courseWords, ...slotWords.filter((n) => onCourse.has(speechLangFor(n)))].map((n) => n.id));
    const found = result.tagged || result.skill || result.course ? result : undefined;
    memo.set(root, found);
    return found;
  };
}

/**
 * The first-seen dates to save: a stamp for each tagged note that has none, and none for a note
 * that lost the tag (so tagging it again starts a new window). Only decks whose settings change
 * are returned.
 */
export function planPriorityStamps(notes: Iterable<Note>, settings: Map<string, DeckSettings>, now: Date): Map<string, DeckSettings> {
  const list = [...notes];
  const out = new Map<string, DeckSettings>();
  for (const [deck, own] of settings) {
    if (own.priorityFirst === undefined) continue;
    const s = prioritySettings(deck, settings);
    const next: Record<string, string> = {};
    if (s.on && s.tags.length) {
      for (const n of list) {
        if (!isInDeck(n.deck, deck) || prioritySettings(n.deck, settings).owner !== deck || !noteHasAnyTag(n, s.tags)) continue;
        next[n.id] = own.priorityStamps?.[n.id] ?? now.toISOString();
      }
    }
    const before = own.priorityStamps ?? {};
    const same = Object.keys(next).length === Object.keys(before).length && Object.entries(next).every(([k, v]) => before[k] === v);
    if (!same) out.set(deck, { ...own, priorityStamps: Object.keys(next).length ? next : undefined });
  }
  return out;
}

/**
 * The share of a day's new cards that released reverse and listening cards may take ahead of other
 * new cards (`releasedReverseCards`). A cap while anything else new is waiting: the ones past it come last (`treeQueue`),
 * so a backlog of started words can't use every slot and keep new words out for weeks.
 */
export const RELEASED_FIRST_PERCENT = 50;

/**
 * New reverse and listening cards of a word already started (its forward card studied and not suspended).
 * The queue gathers them ahead of other new cards (`TreeQueueInput.releasedFirst`), whatever the preset's
 * gather order or the tier or deck they sit in: a word met weeks ago should get its second card before
 * another new word does, and a small daily limit otherwise leaves it behind every earlier tier. A card
 * still held (`heldReverseCards`) is already out of the queue, so this needs no hold check. The ones first answered
 * today (`startedToday`) stay in it, since they have used some of the day's share.
 */
export function releasedReverseCards(cards: readonly Card[], notes: Iterable<Note>, startedToday: ReadonlySet<string>): Set<string> {
  const omni = new Set<string>();
  for (const n of notes) if (isOmnilanguage(n)) omni.add(n.id);
  const started = new Set<string>();
  for (const c of cards) if (c.kind === 'forward' && omni.has(c.noteId) && !c.suspended && !c.retired && c.sched.state !== 0) started.add(c.noteId);
  const out = new Set<string>();
  for (const c of cards) {
    if ((c.kind === 'reverse' || c.kind === 'audio') && (c.sched.state === 0 || startedToday.has(c.id)) && started.has(c.noteId)) out.add(c.id);
  }
  return out;
}

/**
 * The share of a day's new cards that released drill cards (a grammar point, a sentence frame, the time) take
 * ahead of every other new card (`newDrillCards`). A drill is released once the words it needs are known, a few at a
 * time, and is what puts those words to use. Behind the course's words, which may take the whole day, and the reverse
 * and listening cards after them, a released grammar card waited for months at ten new cards a day (seen in `npm run sim`).
 */
export const DRILLS_FIRST_PERCENT = 30;

/**
 * The new drill cards of any skill (`isDrillNote`), with the ones first answered today (`startedToday`), which have used
 * some of the day's share. One not released yet is suspended, so it's already out of the queue.
 */
export function newDrillCards(cards: readonly Card[], notes: Iterable<Note>, startedToday: ReadonlySet<string>): Set<string> {
  const drills = new Set<string>();
  for (const n of notes) if (isDrillNote(n)) drills.add(n.id);
  return new Set(cards.filter((c) => (c.sched.state === 0 || startedToday.has(c.id)) && drills.has(c.noteId)).map((c) => c.id));
}

/** The spelling cards never answered (`isSpellingNote`). */
export function newSpellingCards(cards: readonly Card[], notes: Iterable<Note>): Set<string> {
  const spelling = new Set<string>();
  for (const n of notes) if (isSpellingNote(n)) spelling.add(n.id);
  return new Set(cards.filter((c) => c.sched.state === 0 && spelling.has(c.noteId)).map((c) => c.id));
}
