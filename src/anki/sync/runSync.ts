import type { SyncClient } from './client';
import { serverMeta, syncCollection, type OwedRefresh, type SyncDb, type SyncOutcome } from './collectionSync';
import type { MediaSyncResult } from './mediaSync';
import type { SyncProgress } from './progress';
import { SyncError } from './protocol';
import { failureText } from '../../core/failure';

/**
 * One sync, start to finish: the collection, then media. Decides what happens when the two sides
 * can't simply be merged. The pieces that touch the phone (files, the database, a prompt) are
 * passed in, so this runs in tests as it does in the app.
 *
 * A full sync replaces one side with the other. Franki only asks when it has to:
 * - Franki has no collection yet, or has nothing of its own the server lacks (no unsent answers,
 *   and nothing else changed here and not sent, `ankiUnsentEdits`): download, since nothing is lost. This is the first sync after setting the server up. Not when
 *   the kept collection has deck or note type changes of its own (`local`), which a download drops.
 * - The server has no collection yet: upload Franki's.
 * - Otherwise one side's changes will be lost, so the person chooses (or cancels).
 */

export interface FullSyncQuestion {
  uploadOk: boolean;
  downloadOk: boolean;
  /** Answers given in Franki that aren't on the server yet: what a download would lose. */
  unsent: number;
  /** Other changes made in Franki and not on the server yet (`ankiUnsentEdits`), which a download loses too. */
  edits: number;
  reason: 'schema' | 'sanity' | 'local';
}

export interface SyncDeps {
  client: SyncClient;
  /**
   * Holds the kept collection for the whole collection phase (the sync, a full download or
   * upload, the refresh), so an answer given meanwhile waits rather than landing in a file that
   * is about to be replaced. Media comes after, outside it: a long download never holds up Review.
   */
  lock<T>(fn: () => Promise<T>): Promise<T>;
  /** Whether Franki holds an Anki collection at all. */
  hasCollection(): Promise<boolean>;
  /** Runs `fn` on a connection of its own to the kept collection (inside `lock`). */
  withCollection<T>(fn: (db: SyncDb) => Promise<T>): Promise<T>;
  unsentAnswers(): Promise<number>;
  /** Changes made here and not on the server yet, besides answers. */
  unsentEdits(): Promise<number>;
  /** Replaces the kept collection with the server's, then refreshes Franki's decks from it. */
  download(): Promise<void>;
  /** Replaces the server's collection with the kept one. */
  upload(): Promise<void>;
  /** Re-reads the kept collection into Franki's decks after a sync changed it. */
  refresh(): Promise<void>;
  /**
   * What an earlier sync left owed (`OwedRefresh`), kept on the phone and never in the collection, which is
   * uploaded whole. Set before a sync commits and cleared once the refresh or download has worked: the
   * sync itself is over by then, so the next one sees no changes and would leave Franki's decks stale.
   */
  owedRefresh(): Promise<OwedRefresh | null>;
  setOwedRefresh(owed: OwedRefresh | null): Promise<void>;
  /** Media both ways: the server's changes, then files made here (`syncMedia`). It reports its own counts to `onProgress`. */
  syncMedia(serverUsn: number, onProgress?: (p: SyncProgress) => void): Promise<MediaSyncResult>;
  /** Told which phase the sync is in, and how far along where that's countable. A full download reports its bytes through the same function from `download`. */
  onProgress?: (p: SyncProgress) => void;
  /** Asks which side to keep; null cancels. Automatic syncs that can't ask return null. */
  choose(q: FullSyncQuestion): Promise<'download' | 'upload' | null>;
  /** A one-way full sync asked for on purpose (Settings, Sync): this phone's collection replaces the server's, or the server's this phone's, without merging. */
  force?: 'upload' | 'download';
}

export interface SyncReport {
  collection: 'unchanged' | 'synced' | 'downloaded' | 'uploaded' | 'cancelled' | 'serverEmpty';
  /** Answers sent to the server. */
  sent: number;
  media?: MediaSyncResult;
  /** The media sync failed after the collection synced: the collection's sync still stands. */
  mediaError?: string;
}

export async function runSync(deps: SyncDeps): Promise<SyncReport> {
  deps.onProgress?.({ phase: 'collection' });
  const phase = await deps.lock(() => syncTheCollection(deps));
  const { report, mediaUsn } = phase;
  if (report.collection === 'cancelled' || report.collection === 'serverEmpty') return report;
  try {
    report.media = await deps.syncMedia(mediaUsn, deps.onProgress);
  } catch (e) {
    report.mediaError = e instanceof Error ? e.message : String(e);
  }
  return report;
}

