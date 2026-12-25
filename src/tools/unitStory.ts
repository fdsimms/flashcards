// A course unit and the text written for it (docs/read-and-listen/architecture.md, "Stories", a course unit's episode):
// what the server is told of the unit under way, so the next episode of the language's pinned story uses its words, and
// what the unit's own page leads with: the episode to read, then the three sentences that finish its check
// (unitCheck.ts). In a language with no story the unit gets a text on its own scene instead. The audio lesson and the
// scene are optional practice: nothing waits for them. Pure, so it's tested; nothing here rates or schedules a card.
import type { CourseUnitOut, ShelfStory } from '../reader/api';
import { storyName } from '../reader/stories';
import { planUnit } from './courseCard';
import type { CourseProgress, UnitProgress } from './courses';
import { UNIT_READ_WORDS } from './plan';
import { checkOpen, checkRecord, PART_QUESTIONS, partPassed, readPassed, unitPassed, type UnitCheckRecord } from './unitCheck';

/** At most as many words as the server takes for a unit. */
export const UNIT_WORDS_MAX = 100;

/** A unit's words being studied, as a text written for it uses them. */
export const startedWords = (u: UnitProgress): string[] => u.words.filter((w) => w.started).map((w) => w.word).slice(0, UNIT_WORDS_MAX);

const enoughWords = (u: UnitProgress): boolean => startedWords(u).length >= UNIT_READ_WORDS;

/** The unit under way as the server keeps it, for the story's next episode. Null with none, or before enough of its words are being studied to write with. */
export function unitToSend(p: CourseProgress): CourseUnitOut | null {
  const u = planUnit(p);
  if (!u || !enoughWords(u)) return null;
  const { id, title, goal, scene } = u.unit;
  return { id, title, goal, scene, words: startedWords(u) };
}

/** The language's story as its shelf has it: null with none, undefined while it isn't known (no server, or it can't be reached). */
export type StoryNow = ShelfStory | null | undefined;

/** The id of the unit the story's waiting episode was written for, if it was for one. */
export const episodeUnit = (story: StoryNow): string | undefined => story?.next?.unit || undefined;

/** Whether the unit's own text is the thing to read: there's no story, enough of its words are being studied, and Listening and Reading haven't both passed. */
export const wantsUnitText = (u: UnitProgress, record: UnitCheckRecord | undefined, story: StoryNow): boolean => story === null && enoughWords(u) && !readPassed(record);

/** What a unit's page leads with, and the button's one thing to do. */
export interface UnitLead {
  /** The story, and the episode its cover stands for; undefined for a text on the unit's scene. */
  book?: { story: number; name: string; episode: number };
  /** Its Listening and Reading are passed, by a text read for it or by the check. */
  read: boolean;
  line?: string;
  button?: { label: string; opens: 'say' | 'story' | 'text' } | { label: string; opens: 'episode'; text: number };
}

/**
 * What unit `i`'s page leads with, or undefined with nothing to lead with (no server, or a unit neither under way nor
 * with an episode written for it), when it shows how far along the unit is instead.
 */
export function unitLead(p: CourseProgress, i: number, records: readonly UnitCheckRecord[], story: StoryNow): UnitLead | undefined {
  const u = p.units[i];
  const record = checkRecord(records, p.language, u.unit.id);
  const read = readPassed(record);
  const next = story?.next;
  const book = (episode: number) => (story ? { book: { story: story.id, name: storyName(story), episode } } : {});
  const forThis = episodeUnit(story) === u.unit.id;
  const episode = next && { label: `Read episode ${next.episode}`, opens: 'episode' as const, text: next.id };
  if (episode && forThis && !read) return { ...book(next.episode), read, line: "Written with this unit's words", button: episode };
  if (read && checkOpen(u, record) && !partPassed(record, 'say')) {
    return { ...(story?.read ? book(story.read) : {}), read, button: { label: `Say the last ${PART_QUESTIONS} sentences`, opens: 'say' } };
  }
  if (i !== p.current) return undefined;
  if (story) {
    // A server older than units says nothing about which one an episode is for, so nothing is promised of the next.
    if (episode) return { ...book(next.episode), read, ...(!read && next.unit !== undefined && enoughWords(u) ? { line: `Episode ${next.episode + 1} will be written with this unit's words` } : {}), button: episode };
    if (story.writing) return { ...book(story.read + 1), read, line: `Episode ${story.read + 1} is being written` };
    return { ...book(story.read + 1), read, ...(story.failed ? { line: `Couldn't write episode ${story.read + 1}` } : {}), button: { label: 'Open series', opens: 'story' } };
  }
  if (wantsUnitText(u, record, story)) return { read, line: "Written with this unit's words", button: { label: "Read this unit's text", opens: 'text' } };
  return undefined;
}

/** The text that covers a unit's Listening and Reading, as its check row names it (`checkLines`), or undefined when none is coming. */
export function coverOf(p: CourseProgress, i: number, records: readonly UnitCheckRecord[], story: StoryNow): string | undefined {
  const u = p.units[i];
  const record = checkRecord(records, p.language, u.unit.id);
  if (readPassed(record) || unitPassed(record)) return undefined;
  if (episodeUnit(story) === u.unit.id) return 'The episode';
  if (i !== p.current || !enoughWords(u)) return undefined;
  if (story) return !story.next ? 'The next episode' : story.next.unit === undefined ? undefined : `Episode ${story.next.episode + 1}`;
  return wantsUnitText(u, record, story) ? "This unit's text" : undefined;
}
