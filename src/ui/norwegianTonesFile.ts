import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { useEffect, useState } from 'react';
import { parseNorwegianTones, type NorwegianTones } from '../core/norwegianTones';

/**
 * The phone's side of the Norwegian tone dictionary (src/core/norwegianTones.ts): the file shipped in the
 * app (assets/nb-tones/), read the first time a Norwegian word wants its tone and shared by every screen
 * that shows one. Nothing is downloaded.
 */

let loaded: Promise<NorwegianTones | null> | null = null;

/** The dictionary, read the first time it's asked for; null if the app's copy can't be read. */
export function loadNorwegianTones(): Promise<NorwegianTones | null> {
  loaded ??= (async () => {
    const [asset] = await Asset.loadAsync(require('../../assets/nb-tones/nb-tones.txt'));
    if (!asset.localUri) return null;
    return parseNorwegianTones(await new File(asset.localUri).text());
  })().catch(() => { loaded = null; return null; });
  return loaded;
}

/** The dictionary for a screen once `wanted` (a Norwegian card or text is showing), and from then on; null until it's read. */
export function useNorwegianTones(wanted: boolean): NorwegianTones | null {
  const [tones, setTones] = useState<NorwegianTones | null>(null);
  useEffect(() => {
    if (!wanted || tones) return;
    let live = true;
    void loadNorwegianTones().then((d) => { if (live) setTones(d); });
    return () => { live = false; };
  }, [wanted, tones]);
  return tones;
}
