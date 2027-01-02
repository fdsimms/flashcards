import { Paths } from 'expo-file-system';
import { readJsonSafely, writeJsonSafely } from '../media/safeJson';
import type { SituationFeedback } from './api';
import type { RolePlay } from './picture/play';
import { readPlays, withPlayed, withPlayRight, type PlayDone } from './picture/playRecord';
import type { Chat } from './situations';

/**
 * How each role-play with the tutor went when it was last played (picture/playRecord.ts), in a file in the documents folder, on this
 * phone only: what there is to do again, and when. An unreadable file holds nothing; a failed write throws.
 */
const FILE = 'role-plays.json';

/** One being saved, which a read right after it waits for. */
let saving: Promise<void> = Promise.resolve();

const read = async (): Promise<PlayDone[]> => readPlays(await readJsonSafely(Paths.document, FILE));

export async function loadPlays(): Promise<PlayDone[]> {
  await saving.catch(() => undefined);
  return read().catch(() => []);
}

function change(to: (all: PlayDone[]) => PlayDone[]): Promise<void> {
  saving = saving.catch(() => undefined).then(async () => { writeJsonSafely(Paths.document, FILE, to(await read().catch(() => []))); });
  return saving;
}

/** Keeps how one went. `instead`: when it was kept before, for one gone on with or corrected since. */
export const savePlay = (chat: Chat, play: RolePlay, feedback: Pick<SituationFeedback, 'lines'>, now: number, instead?: number): Promise<void> => change((all) => withPlayed(all, chat, play, feedback, now, instead));
/** Counts the one from `at` again: a line in it was said to be no mistake, or that was taken back. */
export const savePlayRight = (at: number, feedback: Pick<SituationFeedback, 'lines'>): Promise<void> => change((all) => withPlayRight(all, at, feedback));
