import { Directory, File, Paths } from 'expo-file-system';
import type { WordTimes } from '../core/pitchWords';
import { recordingName, RECORDING_RATE } from '../core/recording';
import { languageKey } from '../core/voices';
import type { Repo } from '../db/repo';
import type { Api } from '../reader/api';
import { forgetRecordingLine } from './pitchLines';

/**
 * What a screen says that no card has a recording of (a skill drill's answer, a number in Practice, a
 * cram's line), recorded in the Azure voice chosen for its language (Settings, Voices) through Read &
 * Listen's server. There's no note to keep the recording on: each phrase is kept in the caches folder,
 * and iOS may clear it, after which it's recorded again. `keep` puts it in the documents folder instead,
 * which iOS leaves alone: How it sounds' words, a short fixed list worth having offline.
 */

const folder = (keep: boolean) => (keep ? new Directory(Paths.document, 'guide-voice') : new Directory(Paths.cache, 'drill-voice'));

/** The longest a sound waits to be recorded before something already on the phone says it (the recording is still kept for next time). */
export const CLIP_WAIT_MS = 2500;

// One request per file at a time: the card asks ahead for the answer that Show answer then says.
const making = new Map<string, Promise<string | undefined>>();

/**
 * The file `text` is said from, recorded the first time. Undefined where the phone's voice says it
 * instead: no Azure voice for the language, Read & Listen off with nothing kept, or the server
 * out of reach.
 */
export async function drillClip(repo: Repo, api: Api | null, text: string, speech: string, { keep = false }: { keep?: boolean } = {}): Promise<string | undefined> {
  try {
    const voice = (await repo.voiceSettings())[languageKey(speech)]?.azureVoice;
    return voice ? await voiceClip(api, text, voice, speech, { keep }) : undefined;
  } catch {
    return undefined;
  }
}

/** `drillClip` in a voice of its own, not the one chosen in Settings: two people talking (useSkillTalk.ts). */
export async function voiceClip(api: Api | null, text: string, voice: string, speech: string, { keep = false }: { keep?: boolean } = {}): Promise<string | undefined> {
  try {
    const file = new File(folder(keep), recordingName(text, voice));
    if (file.exists) return file.uri;
    if (!api) return undefined;
    let made = making.get(file.uri);
    if (!made) {
      made = api.speech(text, voice, RECORDING_RATE, speech).then((bytes) => {
        folder(keep).create({ idempotent: true, intermediates: true });
        file.create({ overwrite: true });
        file.write(bytes);
        return file.uri;
      }).catch(() => undefined).finally(() => making.delete(file.uri));
      making.set(file.uri, made);
    }
    return await made;
  } catch {
    return undefined;
  }
}

/**
 * `drillClip` for a line, with when each of `words` is said in it (src/core/pitchWords.ts), kept beside its recording.
 * One already recorded without them is recorded again. `times` is null from an older server, and where Azure gave none.
 */
export async function timedClip(repo: Repo, api: Api, text: string, words: string[], speech: string): Promise<{ uri: string; times: WordTimes | null } | undefined> {
  try {
    const voice = (await repo.voiceSettings())[languageKey(speech)]?.azureVoice;
    if (!voice) return undefined;
    const name = recordingName(text, voice);
    const file = new File(folder(false), name);
    const kept = new File(folder(false), `${name}.json`);
    const spelled = words.join('|');
    if (file.exists && kept.exists) {
      const was = JSON.parse(await kept.text()) as { spelled: string; times: WordTimes };
      if (was.spelled === spelled) return { uri: file.uri, times: was.times };
    }
    try {
      const { audio, times } = await api.speechTimed(text, words, voice, RECORDING_RATE, speech);
      folder(false).create({ idempotent: true, intermediates: true });
      file.create({ overwrite: true });
      file.write(audio);
      forgetRecordingLine(file.uri);
      if (times) {
        kept.create({ overwrite: true });
        kept.write(JSON.stringify({ spelled, times }));
      } else if (kept.exists) kept.delete();
      return { uri: file.uri, times };
    } catch {
      return file.exists ? { uri: file.uri, times: null } : undefined;
    }
  } catch {
    return undefined;
  }
}

/** `drillClip` for a sound someone is waiting to hear: undefined, so the phone's voice says it, once it has taken `CLIP_WAIT_MS`. */
export function drillClipSoon(...asked: Parameters<typeof drillClip>): Promise<string | undefined> {
  return Promise.race([drillClip(...asked), new Promise<undefined>((resolve) => { setTimeout(() => resolve(undefined), CLIP_WAIT_MS); })]);
}
