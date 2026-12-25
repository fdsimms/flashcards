import { sha1Hex } from '../anki/sha1';
import type { QueueEntry } from '../reader/api';
import type { WaniKaniApi } from './api';
import { audioFileName, audioFor, givenFields, productionNeeded, queuedMeaning, sensesAsked, type Senses } from './production';
import { TURN_ON_SERVER } from '../core/serverCopy';

/**
 * The hand-off at Guru (production.ts): each word that reached Guru read from WaniKani, its recording
 * kept in the media folder and put on the list the next sync sends, and the word sent to the note queue
 * with WaniKani's fields, where Claude fills in the rest and says whether it's worth a card. Nothing is
 * saved here: the owner saves it from the queue, which is the approval (CLAUDE.md, Read & Listen). The
 * batch's words with two or more glosses are first sent to Read & Listen's `senses`, which says which
 * glosses are different senses; when that fails, they go as one line of glosses.
 */

/** Words sent at most per run, and at most waiting in the queue at once, so an unread queue doesn't keep growing. */
export const PRODUCTION_BATCH = 50;

export interface ProductionDeps {
  api: Pick<WaniKaniApi, 'passedVocabulary' | 'subjects' | 'download'>;
  /** The collection's notes, to leave out words that already have one tagged for WaniKani. */
  notes: () => Promise<Iterable<{ tags: string[] }>>;
  media: {
    exists(name: string): boolean;
    read(name: string): Promise<Uint8Array | undefined>;
    write(name: string, bytes: Uint8Array): Promise<void>;
    recorded(name: string): Promise<string | undefined>;
    setPending(name: string, sha1: string): Promise<void>;
  };
  /** Read & Listen's `queueNotes` for Japanese and the chosen deck; absent while Read & Listen is off. */
  queue?: (entries: QueueEntry[]) => Promise<void>;
  /** Read & Listen's `wanikaniSenses`: the words with more than one sense, by subject id. */
  senses?: (body: { words: NonNullable<ReturnType<typeof sensesAsked>>[] }) => Promise<{ words: ({ id: number } & Senses)[] }>;
}

export interface ProductionResult {
  /** Subject ids sent this run (or found to have nothing to send), to remember. */
  made: number[];
  /** Words still waiting to be sent after this run's batch. */
  waiting: number;
  /** Why no word could be sent (Read & Listen is off), to show in WaniKani's settings. */
  refused?: string;
}

export const NEEDS_READER = `Your server fills in their notes, and it's off. ${TURN_ON_SERVER} Until then, these words stay in your WaniKani reviews.`;

export async function makeProductionNotes(
  deps: ProductionDeps,
  opts: { maxLevel: number; made: ReadonlySet<number>; inQueue: number },
): Promise<ProductionResult> {
  const passed = await deps.api.passedVocabulary(opts.maxLevel);
  const all = productionNeeded(passed, await deps.notes(), opts.made, Number.MAX_SAFE_INTEGER);
  if (!all.length) return { made: [], waiting: 0 };
  if (!deps.queue) return { made: [], waiting: all.length, refused: NEEDS_READER };
  const batch = all.slice(0, Math.max(0, PRODUCTION_BATCH - opts.inQueue));
  if (!batch.length) return { made: [], waiting: all.length };
  const subjects = new Map((await deps.api.subjects(batch.map((a) => a.subjectId))).map((s) => [s.id, s]));
  const senses = await sortSenses(deps, [...subjects.values()].filter((s) => !s.hidden));
  const made: number[] = [];
  const entries: QueueEntry[] = [];
  for (const a of batch) {
    const subject = subjects.get(a.subjectId);
    // Hidden by WaniKani, or with nothing to write: remembered, so it isn't asked for again.
    if (!subject || subject.hidden || !subject.characters) {
      made.push(a.subjectId);
      continue;
    }
    let audioFile: string | undefined;
    const audio = audioFor(subject);
    if (audio) {
      const name = audioFileName(subject.id, audio);
      try {
        let bytes = deps.media.exists(name) ? await deps.media.read(name) : undefined;
        if (!bytes?.length) {
          bytes = await deps.api.download(audio.url);
          await deps.media.write(name, bytes);
        }
        const sha1 = sha1Hex(bytes);
        // On the list the next sync sends now, so the recording is there on every device by the time the note is saved.
        if ((await deps.media.recorded(name)) !== sha1) await deps.media.setPending(name, sha1);
        audioFile = name;
      } catch {
        // No recording this time: the card falls back to the phone's voice.
      }
    }
    entries.push({
      entry: subject.characters,
      meaning: queuedMeaning(subject),
      wanikani: { subject_id: subject.id, given: givenFields(subject, audioFile, senses.get(subject.id)) },
    });
    made.push(subject.id);
  }
  // Sent together; a failure throws, so nothing in the batch is remembered and the next run sends it again.
  if (entries.length) await deps.queue(entries);
  return { made, waiting: all.length - made.length };
}

/** The senses of the words that have more than one, or none at all when the server can't say. */
async function sortSenses(deps: ProductionDeps, subjects: Parameters<typeof sensesAsked>[0][]): Promise<Map<number, Senses>> {
  const words = subjects.map(sensesAsked).filter((w) => w !== undefined);
  if (!deps.senses || !words.length) return new Map();
  try {
    const answer = await deps.senses({ words });
    return new Map(answer.words.map(({ id, ...senses }) => [id, senses]));
  } catch {
    // Read & Listen out of reach, or Claude didn't answer: the words go as one line of glosses.
    return new Map();
  }
}
