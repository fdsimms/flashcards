import { fetch } from 'expo/fetch';
import { File } from 'expo-file-system';
import * as SQLite from 'expo-sqlite';
import * as SecureStore from 'expo-secure-store';
import type { AnkiLink } from '../db/ankiLink';
import { fileUriToPath } from '../db/backup';
import type { Repo } from '../db/repo';
import { hasMedia, readMedia, removeMedia, writeMedia } from '../media/mediaFiles';
import { fileSink, keptCollectionFile, workFolder } from './files';
import { normalizeEndpoint, SyncClient, type HttpPost } from './sync/client';
import { downloadCollection, markDownloaded, prepareForUpload, uploadCollection, type SqlValue } from './sync/collectionSync';
import { sameAccount, syncMedia } from './sync/mediaSync';
import { throttledProgress, type SyncProgress } from './sync/progress';
import { SyncError } from './sync/protocol';
import { collectionChanged } from '../core/collectionChanged';
import { reviewWrites } from '../core/writeQueue';
import { isRetryable, runSync, syncErrorText, type FullSyncQuestion, type SyncReport } from './sync/runSync';
import { adoptDownloadedCollection, refreshFromKeptCollection } from './transfer';

/**
 * The phone's side of syncing with an Anki server: signing in, the HTTP calls (expo/fetch), and
 * the files a full download or upload moves. Native-only, so untested; everything it hands
 * work to is tested in tests/anki/sync, against Anki's own server as well (live.test.ts).
 *
 * Signing in trades the password for the key Anki's server hands out (`hostKey`), kept in the
 * iOS Keychain; the password itself is never stored, as in Anki.
 */

const HOST_KEY = 'franki.ankiSync.hostKey';

/**
 * The key is readable once the phone has been unlocked since it started, not only while it is
 * unlocked: a sync that starts in the background (back online, the app opened from a locked screen)
 * otherwise fails with the Keychain's "User interaction is not allowed".
 */
const HOST_KEY_OPTIONS = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK };

/** Whether this launch has already re-saved a key an older version stored with the stricter setting. */
let hostKeyMigrated = false;

/** The saved key. One stored by an older version is written again with `HOST_KEY_OPTIONS`, once, on a read that worked. */
async function readHostKey(): Promise<string | null> {
  const key = await SecureStore.getItemAsync(HOST_KEY, HOST_KEY_OPTIONS);
  if (key && !hostKeyMigrated) {
    hostKeyMigrated = true;
    await SecureStore.setItemAsync(HOST_KEY, key, HOST_KEY_OPTIONS).catch(() => { hostKeyMigrated = false; });
  }
  return key;
}

/**
 * A request gives up after this long with nothing arriving. A sync holds the kept collection, and
 * answers in Review wait for it, so a server that stops answering mustn't hold it forever. Counted
 * from the last data received, so a large download that keeps arriving is never cut off.
 */
const IDLE_TIMEOUT_MS = 60_000;

export const expoPost: HttpPost = async (url, headers, body) => {
  const abort = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const idle = () => {
    clearTimeout(timer);
    timer = setTimeout(() => abort.abort(new Error(`The server stopped answering for ${IDLE_TIMEOUT_MS / 1000} seconds.`)), IDLE_TIMEOUT_MS);
  };
  idle();
  let r: Awaited<ReturnType<typeof fetch>>;
  try {
    // expo/fetch sends any ArrayBufferView as is (normalizeBodyInitAsync); the DOM type is narrower.
    r = await fetch(url, { method: 'POST', headers, body: body as unknown as BodyInit, signal: abort.signal });
  } catch (e) {
    clearTimeout(timer);
    throw e;
  }
  const reader = r.body?.getReader();
  let whole: Uint8Array | null = null;
  return {
    status: r.status,
    async read() {
      idle();
      try {
        if (reader) {
          const { value, done } = await reader.read();
          if (done || !value) { clearTimeout(timer); return null; }
          return value;
        }
        // No stream to read from: the whole body once.
        clearTimeout(timer);
        if (whole) return null;
        whole = new Uint8Array(await r.arrayBuffer());
        return whole;
      } catch (e) {
        clearTimeout(timer);
        throw e;
      }
    },
  };
};

export async function signIn(repo: AnkiLink, server: string, user: string, password: string): Promise<void> {
  const endpoint = normalizeEndpoint(server);
  const key = await SyncClient.login(endpoint, user, password, expoPost);
  await SecureStore.setItemAsync(HOST_KEY, key, HOST_KEY_OPTIONS);
  hostKeyMigrated = true;
  // The media position counts the changes of the server it came from: on another, everything numbered below it would be passed over.
  if (!sameAccount(await repo.syncSettings(), { server: endpoint, user })) await repo.mediaSyncState().setLastUsn(0);
  await repo.saveSyncSettings({ enabled: true, server: endpoint, user, lastError: null });
}

/** The sync key this phone signed in with (Anki's host key), or null when it isn't signed in: what Optimize sends its server (fsrsOptimize.ts). */
export async function syncHostKey(): Promise<string | null> {
  return readHostKey();
}

export async function turnOffSync(repo: AnkiLink): Promise<void> {
  await SecureStore.deleteItemAsync(HOST_KEY);
  await repo.saveSyncSettings({ enabled: false, lastError: null });
}

