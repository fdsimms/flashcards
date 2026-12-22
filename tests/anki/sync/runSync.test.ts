import { describe, expect, it, vi } from 'vitest';
import { SyncClient } from '../../../src/anki/sync/client';
import type { OwedRefresh, SyncOutcome } from '../../../src/anki/sync/collectionSync';
import * as collectionSync from '../../../src/anki/sync/collectionSync';
import { isRetryable, runSync, syncErrorText, type SyncDeps } from '../../../src/anki/sync/runSync';
import { SyncError } from '../../../src/anki/sync/protocol';
import type { SyncProgress } from '../../../src/anki/sync/progress';

const client = new SyncClient('https://anki.example', 'k', async () => { throw new Error('no network in this test'); });

function deps(outcome: SyncOutcome | null, over: Partial<SyncDeps> = {}, owed: OwedRefresh | null = null) {
  const calls: string[] = [];
  // Owes before it commits, as the real one does (collectionSync.test.ts).
  vi.spyOn(collectionSync, 'syncCollection').mockImplementation(async (_db, _client, _now, owe) => {
    if (outcome!.kind === 'downloadNeeded') await owe!('download');
    if (outcome!.kind === 'synced' && outcome!.received) await owe!('refresh');
    return outcome!;
  });
  const d: SyncDeps = {
    client,
    lock: async (fn) => { calls.push('lock'); const r = await fn(); calls.push('unlock'); return r; },
    hasCollection: async () => outcome !== null,
    withCollection: async (fn) => fn({} as never),
    unsentAnswers: async () => 0,
    unsentEdits: async () => 0,
    download: async () => { calls.push('download'); },
    upload: async () => { calls.push('upload'); },
    refresh: async () => { calls.push('refresh'); },
    owedRefresh: async () => owed,
    setOwedRefresh: async (o) => { owed = o; },
    syncMedia: async (usn) => { calls.push(`media ${usn}`); return { downloaded: 1, deleted: 0, skipped: [], uploaded: 0 }; },
    choose: async () => { calls.push('ask'); return null; },
    ...over,
  };
  return { d, calls, owed: () => owed };
}

const full = (over: Partial<Extract<SyncOutcome, { kind: 'fullSyncRequired' }>> = {}): SyncOutcome =>
  ({ kind: 'fullSyncRequired', uploadOk: true, downloadOk: true, reason: 'schema', mediaUsn: 7, ...over });

