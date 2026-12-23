import { Directory, File, Paths } from 'expo-file-system';
import { recordingName, RECORDING_RATE } from '../core/recording';
import { languageKey } from '../core/voices';
import type { Repo } from '../db/repo';
import type { Api } from '../reader/api';

/**
 * What a skill drill says, recorded in the Azure voice chosen for its language (Settings, Voices)
 * through Read & Listen's server. A drill makes up its questions as it goes, so there's no note to
 * keep a recording on: each phrase is kept in the caches folder, and iOS may clear it, after which
 * it's recorded again.
 */

const folder = () => new Directory(Paths.cache, 'drill-voice');

// One request per file at a time: the card asks ahead for the answer that Show answer then says.
const making = new Map<string, Promise<string | undefined>>();

/**
 * The file `text` is said from, recorded the first time. Undefined where the phone's voice says it
 * instead: no Azure voice for the language, Read & Listen off with nothing kept, or the server
 * out of reach.
 */
export async function drillClip(repo: Repo, api: Api | null, text: string, speech: string): Promise<string | undefined> {
  try {
    const voice = (await repo.voiceSettings())[languageKey(speech)]?.azureVoice;
    if (!voice) return undefined;
    const file = new File(folder(), recordingName(text, voice));
    if (file.exists) return file.uri;
    if (!api) return undefined;
    let made = making.get(file.name);
    if (!made) {
      made = api.speech(text, voice, RECORDING_RATE, speech).then((bytes) => {
        folder().create({ idempotent: true, intermediates: true });
        file.create({ overwrite: true });
        file.write(bytes);
        return file.uri;
      }).catch(() => undefined).finally(() => making.delete(file.name));
      making.set(file.name, made);
    }
    return await made;
  } catch {
    return undefined;
  }
}
