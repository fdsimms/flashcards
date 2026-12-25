import { Directory, File, Paths } from 'expo-file-system';
import { Refusal } from '../core/failure';
import { nativeName } from '../core/nativeRecording';
import { TURN_ON_SERVER } from '../core/serverCopy';
import type { Api, Language } from '../reader/api';

/**
 * Native speakers' recordings that belong to a screen rather than a note (the word tone help sheet's words): got from
 * Wikimedia Commons through the server, which trims and levels them (routes/native.py), and kept in the documents
 * folder, so each is downloaded once and plays offline after.
 */

const folder = () => new Directory(Paths.document, 'native-voice');

// One request per recording at a time: the screen gets them ahead, and a tap may ask for the one on its way.
const making = new Map<string, Promise<string>>();

/** The file `word` is played from: the Commons recording named `title` (`File:No-lenge.ogg`). Throws where it isn't kept and can't be got. */
export async function nativeClip(api: Api | null, language: Language, word: string, title: string): Promise<string> {
  const file = new File(folder(), nativeName(title));
  if (file.exists) return file.uri;
  if (!api) throw new Refusal(`The recordings come through your server. ${TURN_ON_SERVER}`);
  let made = making.get(title);
  if (!made) {
    made = (async () => {
      // The server only serves a recording it has found for a word, so the word is looked up first.
      const { results } = await api.nativeFind(language, [word]);
      if (!results.some((r) => r.recordings.some((found) => found.title === title))) throw new Refusal("It isn't on Wikimedia Commons anymore.");
      const bytes = await api.nativeAudio(title);
      folder().create({ idempotent: true, intermediates: true });
      file.create({ overwrite: true });
      file.write(bytes);
      return file.uri;
    })().finally(() => making.delete(title));
    making.set(title, made);
  }
  return made;
}
