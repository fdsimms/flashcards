import { IOSOutputFormat, RecordingPresets, type RecordingOptions } from 'expo-audio';
import { File, Paths } from 'expo-file-system';
import { leveled, readWav, writeWav } from '../core/takeLevel';

/** How a take is recorded: plain sound rather than AAC, so its loudness can be raised here (nothing in JavaScript decodes AAC). */
export const TAKE_FORMAT: RecordingOptions = {
  ...RecordingPresets.HIGH_QUALITY,
  extension: '.wav',
  numberOfChannels: 1,
  ios: { ...RecordingPresets.HIGH_QUALITY.ios, outputFormat: IOSOutputFormat.LINEARPCM },
};

let made = 0;

/**
 * A new file with the take at the recordings' loudness (src/core/takeLevel.ts), in the caches folder: a phone's
 * microphone leaves a voice so quiet it can hardly be heard at full volume. A take that can't be read is copied as
 * it is, so there's still something to play. The file given is left where it is.
 */
export async function levelTake(uri: string): Promise<string> {
  const from = new File(uri);
  const to = new File(Paths.cache, `take-${Date.now()}-${++made}${from.extension || '.wav'}`);
  try {
    const take = readWav(await from.bytes());
    if (take) {
      to.write(writeWav(leveled(take)));
      return to.uri;
    }
  } catch { /* copied as it is, below */ }
  if (to.exists) to.delete();
  await from.copy(to);
  return to.uri;
}
