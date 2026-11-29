import { describe, expect, it } from 'vitest';
import { deleteUnusedMedia } from '../../src/anki/mediaCheckService';
import { PENDING_DELETION, type MediaState } from '../../src/anki/sync/mediaSync';

function state(recorded: Record<string, string>, pending: Record<string, string>) {
  const r = new Map(Object.entries(recorded));
  const p = new Map(Object.entries(pending));
  const s: MediaState = {
    lastUsn: async () => 0, setLastUsn: async () => {},
    recorded: async (n) => r.get(n), record: async (n, v) => { if (v) r.set(n, v); else r.delete(n); },
    pending: async () => new Map(p), setPending: async (n, v) => { if (v) p.set(n, v); else p.delete(n); },
  };
  return { s, p };
}

describe('deleting unused media', () => {
  it("removes each file, and sends a deletion only for one the server has", async () => {
    const removed: string[] = [];
    const { s, p } = state({ 'synced.png': 'abc' }, { 'never-sent.mp3': 'def' });
    expect(await deleteUnusedMedia(['synced.png', 'never-sent.mp3', 'local.jpg'], { remove: (n) => removed.push(n) }, s)).toBe(3);
    expect(removed).toEqual(['synced.png', 'never-sent.mp3', 'local.jpg']);
    expect(Object.fromEntries(p)).toEqual({ 'synced.png': PENDING_DELETION });
  });
});
