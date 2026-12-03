import { File, Paths } from 'expo-file-system';
import type { Word } from '../reader/api';
import { keptForDisk, parseKept } from '../reader/cardGlosses';

// Kept on the phone (the newest KEPT_SENTENCES, in the documents folder), so a sentence studied
// again needs no call, and a session that can't reach the server (the subway) still shows what an
// earlier one fetched, after the app has been closed too. Card sentences (useCardGlosses) and a
// cram's talking-point lines (cram/useTalkGlosses) share it, both keyed by `glossKey`.
export const kept = new Map<string, Word[]>();
const keptFile = () => new File(Paths.document, 'card-glosses.json');
let loaded: Promise<void> | null = null;
export const loadKept = () => {
  loaded ??= (async () => {
    try {
      const f = keptFile();
      // Fetched before the file was read wins: it's the newer answer.
      if (f.exists) for (const [key, words] of parseKept(JSON.parse(await f.text()))) if (!kept.has(key)) kept.set(key, words);
    } catch {
      // Nothing kept: the server is asked as before.
    }
  })();
  return loaded;
};
const saveKept = () => {
  try {
    const f = keptFile();
    if (!f.exists) f.create();
    f.writeSync(JSON.stringify(keptForDisk(kept)));
  } catch {
    // Still kept for as long as the app runs.
  }
};

/** Keeps the server's answers, newest last, and writes them to the phone once what was kept earlier is read. */
export function rememberGlosses(answers: Iterable<[string, Word[]]>) {
  for (const [key, words] of answers) { kept.delete(key); kept.set(key, words); }
  void loadKept().then(saveKept);
}