/** A downloaded collection, checked and stamped as synced, in a work folder ready to be kept. */
async function receiveCollection(client: SyncClient, onProgress?: (p: SyncProgress) => void): Promise<File> {
  const work = workFolder('anki-sync-download');
  const file = new File(work, 'collection.anki2');
  const sink = fileSink(file);
  try {
    let bytes = 0;
    await downloadCollection(client, (chunk) => {
      bytes += chunk.length;
      onProgress?.({ phase: 'download', bytes });
      return sink.write(chunk);
    });
  } finally {
    await sink.close();
  }
  const conn = await SQLite.openDatabaseAsync(file.name, {}, fileUriToPath(work.uri));
  try {
    const check = await conn.getFirstAsync<{ quick_check: string }>('PRAGMA quick_check');
    if (check?.quick_check !== 'ok') throw new SyncError('server', `The collection the server sent is damaged (${check?.quick_check ?? 'unreadable'}).`);
    await markDownloaded({
      all: (sql) => conn.getAllAsync(sql),
      first: (sql) => conn.getFirstAsync(sql),
      run: async (sql) => { await conn.runAsync(sql); },
      transaction: (fn) => conn.withTransactionAsync(fn),
    });
    await conn.execAsync('PRAGMA journal_mode = DELETE');
  } finally {
    await conn.closeAsync();
  }
  return file;
}

/**
 * A copy of the kept collection readied for upload (`prepareForUpload`) at `at`. Readying the kept
 * collection with the same `at` afterwards gives it the same rows, usns and schema time.
 */
async function readiedCopy(at: number): Promise<File> {
  const work = workFolder('anki-sync-upload');
  const file = new File(work, 'collection.anki2');
  await keptCollectionFile().copy(file);
  const conn = await SQLite.openDatabaseAsync(file.name, {}, fileUriToPath(work.uri));
  try {
    await conn.execAsync('PRAGMA journal_mode = DELETE');
    const p = (params: SqlValue[]) => params as SQLite.SQLiteBindValue[];
    await prepareForUpload({
      all: (sql, ...params) => conn.getAllAsync(sql, p(params)),
      first: (sql, ...params) => conn.getFirstAsync(sql, p(params)),
      run: async (sql, ...params) => { await conn.runAsync(sql, p(params)); },
      transaction: (fn) => conn.withTransactionAsync(fn),
    }, () => at);
  } finally {
    await conn.closeAsync();
  }
  return file;
}

/** Syncs now. `choose` is asked only when one side would replace the other and lose something. */
export async function syncNow(
  repo: Repo & AnkiLink,
  choose: (q: FullSyncQuestion) => Promise<'download' | 'upload' | null>,
  onProgress?: (p: SyncProgress) => void,
  force?: 'upload' | 'download',
): Promise<SyncReport> {
  try {
    try {
      return await syncOnce(repo, choose, onProgress, force);
    } catch (e) {
      // A one-off hiccup (a file or database briefly busy, a dropped request) mostly works a moment
      // later, and a failure recorded now shows as a banner until the next run clears it. So a
      // retryable failure is tried once more before it's recorded.
      if (!isRetryable(e)) throw e;
      await new Promise((resolve) => setTimeout(resolve, RETRY_AFTER_MS));
      return await syncOnce(repo, choose, onProgress, force);
    }
  } catch (e) {
    await repo.saveSyncSettings({ lastError: syncErrorText(e) });
    throw e;
  }
}

/** How long a failed sync waits before its one quiet retry. */
const RETRY_AFTER_MS = 2000;

async function syncOnce(
  repo: Repo & AnkiLink,
  choose: (q: FullSyncQuestion) => Promise<'download' | 'upload' | null>,
  onProgress?: (p: SyncProgress) => void,
  force?: 'upload' | 'download',
): Promise<SyncReport> {
  // A thousand-file sync reports far more often than a screen needs to redraw.
  const progress = onProgress && throttledProgress(onProgress);
  // Answers Review is still writing go first, so the sync sends them and doesn't read around them.
  await reviewWrites.idle();
  const settings = await repo.syncSettings();
  const key = await readHostKey();
  if (!settings.enabled || !key) throw new SyncError('signedOut', 'Sync is not set up.');
  const client = new SyncClient(settings.server, key, expoPost);
  const report = await runSync({
    client,
    onProgress: progress,
    lock: repo.lockAnki,
    hasCollection: async () => (await repo.keptCollection()) !== null,
    withCollection: (fn) => repo.withSyncConnection(fn),
    unsentAnswers: async () => (await repo.ankiStatus()).unsent,
    unsentEdits: () => repo.ankiUnsentEdits(),
    download: async () => {
      const file = await receiveCollection(client, progress);
      await adoptDownloadedCollection(repo, file);
      collectionChanged.bump();
    },
    upload: async () => {
      // Readied on a copy, and the kept collection only once the server has taken it: readying
      // marks every unsent row as sent and moves the schema time, so a failed upload left the
      // next sync seeing nothing unsent and downloading over Franki's answers without asking.
      const at = Date.now();
      const copy = await readiedCopy(at);
      await uploadCollection(client, new Uint8Array(await copy.arrayBuffer()));
      await repo.withSyncConnection((db) => prepareForUpload(db, () => at));
    },
    // Review, if it's open, loads its cards again (collectionChanged.ts).
    refresh: async () => {
      await refreshFromKeptCollection(repo);
      collectionChanged.bump();
    },
    owedRefresh: () => repo.owedRefresh(),
    setOwedRefresh: (owed) => repo.setOwedRefresh(owed),
    syncMedia: (usn, report) => syncMedia(client, repo.mediaSyncState(), { exists: hasMedia, write: writeMedia, remove: removeMedia, read: readMedia }, usn, report),
    choose,
    force,
  });
  await repo.saveSyncSettings({
    // Canceled, or a server with no collection yet: nothing was synced.
    lastSyncAt: report.collection === 'cancelled' || report.collection === 'serverEmpty' ? settings.lastSyncAt : new Date().toISOString(),
    lastError: report.mediaError ? `Images and sounds didn't finish syncing. ${report.mediaError}` : null,
  });
  return report;
}