async function syncTheCollection(deps: SyncDeps): Promise<{ report: SyncReport; mediaUsn: number }> {
  let outcome: SyncOutcome;
  if (deps.force) {
    // Asked for on purpose: no merge. The upload moves the schema time (prepareForUpload), so every
    // other device then has to take the server's collection, as after Anki's own forced full sync.
    const meta = await serverMeta(deps.client);
    const report: SyncReport = { collection: deps.force === 'upload' ? 'uploaded' : 'downloaded', sent: 0 };
    if (deps.force === 'upload') {
      if (!(await deps.hasCollection())) throw new SyncError('server', "There's no collection on this phone to upload. Sync to download the server's first.");
      deps.onProgress?.({ phase: 'upload' });
      await deps.upload();
      await settleOwed(deps, false);
    } else {
      if (meta.empty) return { report: { collection: 'serverEmpty', sent: 0 }, mediaUsn: 0 };
      await downloadAll(deps);
    }
    return { report, mediaUsn: meta.media_usn ?? 0 };
  }
  if (!(await deps.hasCollection())) {
    const meta = await serverMeta(deps.client);
    if (meta.empty) return { report: { collection: 'serverEmpty', sent: 0 }, mediaUsn: 0 };
    outcome = { kind: 'fullSyncRequired', uploadOk: false, downloadOk: true, reason: 'schema', mediaUsn: meta.media_usn ?? 0 };
  } else {
    // A download still owed from before covers a refresh, which wouldn't cover it.
    const owe = async (owed: OwedRefresh) => { if (owed === 'download' || !(await deps.owedRefresh())) await deps.setOwedRefresh(owed); };
    outcome = await deps.withCollection((db) => syncCollection(db, deps.client, Date.now, owe));
  }

  const report: SyncReport = { collection: 'unchanged', sent: 0 };
  switch (outcome.kind) {
    case 'noChanges':
      if (await settleOwed(deps, true)) report.collection = 'downloaded';
      break;
    case 'synced':
      report.collection = 'synced';
      report.sent = outcome.sent;
      if (await settleOwed(deps, true)) report.collection = 'downloaded';
      break;
    case 'downloadNeeded':
      report.sent = outcome.sent;
      await downloadAll(deps);
      report.collection = 'downloaded';
      break;
    case 'fullSyncRequired': {
      const has = await deps.hasCollection();
      const unsent = has ? await deps.unsentAnswers() : 0;
      const edits = has ? await deps.unsentEdits() : 0;
      let pick: 'download' | 'upload' | null;
      if (!outcome.downloadOk) pick = 'upload';
      else if (!outcome.uploadOk || (unsent === 0 && edits === 0 && outcome.reason !== 'local')) pick = 'download';
      else pick = await deps.choose({ uploadOk: outcome.uploadOk, downloadOk: outcome.downloadOk, unsent, edits, reason: outcome.reason });
      if (!pick) return { report: { collection: 'cancelled', sent: 0 }, mediaUsn: outcome.mediaUsn };
      if (pick === 'download') { await downloadAll(deps); report.collection = 'downloaded'; }
      else { deps.onProgress?.({ phase: 'upload' }); await deps.upload(); await settleOwed(deps, false); report.collection = 'uploaded'; }
      break;
    }
  }
  return { report, mediaUsn: outcome.mediaUsn };
}

async function downloadAll(deps: SyncDeps): Promise<void> {
  deps.onProgress?.({ phase: 'download', bytes: 0 });
  await deps.download();
  // Franki's decks were read from the download, whatever was owed before it.
  if (await deps.owedRefresh()) await deps.setOwedRefresh(null);
}

/**
 * Does what this sync, or one before it that was cut short, left owed. Returns whether that was a whole
 * download. One loses nothing here: after a sync, or one with no changes, everything in Franki is on the
 * server. After an upload the server's copy is Franki's (`canDownload` false), so its decks are only read again.
 */
async function settleOwed(deps: SyncDeps, canDownload: boolean): Promise<boolean> {
  const owed = await deps.owedRefresh();
  if (!owed) return false;
  if (owed === 'download' && canDownload) { await downloadAll(deps); return true; }
  await deps.refresh();
  await deps.setOwedRefresh(null);
  return false;
}

/**
 * Whether a failed sync is worth one quiet retry. Not when trying again can't change the answer:
 * the sign-in was refused, the phone's clock is off, or the counts differ and a full sync is needed.
 */
export function isRetryable(e: unknown): boolean {
  return !(e instanceof SyncError && (e.kind === 'auth' || e.kind === 'signedOut' || e.kind === 'clock' || e.kind === 'sanity'));
}

