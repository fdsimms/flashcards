import { noteAddedAt } from './cram';
import { studyDayStart } from './day';
import type { FsrsProposal } from './fsrsFit';
import { SKILL_TAG, SKILLS_SUBDECK } from './skillTag';
import type { Note } from './types';

/**
 * "Needs a look": the things that arrived while the learner was away and want an answer. Three sources,
 * one row each (never a row per card): new FSRS weights the server's monthly check found, skill
 * cards the server's hourly job added (server/mcp/franki_mcp/skills.py), and the notes Claude has
 * written for the note queue (or couldn't). The queue's rows clear themselves as the notes are added or
 * removed, so nothing here is kept for them.
 *
 * The weights clear themselves, since an Apply or a Keep current weights takes the proposal out of the
 * collection (src/anki/fsrsAuto.ts). Skill cards have no such state in the collection, so what has been
 * looked at is this phone's own: a baseline taken the first time the inbox is read (so cards already
 * there don't all count as new) and, per language deck, when the learner last looked. Prepared episodes
 * and videos are the same, by text id, since one can finish after the learner last looked.
 */

export interface SeenSkills {
  /** When the inbox was first read on this phone, in milliseconds: cards added before it never count. */
  baseline: number;
  /** A language deck's name, to when its new skill cards were last looked at (milliseconds). */
  seen: Record<string, number>;
  /** The ids of the prepared episodes and videos already looked at, the latest `PREPARED_SEEN_KEPT`. */
  texts: number[];
}

/** How many looked-at text ids are kept: the server only lists two weeks of them. */
export const PREPARED_SEEN_KEPT = 200;

/** A text the server prepared by itself (`GET /api/auto-prepare/recent`), as the inbox needs it. */
export interface PreparedText { id: number; kind: 'episode' | 'video'; at: string }

export type InboxItem =
  | { kind: 'fsrs'; key: string; proposal: FsrsProposal }
  | { kind: 'skills'; key: string; deck: string; count: number; since: number }
  | { kind: 'prepared'; key: string; ids: number[]; episodes: number; videos: number }
  | { kind: 'notes'; key: string; count: number }
  | { kind: 'notes-failed'; key: string; count: number };

/** What the note queue holds, as `counts` in src/reader/noteQueue.ts says (a word the server will retry isn't failed). */
export interface QueuedCounts { ready: number; failed: number }

/** The saved copy, or a fresh one whose baseline is `now`. Anything that isn't a number is dropped. */
export function parseSeen(raw: unknown, now: number): SeenSkills {
  const o = raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : {};
  const seenRaw = o.seen !== null && typeof o.seen === 'object' && !Array.isArray(o.seen) ? o.seen as Record<string, unknown> : {};
  const seen: Record<string, number> = {};
  for (const [deck, at] of Object.entries(seenRaw)) if (typeof at === 'number' && Number.isFinite(at)) seen[deck] = at;
  const texts = Array.isArray(o.texts) ? o.texts.filter((id): id is number => typeof id === 'number' && Number.isFinite(id)) : [];
  return { baseline: typeof o.baseline === 'number' && Number.isFinite(o.baseline) ? o.baseline : now, seen, texts };
}

/** The language deck a skill card sits under (the deck above its `Skills` subdeck), or undefined for a note that isn't one. */
export function skillLanguageDeck(note: Pick<Note, 'deck' | 'tags'>): string | undefined {
  if (!note.tags.includes(SKILL_TAG)) return undefined;
  const parts = note.deck.split('::');
  const at = parts.lastIndexOf(SKILLS_SUBDECK);
  return at > 0 ? parts.slice(0, at).join('::') : undefined;
}

/** Skill cards added since the learner last looked, per language deck, the deck with the most first. `since` is the time they were counted from. */
export function newSkillCards(notes: Iterable<Note>, seen: SeenSkills): { deck: string; count: number; since: number }[] {
  const counts = new Map<string, number>();
  for (const n of notes) {
    const deck = skillLanguageDeck(n);
    if (deck === undefined) continue;
    if (noteAddedAt(n) > Math.max(seen.baseline, seen.seen[deck] ?? 0)) counts.set(deck, (counts.get(deck) ?? 0) + 1);
  }
  return [...counts]
    .map(([deck, count]) => ({ deck, count, since: Math.max(seen.baseline, seen.seen[deck] ?? 0) }))
    .sort((a, b) => b.count - a.count || a.deck.localeCompare(b.deck));
}

/** The prepared texts made after the baseline and not yet looked at. */
export function newPreparedTexts(prepared: readonly PreparedText[], seen: SeenSkills): PreparedText[] {
  const looked = new Set(seen.texts);
  return prepared.filter((t) => !looked.has(t.id) && new Date(t.at).getTime() > seen.baseline);
}

/** `seen` with these texts counted as looked at. */
export function markTextsSeen(seen: SeenSkills, ids: readonly number[]): SeenSkills {
  return { ...seen, texts: [...new Set([...seen.texts, ...ids])].slice(-PREPARED_SEEN_KEPT) };
}

/** What the row says: "3 new episodes", "2 new videos" or both. */
export function preparedLine(episodes: number, videos: number): string {
  const parts = [
    ...(episodes ? [`${episodes} new ${episodes === 1 ? 'episode' : 'episodes'}`] : []),
    ...(videos ? [`${videos} new ${videos === 1 ? 'video' : 'videos'}`] : []),
  ];
  return `${parts.join(' and ')} ready`;
}

/** Every row of the inbox: new weights first, then each deck's new skill cards, the prepared episodes and videos, then the note queue's finished and failed words. */
export function inboxItems(ready: readonly FsrsProposal[], notes: Iterable<Note>, seen: SeenSkills, prepared: readonly PreparedText[], queued: QueuedCounts): InboxItem[] {
  const fresh = newPreparedTexts(prepared, seen);
  return [
    ...ready.map((proposal): InboxItem => ({ kind: 'fsrs', key: `fsrs:${proposal.preset_id}`, proposal })),
    ...newSkillCards(notes, seen).map((s): InboxItem => ({ kind: 'skills', key: `skills:${s.deck}`, ...s })),
    ...(fresh.length ? [{ kind: 'prepared', key: 'texts:prepared', ids: fresh.map((t) => t.id), episodes: fresh.filter((t) => t.kind === 'episode').length, videos: fresh.filter((t) => t.kind === 'video').length } as const] : []),
    ...(queued.ready ? [{ kind: 'notes', key: 'notes:ready', count: queued.ready } as const] : []),
    ...(queued.failed ? [{ kind: 'notes-failed', key: 'notes:failed', count: queued.failed } as const] : []),
  ];
}

/** `seen` with a deck's new skill cards counted as looked at, as of `now`. */
export function markSkillsSeen(seen: SeenSkills, deck: string, now: number): SeenSkills {
  return { ...seen, seen: { ...seen.seen, [deck]: now } };
}

const DAY_MS = 86_400_000;

/**
 * The Browse search for the cards added since `since`: `added:N` counts whole study days, so it can
 * include some from the day before the learner last looked, never fewer.
 */
export function newSkillSearch(since: number, now: Date, dayStartsAtHour: number): string {
  const today = studyDayStart(now, dayStartsAtHour).getTime();
  const days = since >= today ? 1 : Math.ceil((today - since) / DAY_MS) + 1;
  return `tag:${SKILL_TAG} added:${days}`;
}
