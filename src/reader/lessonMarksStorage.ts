import { Paths } from 'expo-file-system';
import { readJsonSafely, writeJsonSafely } from '../media/safeJson';
import { readMarks, withLesson, type LessonMarks, type Tutoring } from './picture/lesson';
import type { Chat } from './situations';

/**
 * How each word of a lesson with a tutor went when it was last asked for (picture/lesson.ts), in a file in the documents folder,
 * on this phone only: what the next lesson asks without teaching it again, and what it starts with. It never reaches a card.
 * An unreadable file holds nothing; a failed write throws.
 */
const FILE = 'lesson-words.json';

/** One being saved, which a read right after it waits for. */
let saving: Promise<void> = Promise.resolve();

const read = async (): Promise<LessonMarks> => readMarks(await readJsonSafely(Paths.document, FILE));

export async function loadLessonMarks(): Promise<LessonMarks> {
  await saving.catch(() => undefined);
  return read().catch(() => ({}));
}

/** Keeps how a finished lesson went. */
export function saveLesson(chat: Chat, tutoring: Tutoring): Promise<void> {
  saving = saving.catch(() => undefined).then(async () => { writeJsonSafely(Paths.document, FILE, withLesson(await read().catch(() => ({})), chat, tutoring, Date.now())); });
  return saving;
}
