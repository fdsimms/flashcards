import type { Card, Note } from '../core/types';
import { htmlToText } from '../core/html';
import { allReadings } from '../core/readings';
import { productionTags, subjectOfNote } from './production';
import type { Outcome } from './session';
import type { Assignment } from './subjects';

/**
 * The hand-off at Guru, from WaniKani's side: which items it stops asking, how a note the owner already
 * has for a WaniKani word is adopted rather than duplicated, and the WaniKani review an answer in Franki
 * sends. Pure, so it's tested (`tests/wanikani/handoff.test.ts`).
 *
 * A word is handed off once its note's front card has been studied in Franki at least once, not as soon
 * as the note exists: until then WaniKani keeps asking it, so a word is never left between the two (a
 * note approved but not yet reached, or an old reverse-only note whose front card is new). A radical is
 * handed off once it has passed Guru: it unlocks its kanji by then, and Franki has no card for it. Kanji
 * stay with WaniKani.
 */

/** The WaniKani subjects whose note's front card has been studied at least once. */
export function handedOffSubjects(notes: Iterable<Pick<Note, 'id' | 'tags'>>, cards: Iterable<Pick<Card, 'noteId' | 'kind' | 'sched'>>): Set<number> {
  const subjectOf = new Map<string, number>();
  for (const n of notes) {
    const id = subjectOfNote(n);
    if (id !== undefined) subjectOf.set(n.id, id);
  }
  const out = new Set<number>();
  for (const c of cards) {
    const id = subjectOf.get(c.noteId);
    if (id !== undefined && c.kind === 'forward' && c.sched.reps > 0) out.add(id);
  }
  return out;
}

/** Whether WaniKani's lesson or review for an assignment is left out of sessions and counts on this phone. */
export function isHandedOff(a: Pick<Assignment, 'subjectId' | 'subjectType' | 'passedAt'>, handedOff: ReadonlySet<number>): boolean {
  if (a.subjectType === 'radical') return !!a.passedAt;
  return handedOff.has(a.subjectId);
}

export function withoutHandedOff<T extends Pick<Assignment, 'subjectId' | 'subjectType' | 'passedAt'>>(assignments: T[], handedOff: ReadonlySet<number>): T[] {
  return assignments.filter((a) => !isHandedOff(a, handedOff));
}

/**
 * The WaniKani review an answer in Franki sends, so WaniKani's stages follow along (Master, Enlightened,
 * Burned) and its review count doesn't pile up: for a handed-off word's note (any of its cards), rated
 * Hard or better, while WaniKani has the word's review up and no answer for it is already waiting to be
 * sent. WaniKani refuses a review that isn't up, so nothing is sent then; the next answer on any of the
 * word's cards sends it once it is. Again sends nothing (the owner's choice, 1 December 2026): a miss
 * would drop the word toward Apprentice, which holds back lessons for a word Franki is handling.
 */
export function creditFor(
  note: Pick<Note, 'tags'>,
  rating: number,
  reviewsUp: readonly Pick<Assignment, 'id' | 'subjectId' | 'srsStage'>[],
  unsent: ReadonlySet<number>,
  at: Date,
): Outcome | undefined {
  if (rating < 2) return undefined;
  const subjectId = subjectOfNote(note);
  if (subjectId === undefined) return undefined;
  const review = reviewsUp.find((a) => a.subjectId === subjectId);
  if (!review || unsent.has(review.id)) return undefined;
  return { kind: 'review', assignmentId: review.id, subjectId, srsStage: review.srsStage, wrongMeaning: 0, wrongReading: 0, at: at.toISOString() };
}

/**
 * The subjects WaniKani still lists as due but Franki studies or skips: every handed-off word, and whatever
 * `leaveOut` drops from the reviews up or coming (radicals past Guru, skipped words). Sent to the server so
 * dundundun's WaniKani task counts the reviews the way Franki's row does.
 */
export function leftOutIds(
  handedOff: ReadonlySet<number>,
  reviews: readonly Pick<Assignment, 'subjectId'>[],
  kept: readonly Pick<Assignment, 'subjectId'>[],
): number[] {
  const keptIds = new Set(kept.map((a) => a.subjectId));
  const out = new Set(handedOff);
  for (const a of reviews) if (!keptIds.has(a.subjectId)) out.add(a.subjectId);
  return [...out].sort((a, b) => a - b);
}

const TTS_SOUND = /^franki-tts-/;
const SOUNDS = /\[sound:([^\]]+)\]/g;

/** The readings in a KanaReading, the first being the one the card is read as. */
function readingsOf(field: string | undefined): string[] {
  return allReadings(field);
}

/** What adopting a note changes, for the queue's row to say before the owner saves it. */
export interface Adoption {
  fields: Record<string, string>;
  tags: string[];
  /** The reading, the IPA, the recording: what's changed, in the order the row lists them. */
  changes: { reading?: string; ipa?: string; recording?: boolean };
}

/**
 * A note the owner already has for a WaniKani word (the same Entry, which the save would refuse as a
 * duplicate), brought into line with WaniKani rather than duplicated: tagged for WaniKani, so the word
 * is handed off once its front card is studied, and with WaniKani's reading, the IPA written from it,
 * and WaniKani's recording where its own disagrees or is missing. `given` is the queued word's fields
 * (WaniKani's, with the server's IPA). A reading WaniKani also accepts is left as it is; a recording
 * made by Franki's voices (`franki-tts-`) is replaced, one the owner added isn't. Nothing else changes.
 */
export function adoption(existing: Pick<Note, 'fields' | 'tags'>, given: Record<string, string>, subjectId: number): Adoption {
  const fields = { ...existing.fields };
  const changes: Adoption['changes'] = {};
  const theirs = readingsOf(given.KanaReading);
  const mine = readingsOf(existing.fields.KanaReading);
  if (theirs.length && 'KanaReading' in fields && (!mine.length || !theirs.includes(mine[0]))) {
    fields.KanaReading = given.KanaReading;
    changes.reading = theirs[0];
  }
  // The IPA says the reading the card is read as: rewritten when that is WaniKani's main one and it doesn't match.
  const readAs = readingsOf(fields.KanaReading)[0];
  if (given.Pronunciation && 'Pronunciation' in fields && readAs === theirs[0] && htmlToText(fields.Pronunciation ?? '').trim() !== given.Pronunciation) {
    fields.Pronunciation = given.Pronunciation;
    changes.ipa = given.Pronunciation;
  }
  const sounds = [...(existing.fields.Audio ?? '').matchAll(SOUNDS)].map((m) => m[1]);
  if (given.Audio && 'Audio' in fields && sounds.every((name) => TTS_SOUND.test(name))) {
    fields.Audio = given.Audio;
    changes.recording = true;
  }
  return { fields, tags: [...new Set([...existing.tags, ...productionTags(subjectId)])], changes };
}

/** The row's line for an adopted note: what saving it changes, in words. */
export function adoptionLine(entry: string, deck: string, changes: Adoption['changes']): string {
  const parts = [
    changes.reading ? `WaniKani's reading ${changes.reading}` : undefined,
    changes.ipa ? `IPA ${changes.ipa}` : undefined,
    changes.recording ? "WaniKani's recording" : undefined,
  ].filter((p): p is string => !!p);
  const what = parts.length === 0 ? ''
    : parts.length === 1 ? ` and gives it ${parts[0]}`
      : ` and gives it ${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
  return `You already have ${entry} in ${deck}. Saving links that note to WaniKani${what}, instead of adding a new one.`;
}
