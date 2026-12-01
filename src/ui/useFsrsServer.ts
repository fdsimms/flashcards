import { router } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import { askFsrs, fsrsProbeUrl, type FsrsRequest } from '../anki/fsrsOptimize';
import { countWeightsReschedule } from '../anki/presetsService';
import { syncHostKey } from '../anki/syncService';
import { failureText } from '../core/failure';
import { moveRescheduleQuestion } from '../core/presetNames';
import type { AnkiLink } from '../db/ankiLink';
import type { Repo } from '../db/repo';
import { useApp } from './AppContext';
import { guardedFetch } from './connection';

const NO_SYNC = 'Optimize runs on your sync server, with Anki\'s own optimizer. Sign in to sync in Settings, Sync, then try again.';

/**
 * Asks the user's server for FSRS Evaluate, Optimize, Apply, Keep current or going back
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
 * Asks whether to reschedule the review cards a change of weights reaches (with how many), then runs `go`
 * with the answer. With none to move, `go` runs straight away.
 */
export async function askReschedule(repo: Repo & AnkiLink, deck: string, failed: string, go: (reschedule: boolean) => void): Promise<void> {
  let count = 0;
  try {
    count = await countWeightsReschedule(repo, deck);
  } catch (e) {
    Alert.alert(failed, failureText(e, { next: 'Try again.' }));
    return;
  }
  if (count === 0) { go(false); return; }
  const q = moveRescheduleQuestion(count);
  Alert.alert(q.title, q.message, [
    { text: 'Reschedule', isPreferred: true, onPress: () => go(true) },
    { text: 'Keep dates', onPress: () => go(false) },
    { text: 'Cancel', style: 'cancel' },
  ], { cancelable: false });
}

/**
 * Opens the result of Evaluate or Optimize as a sheet (FsrsResult.tsx), or with `change` a preset's last
 * change of weights (FsrsChangeSheet.tsx). `found` marks new weights the server's monthly check found,
 * which Keep current tells the server to drop.
 */
export function showFsrsResult(deck: string, kind: 'evaluate' | 'optimize' | 'change', result: unknown, opts: { found?: boolean } = {}) {
  router.push({ pathname: '/fsrs-result', params: { deck, kind, result: JSON.stringify(result), ...(opts.found ? { found: '1' } : {}) } });
}
