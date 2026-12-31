import * as BackgroundTask from 'expo-background-task';
import { Paths } from 'expo-file-system';
import * as Network from 'expo-network';
import * as TaskManager from 'expo-task-manager';
import { pathOf } from '../../core/connection';
import { createApi } from '../../reader/api';
import { loadPassphrase } from '../../reader/storage';
import { readJsonSafely, writeJsonSafely } from '../../media/safeJson';
import { guardedFetch } from '../connection';
import { runEpisodeDownloads } from './episodeDownloadRun';

/**
 * Downloading podcast episodes with Franki closed (docs/read-and-listen/architecture.md, "Downloading
 * episodes"): an iOS background task that runs the same pass as the app (episodeDownloadRun.ts) when
 * iOS chooses, usually overnight on power and a network. It's registered only while a show downloads
 * its new episodes (EpisodeAutoDownloads.tsx). Defined when this file is first imported, which index.ts
 * does, since iOS starts Franki for it with no window and none of its screens (plugins/withBackgroundStart.js).
 *
 * It needs Read & Listen's address and passphrase with nothing on screen and the phone locked: the
 * address is in a file the app writes beside the downloads (`setBackgroundAddress`), and the
 * passphrase is readable once the phone has been unlocked since starting up (`allowPassphraseInBackground`).
 */
export const EPISODE_TASK = 'franki-episode-downloads';
const ADDRESS_FILE = 'episode-background.json';
/** The most often iOS is asked to run it; it runs less often, and when it suits the battery. */
const EVERY_MINUTES = 3 * 60;

TaskManager.defineTask(EPISODE_TASK, async () => {
  try {
    const saved = await readJsonSafely(Paths.document, ADDRESS_FILE) as { address?: unknown } | null;
    const address = typeof saved?.address === 'string' ? saved.address : null;
    const passphrase = address ? await loadPassphrase() : null;
    if (!address || !passphrase) return BackgroundTask.BackgroundTaskResult.Success;
    // A rejected passphrase stops here; the app asks for the new one when it's next opened.
    const api = createApi(address, passphrase, guardedFetch(`${address}/api/check`), () => undefined);
    let stopped = false;
    const expiry = BackgroundTask.addExpirationListener(() => { stopped = true; });
    try {
      let path = pathOf(await Network.getNetworkStateAsync());
      const sub = Network.addNetworkStateListener((s) => { path = pathOf(s); });
      try {
        await runEpisodeDownloads(api, () => path, () => stopped);
      } finally {
        sub.remove();
      }
    } finally {
      expiry.remove();
    }
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

/** Where the background task finds Read & Listen, or null to have it do nothing. */
export function setBackgroundAddress(address: string | null): void {
  try {
    writeJsonSafely(Paths.document, ADDRESS_FILE, { address });
  } catch {
    // The task does nothing until the next write.
  }
}

/** Registers the task while some show downloads its new episodes, and takes it away when none does. */
export async function scheduleEpisodeTask(on: boolean): Promise<void> {
  try {
    const registered = await TaskManager.isTaskRegisteredAsync(EPISODE_TASK);
    if (on && !registered) await BackgroundTask.registerTaskAsync(EPISODE_TASK, { minimumInterval: EVERY_MINUTES });
    if (!on && registered) await BackgroundTask.unregisterTaskAsync(EPISODE_TASK);
  } catch {
    // Background tasks are off for Franki (Background App Refresh): episodes download with the app open.
  }
}