describe('one sync, start to finish', () => {
  it('refreshes Franki\'s decks only when the collection changed here, and always pulls media', async () => {
    const a = deps({ kind: 'synced', received: false, sent: 3, mediaUsn: 7 });
    expect(await runSync(a.d)).toMatchObject({ collection: 'synced', sent: 3 });
    expect(a.calls).toEqual(['lock', 'unlock', 'media 7']);
    const b = deps({ kind: 'synced', received: true, sent: 0, mediaUsn: 7 });
    await runSync(b.d);
    expect(b.calls).toEqual(['lock', 'refresh', 'unlock', 'media 7']);
  });

  it('downloads after a sync that sent its answers but couldn\'t take everything in', async () => {
    const a = deps({ kind: 'downloadNeeded', sent: 2, reason: 'a deck was added', mediaUsn: 7 });
    expect(await runSync(a.d)).toMatchObject({ collection: 'downloaded', sent: 2 });
    expect(a.calls).toEqual(['lock', 'download', 'unlock', 'media 7']);
  });

  it('refreshes at the next sync, which has no changes, when the refresh after one failed', async () => {
    let failing = true;
    const a = deps({ kind: 'synced', received: true, sent: 0, mediaUsn: 7 }, {
      refresh: async () => { if (failing) throw new Error('database scratch is locked'); a.calls.push('refresh'); },
    });
    await expect(runSync(a.d)).rejects.toThrow('scratch');
    expect(a.owed()).toBe('refresh');
    failing = false;
    const next = deps({ kind: 'noChanges', mediaUsn: 7 }, {}, a.owed());
    expect((await runSync(next.d)).collection).toBe('unchanged');
    expect(next.calls).toEqual(['lock', 'refresh', 'unlock', 'media 7']);
    expect(next.owed()).toBeNull();
    await runSync(next.d);
    expect(next.calls.filter((c) => c === 'refresh')).toHaveLength(1);
  });

  it('downloads at the next sync when the download one needed never finished', async () => {
    const a = deps({ kind: 'downloadNeeded', sent: 0, reason: 'a deck was added', mediaUsn: 7 }, { download: async () => { throw new SyncError('network', 'timed out'); } });
    await expect(runSync(a.d)).rejects.toThrow('timed out');
    for (const outcome of [{ kind: 'noChanges', mediaUsn: 7 }, { kind: 'synced', received: false, sent: 1, mediaUsn: 7 }, { kind: 'synced', received: true, sent: 0, mediaUsn: 7 }] as const) {
      const next = deps(outcome, {}, a.owed());
      expect((await runSync(next.d)).collection).toBe('downloaded');
      expect(next.calls).toEqual(['lock', 'download', 'unlock', 'media 7']);
      expect(next.owed()).toBeNull();
    }
  });

  it('owes nothing more after a full download, only reads the collection again after an upload, and leaves it owed when canceled', async () => {
    const down = deps(full(), {}, 'refresh');
    await runSync(down.d);
    expect([down.calls, down.owed()]).toEqual([['lock', 'download', 'unlock', 'media 7'], null]);
    const up = deps(full({ downloadOk: false }), {}, 'download');
    expect((await runSync(up.d)).collection).toBe('uploaded');
    expect([up.calls, up.owed()]).toEqual([['lock', 'upload', 'refresh', 'unlock', 'media 7'], null]);
    const canceled = deps(full(), { unsentEdits: async () => 1 }, 'refresh');
    await runSync(canceled.d);
    expect(canceled.owed()).toBe('refresh');
  });

  it('downloads without asking when nothing here would be lost', async () => {
    const a = deps(full());
    expect((await runSync(a.d)).collection).toBe('downloaded');
    expect(a.calls).toEqual(['lock', 'download', 'unlock', 'media 7']);
  });

  it('reports each phase as it goes: the collection, then a download or an upload, and the media counts it passes on', async () => {
    const phases = (over: Partial<SyncDeps> = {}) => {
      const seen: string[] = [];
      return { seen, over: { onProgress: (p: SyncProgress) => seen.push(p.phase), ...over } };
    };
    const a = phases();
    await runSync(deps({ kind: 'synced', received: false, sent: 0, mediaUsn: 7 }, a.over).d);
    expect(a.seen).toEqual(['collection']);
    const b = phases();
    await runSync(deps(full(), b.over).d);
    expect(b.seen).toEqual(['collection', 'download']);
    const c = phases({ unsentAnswers: async () => 5 });
    await runSync(deps(full({ downloadOk: false }), c.over).d);
    expect(c.seen).toEqual(['collection', 'upload']);
    // Media reports its own counts through the function it is handed.
    const d = phases({ syncMedia: async (_usn, report) => { report?.({ phase: 'media', done: 1, total: 2 }); return { downloaded: 1, deleted: 0, skipped: [], uploaded: 0 }; } });
    await runSync(deps({ kind: 'noChanges', mediaUsn: 7 }, d.over).d);
    expect(d.seen).toEqual(['collection', 'media']);
  });

  it('uploads without asking when the server has nothing', async () => {
    const a = deps(full({ downloadOk: false }), { unsentAnswers: async () => 5 });
    expect((await runSync(a.d)).collection).toBe('uploaded');
  });

  it('asks when a download would lose answers, and does what was chosen', async () => {
    const asked: unknown[] = [];
    const a = deps(full(), { unsentAnswers: async () => 4, choose: async (q) => { asked.push(q); return 'upload'; } });
    expect((await runSync(a.d)).collection).toBe('uploaded');
    expect(asked).toEqual([{ uploadOk: true, downloadOk: true, unsent: 4, edits: 0, reason: 'schema' }]);
    const b = deps(full(), { unsentAnswers: async () => 4 });
    expect(await runSync(b.d)).toEqual({ collection: 'cancelled', sent: 0 });
    expect(b.calls).toEqual(['lock', 'ask', 'unlock']);
  });

  it('asks when a download would lose notes or card changes made here, even with no answers unsent', async () => {
    const asked: unknown[] = [];
    const a = deps(full(), { unsentEdits: async () => 2, choose: async (q) => { asked.push(q); return null; } });
    expect((await runSync(a.d)).collection).toBe('cancelled');
    expect(asked).toEqual([{ uploadOk: true, downloadOk: true, unsent: 0, edits: 2, reason: 'schema' }]);
    expect(a.calls).not.toContain('download');
  });

  it('asks when the kept collection has deck changes of its own, even with no answers unsent', async () => {
    const a = deps(full({ reason: 'local' }));
    expect((await runSync(a.d)).collection).toBe('cancelled');
    expect(a.calls).toEqual(['lock', 'ask', 'unlock']);
  });

  it('keeps the collection\'s sync when only the media sync fails', async () => {
    const a = deps({ kind: 'noChanges', mediaUsn: 7 }, { syncMedia: async () => { throw new SyncError('network', 'offline'); } });
    expect(await runSync(a.d)).toEqual({ collection: 'unchanged', sent: 0, mediaError: 'offline' });
  });

  it('says what to do about each kind of failure', () => {
    expect(syncErrorText(new SyncError('auth', 'x'))).toMatch(/didn't accept the sign-in. Sign in again in Settings, Anki/);
    // Sync on with no key in the Keychain (a restored iPhone) isn't the server refusing anything.
    expect(syncErrorText(new SyncError('signedOut', 'x'))).toBe("This iPhone isn't signed in to your sync server. Sign in again in Settings, Anki.");
    expect(syncErrorText(new SyncError('network', 'timed out'))).toMatch(/Couldn't reach the server.*timed out/);
  });

  it("cuts a native error down to its cause and says what to do", () => {
    const native = new Error("Calling the 'getValueWithKeyAsync' function has failed\n→ Caused by: User interaction is not allowed.");
    expect(syncErrorText(native)).toBe('Try again in a moment. (User interaction is not allowed)');
  });
});

describe('a one-way sync asked for on purpose', () => {
  it('uploads or downloads without merging or asking, then syncs media', async () => {
    vi.spyOn(collectionSync, 'serverMeta').mockResolvedValue({ empty: false, media_usn: 9 } as never);
    const up = deps({ kind: 'noChanges', mediaUsn: 7 }, { force: 'upload' });
    expect(await runSync(up.d)).toMatchObject({ collection: 'uploaded' });
    expect(up.calls).toEqual(['lock', 'upload', 'unlock', 'media 9']);
    const down = deps({ kind: 'noChanges', mediaUsn: 7 }, { force: 'download' });
    expect(await runSync(down.d)).toMatchObject({ collection: 'downloaded' });
    expect(down.calls).toEqual(['lock', 'download', 'unlock', 'media 9']);
    expect(collectionSync.syncCollection).not.toHaveBeenCalled();
  });

  it('refuses to upload when the phone has no collection', async () => {
    vi.spyOn(collectionSync, 'serverMeta').mockResolvedValue({ empty: false, media_usn: 9 } as never);
    await expect(runSync(deps(null, { force: 'upload' }).d)).rejects.toThrow('no collection on this phone');
  });
});

describe('what a sync says', async () => {
  const { reportText, syncStatusText, syncLine, fullSyncPrompt } = await import('../../../src/anki/sync/runSync');

  it('sums up a sync in a line', () => {
    expect(reportText({ collection: 'synced', sent: 3, media: { downloaded: 1, deleted: 0, skipped: [], uploaded: 0 } }))
      .toBe('Synced. Sent 3 answers. Downloaded 1 image or sound.');
    expect(reportText({ collection: 'unchanged', sent: 0, media: { downloaded: 0, deleted: 0, skipped: [], uploaded: 2 } }))
      .toBe('Already up to date. Sent 2 recordings and images.');
    expect(reportText({ collection: 'unchanged', sent: 0 })).toBe('Already up to date.');
    expect(reportText({ collection: 'synced', sent: 0, mediaError: 'offline' })).toBe("Synced. Images and sounds didn't finish syncing: offline");
  });

  it('says when it last synced, or what went wrong', () => {
    const now = new Date(2026, 10, 11, 12);
    expect(syncStatusText({ lastSyncAt: null, lastError: null }, now)).toBe('Not synced yet.');
    expect(syncStatusText({ lastSyncAt: new Date(2026, 10, 11, 11, 58).toISOString(), lastError: null }, now)).toBe('Synced 2 minutes ago.');
    expect(syncStatusText({ lastSyncAt: new Date(2026, 10, 11, 9).toISOString(), lastError: null }, now)).toBe('Synced 3 hours ago.');
    expect(syncStatusText({ lastSyncAt: new Date(2026, 10, 9, 12).toISOString(), lastError: null }, now)).toBe('Last synced 2 days ago.');
    expect(syncStatusText({ lastSyncAt: null, lastError: "Couldn't reach the server." }, now)).toBe("Couldn't reach the server.");

    // Offline is said calmly, not as a failure, with the answers waiting.
    const failedOffline = { lastSyncAt: null, lastError: "Couldn't reach the server." };
    expect(syncLine(failedOffline, { problem: 'offline', unsent: 12 }, now)).toEqual({ status: "Offline. 12 answers will sync when you're back online.", failed: false });
    expect(syncLine(failedOffline, { problem: 'offline', unsent: 0 }, now)).toEqual({ status: "Offline. Franki will sync when you're back online.", failed: false });
    expect(syncLine(failedOffline, { problem: null, unsent: 1 }, now)).toEqual({ status: "Couldn't reach the server. 1 answer isn't synced yet.", failed: true });
    expect(syncLine({ lastSyncAt: null, lastError: null }, { problem: null, unsent: 0 }, now)).toEqual({ status: 'Not synced yet.', failed: false });
    // A server that doesn't answer while the internet does may need fixing, so it's a warning.
    expect(syncLine(failedOffline, { problem: 'server', unsent: 2 }, now)).toEqual({ status: "Can't reach your server. 2 answers will sync once it answers.", failed: true });
  });

  it('says what a download would lose', () => {
    expect(fullSyncPrompt({ uploadOk: true, downloadOk: true, unsent: 2, edits: 0, reason: 'schema' }).message).toMatch(/loses 2 answers made in Franki that aren't on the server/);
    expect(fullSyncPrompt({ uploadOk: true, downloadOk: true, unsent: 1, edits: 3, reason: 'schema' }).message)
      .toMatch(/loses 1 answer and 3 other changes \(to notes, cards, decks, deck options, note types or settings\) made in Franki/);
    // One that's no note or card: a preset removed.
    expect(fullSyncPrompt({ uploadOk: true, downloadOk: true, unsent: 0, edits: 1, reason: 'schema' }).message)
      .toMatch(/loses 1 other change \(to notes, cards, decks, deck options, note types or settings\) made in Franki that isn't on the server/);
    expect(fullSyncPrompt({ uploadOk: true, downloadOk: true, unsent: 0, edits: 0, reason: 'local' }).message).not.toMatch(/loses/);
  });
});

describe('which failures get a quiet retry', () => {
  it('retries a busy database or a dropped request', () => {
    expect(isRetryable(new Error('Error code 1: database scratch is already in use'))).toBe(true);
    expect(isRetryable(new SyncError('network', 'timed out'))).toBe(true);
    expect(isRetryable(new SyncError('server', 'busy'))).toBe(true);
  });
  it("doesn't retry what trying again can't change", () => {
    for (const kind of ['auth', 'signedOut', 'clock', 'sanity'] as const) expect(isRetryable(new SyncError(kind, 'x'))).toBe(false);
  });
});