/** A sync failure as one line for the person: what went wrong, and what to do about it. */
export function syncErrorText(e: unknown): string {
  if (e instanceof SyncError) {
    switch (e.kind) {
      case 'auth': return 'The server didn\'t accept the sign-in. Sign in again in Settings, Anki.';
      case 'signedOut': return 'This iPhone isn\'t signed in to your sync server. Sign in again in Settings, Anki.';
      case 'network': return `Couldn't reach the server. Check your connection and the server address, then try again. (${e.message})`;
      case 'clock': return e.message;
      case 'server': return `The server reported a problem: ${e.message}`;
      case 'sanity': return e.message;
    }
  }
  // Anything else (the Keychain, SQLite, the file system) was never written for a person: its wrapper is cut down to the cause.
  return failureText(e, { next: 'Try again in a moment.' });
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** What a sync did, as one line. */
export function reportText(r: SyncReport): string {
  const sent = r.sent ? ` Sent ${count(r.sent, 'answer', 'answers')}.` : '';
  const media = (r.media?.downloaded ? ` Downloaded ${count(r.media.downloaded, 'image or sound', 'images and sounds')}.` : '')
    + (r.media?.uploaded ? ` Sent ${count(r.media.uploaded, 'recording or image', 'recordings and images')}.` : '');
  const mediaFailed = r.mediaError ? ` Images and sounds didn't finish syncing: ${r.mediaError}` : '';
  switch (r.collection) {
    case 'unchanged': return `Already up to date.${media}${mediaFailed}`;
    case 'synced': return `Synced.${sent}${media}${mediaFailed}`;
    case 'downloaded': return `Synced.${sent} Downloaded the whole collection from the server.${media}${mediaFailed}`;
    case 'uploaded': return `Sent Franki's collection to the server, replacing the one there.${media}${mediaFailed}`;
    case 'cancelled': return 'Sync canceled. Nothing was changed.';
    case 'serverEmpty': return 'The server has no collection yet. Sync Anki on your computer with it first, then sync here.';
  }
}

/**
 * What Today and the deck list say about sync: the status line, with the answers not sent yet,
 * and whether it's a failure to warn about. Offline isn't one: Franki syncs by itself when the
 * connection comes back (useSync), so it's said calmly, and the header's Offline button has more.
 */
export function syncLine(
  s: { lastSyncAt: string | null; lastError: string | null },
  { problem, unsent }: { problem: 'offline' | 'server' | null; unsent: number },
  now: Date,
): { status: string; failed: boolean } {
  if (problem === 'server') {
    // Unlike being offline, this may need fixing (the server is down, or its address changed), so it's a warning.
    return {
      status: unsent
        ? `Can't reach your server. ${count(unsent, 'answer', 'answers')} will sync once it answers.`
        : "Can't reach your server. Franki will sync once it answers.",
      failed: true,
    };
  }
  if (problem === 'offline') {
    return {
      status: unsent
        ? `Offline. ${count(unsent, 'answer', 'answers')} will sync when you're back online.`
        : "Offline. Franki will sync when you're back online.",
      failed: false,
    };
  }
  const waiting = unsent ? ` ${unsent} ${unsent === 1 ? "answer isn't" : "answers aren't"} synced yet.` : '';
  return { status: syncStatusText(s, now) + waiting, failed: !!s.lastError };
}

/** The deck list's line about sync: when it last worked, or why it didn't. */
export function syncStatusText(s: { lastSyncAt: string | null; lastError: string | null }, now: Date): string {
  if (s.lastError) return s.lastError;
  if (!s.lastSyncAt) return 'Not synced yet.';
  const minutes = Math.floor((now.getTime() - new Date(s.lastSyncAt).getTime()) / 60000);
  if (minutes < 1) return 'Synced just now.';
  if (minutes < 60) return `Synced ${count(minutes, 'minute', 'minutes')} ago.`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Synced ${count(hours, 'hour', 'hours')} ago.`;
  const days = Math.floor(hours / 24);
  return `Last synced ${count(days, 'day', 'days')} ago.`;
}

/** The question asked when one collection has to replace the other. */
export function fullSyncPrompt(q: FullSyncQuestion): { title: string; message: string } {
  const why = {
    schema: "The server's collection and Franki's have different histories, so one has to replace the other.",
    sanity: "After syncing, Franki and the server didn't hold the same cards, so one has to replace the other.",
    local: "Franki's collection has deck or note type changes that only a full upload can send, so one has to replace the other.",
  }[q.reason];
  const lost = [
    q.unsent ? count(q.unsent, 'answer', 'answers') : '',
    q.edits ? count(q.edits, 'other change', 'other changes') + ' (to notes, cards, decks, deck options, note types or settings)' : '',
  ].filter(Boolean);
  const loss = lost.length
    ? ` Downloading loses ${lost.join(' and ')} made in Franki that ${q.unsent + q.edits === 1 ? "isn't" : "aren't"} on the server yet. Uploading replaces what Anki on your other devices has.`
    : " Uploading replaces what Anki on your other devices has.";
  return { title: "Keep the server's collection or Franki's?", message: why + loss };
}
