import { Paths } from 'expo-file-system';
import { readJsonSafely, writeJsonSafely } from '../media/safeJson';
import { talkStepId } from './courses';
import { drillSeenFor } from './drillSeenStorage';
import { nextTalk, parseTalkSets, TALK_CARDS, talkKey, type TalkQuestion, type TalkSets } from './unitTalk';

/**
 * What the Listening and Replying cards ask (unitTalk.ts), as the server wrote it, kept in the documents folder so the
 * cards come up with no connection: read once, then held here, and each card's set written straight back when it comes.
 */

const FILE = 'unit-talks.json';

let sets: TalkSets = {};
let loaded: Promise<void> | undefined;
const listeners = new Set<() => void>();
const tell = () => { for (const l of [...listeners]) l(); };

/** Reads the file, once. A set that came before it finishes stands over what it holds. */
export function loadUnitTalks(): Promise<void> {
  loaded ??= readJsonSafely(Paths.document, FILE).then(
    (raw) => { sets = { ...parseTalkSets(raw), ...sets }; tell(); },
    () => undefined,
  );
  return loaded;
}

/** What a card asks, by its step: undefined with none on this phone, or until the file has been read. */
export const talksOf = (stepId: string): readonly TalkQuestion[] | undefined => sets[stepId];

/** Another of the same card's questions than `q`, for when the card comes back the same day with `q`'s answer already read. None when it has no other. */
export function otherTalk(q: TalkQuestion): TalkQuestion | undefined {
  const stepId = talkStepId(q.kind, q.unit);
  const card = TALK_CARDS.find((t) => t.id === stepId);
  return card && nextTalk((talksOf(stepId) ?? []).filter((o) => talkKey(o) !== talkKey(q)), drillSeenFor(card.language, stepId));
}

export const hasTalks = (stepId: string): boolean => stepId in sets;

/** A card's set came from the server: it's used from now on, and saved. */
export function saveTalks(stepId: string, set: TalkQuestion[]): void {
  sets = { ...sets, [stepId]: set };
  tell();
  void loadUnitTalks().then(() => {
    try { writeJsonSafely(Paths.document, FILE, sets); } catch { /* Still held for this run, and asked for again after it. */ }
  });
}

/** Calls `listener` when a card's set comes, or the file has been read. Returns how to stop. */
export function onTalksChanged(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

// Read at launch, so the first card already has its questions.
void loadUnitTalks();
