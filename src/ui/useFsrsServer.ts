import { router } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import { askFsrs, fsrsProbeUrl, type FsrsRequest } from '../anki/fsrsOptimize';
import { syncHostKey } from '../anki/syncService';
import { failureText } from '../core/failure';
import type { AnkiLink } from '../db/ankiLink';
import { useApp } from './AppContext';
import { guardedFetch } from './connection';

const NO_SYNC = 'Optimize runs on your sync server, with Anki\'s own optimizer. Sign in to sync in Settings, Sync, then try again.';

/**
 * Asks the user's server for FSRS Evaluate, Optimize, Apply, Keep current weights or going back
 * (src/anki/fsrsOptimize.ts): syncs first, so it reads this phone's latest answers, and after anything
 * that changes the collection, to receive what it saved. `busy` names the request running, for its
 * button's spinner.
 */
export function useFsrsServer(repo: AnkiLink) {
  const { sync } = useApp();
  const [busy, setBusy] = useState<FsrsRequest['action'] | null>(null);

  const ask = async <T,>(body: FsrsRequest, failed: string): Promise<T | undefined> => {
    if (busy) return undefined;
    setBusy(body.action);
    try {
      const settings = await repo.syncSettings();
      const key = await syncHostKey();
      if (!settings.enabled || !key) { Alert.alert(failed, NO_SYNC); return undefined; }
      await sync({ afterRunning: true });
      const out = await askFsrs<T>(guardedFetch(fsrsProbeUrl(settings.server)), settings.server, key, body);
      if (body.action !== 'evaluate' && body.action !== 'optimize') await sync({ afterRunning: true });
      return out;
    } catch (e) {
      Alert.alert(failed, failureText(e, { next: 'Try again.' }));
      return undefined;
    } finally {
      setBusy(null);
    }
  };

  return { busy, ask };
}

/**
 * Opens the result of Evaluate or Optimize as a sheet (FsrsResult.tsx), or with `change` a preset's last
 * change of weights (FsrsChangeSheet.tsx). `found` marks new weights the server's monthly check found,
 * which Keep current weights tells the server to drop.
 */
export function showFsrsResult(deck: string, kind: 'evaluate' | 'optimize' | 'change', result: unknown, opts: { found?: boolean } = {}) {
  router.push({ pathname: '/fsrs-result', params: { deck, kind, result: JSON.stringify(result), ...(opts.found ? { found: '1' } : {}) } });
}
