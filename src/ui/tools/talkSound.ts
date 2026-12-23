import { File, Paths } from 'expo-file-system';
import { useEffect, useState } from 'react';
import { leveled, readWav, writeWav } from '../../core/takeLevel';
import type { TalkDay } from '../../reader/talk';
import { cut, joined } from '../../reader/talkHearing';
import { talkSound } from '../../reader/talkStorage';
import { remove, type TalkHeard } from './useTalkMic';

/** A talk's recording, out of the pieces the microphone left and as loud as the cards' (src/core/takeLevel.ts); null when none can be read. The pieces are deleted. */
export async function soundOf(parts: TalkHeard['parts']): Promise<Uint8Array | null> {
  try {
    const takes = await Promise.all(parts.map(async ({ at, uri }) => ({ at, take: readWav(await new File(uri).bytes()) })));
    const all = joined(takes.flatMap(({ at, take }) => (take ? [{ at, take }] : [])));
    return all && writeWav(leveled(all));
  } catch {
    return null;
  } finally {
    remove(parts.map((p) => p.uri));
  }
}

/**
 * What was said for each of a talk's fixes, cut from its recording for Yours: a file for each, by its place in the
 * list, in the caches folder until the screen closes. One that couldn't be found in the recording has none.
 */
export function useFixTakes(talk: TalkDay): Record<number, string> {
  const [takes, setTakes] = useState<Record<number, string>>({});
  const { file, fixes, at } = talk;
  useEffect(() => {
    setTakes({});
    const found = fixes.flatMap((f, i) => (f.from !== undefined && f.to !== undefined ? [{ i, from: f.from, to: f.to }] : []));
    if (!file || !found.length) return;
    let live = true;
    const made: string[] = [];
    void (async () => {
      const whole = readWav(await talkSound(file).bytes());
      if (!whole || !live) return;
      const next: Record<number, string> = {};
      for (const { i, from, to } of found) {
        const to_ = new File(Paths.cache, `talk-${at}-${i}.wav`);
        to_.write(writeWav(cut(whole, from, to)));
        made.push(to_.uri);
        next[i] = to_.uri;
      }
      setTakes(next);
    })().catch(() => undefined);
    return () => { live = false; remove(made); };
  }, [file, fixes, at]);
  return takes;
}
