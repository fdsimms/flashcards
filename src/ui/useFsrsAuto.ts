import { useEffect, useState } from 'react';
import { proposalsReady, type FsrsAuto, type FsrsProposal } from '../core/fsrsFit';
import { useApp } from './AppContext';

const NONE: { auto: ReadonlyMap<number, FsrsAuto>; ready: FsrsProposal[] } = { auto: new Map(), ready: [] };

/**
 * What the server's monthly FSRS check keeps in the collection (src/anki/fsrsAuto.ts): each preset's
 * entry, and the new weights still waiting for an answer (`proposalsReady`). Read when the screen opens
 * and again after each sync, which is how the server's findings, and an Apply's result, arrive.
 */
export function useFsrsAuto() {
  const { repo, syncing } = useApp();
  const [state, setState] = useState(NONE);
  useEffect(() => {
    if (syncing) return;
    let live = true;
    void Promise.all([repo.ankiFsrsAuto(), repo.listDeckParams()]).then(([auto, params]) => {
      if (!live) return;
      const weights = new Map<number, number[]>();
      for (const p of params.values()) if (p.presetId !== undefined) weights.set(p.presetId, p.weights);
      setState({ auto, ready: proposalsReady(auto, weights) });
    }).catch(() => undefined); // No collection to read: nothing to show.
    return () => { live = false; };
  }, [repo, syncing]);
  return state;
}
