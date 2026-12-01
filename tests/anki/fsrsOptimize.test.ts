import { describe, expect, it } from 'vitest';
import { askFsrs, FsrsRefused, fsrsProbeUrl, fsrsUrl } from '../../src/anki/fsrsOptimize';

/** A fetch that answers every request with `status` and `body`, and keeps what was sent. */
function server(status: number, body: unknown) {
  const sent: { url: string; init: RequestInit }[] = [];
  const fetcher = (async (url: string, init: RequestInit) => {
    sent.push({ url, init });
    return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
  return { fetcher, sent };
}

describe("asking the server for FSRS Optimize", () => {
  it("goes beside the sync server, signed in with the sync key", async () => {
    expect(fsrsUrl('https://anki.example.org/')).toBe('https://anki.example.org/franki/fsrs');
    expect(fsrsProbeUrl('https://anki.example.org/sync/')).toBe('https://anki.example.org/mcp-health');
    const { fetcher, sent } = server(200, { preset: 'Thai', reviews: 3 });
    expect(await askFsrs(fetcher, 'https://anki.example.org/', 'abc', { action: 'evaluate', deck: 'Thai' })).toEqual({ preset: 'Thai', reviews: 3 });
    expect(sent[0].init.headers).toMatchObject({ Authorization: 'Bearer abc' });
    expect(JSON.parse(sent[0].init.body as string)).toEqual({ action: 'evaluate', deck: 'Thai' });
  });

  it('asks the server to drop new weights and to go back, since only the server writes what it keeps', async () => {
    const { fetcher, sent } = server(200, { preset: 'Thai', decks_sharing_it: ['Thai'] });
    await askFsrs(fetcher, 'https://anki.example.org/', 'abc', { action: 'dismiss', deck: 'Thai', preset_id: 7 });
    await askFsrs(fetcher, 'https://anki.example.org/', 'abc', { action: 'revert', deck: 'Thai', reschedule: true });
    expect(sent.map((s) => JSON.parse(s.init.body as string))).toEqual([
      { action: 'dismiss', deck: 'Thai', preset_id: 7 },
      { action: 'revert', deck: 'Thai', reschedule: true },
    ]);
  });

  it("shows the server's own reason, and says when the server hasn't updated yet", async () => {
    await expect(askFsrs(server(409, { error: 'Optimize again.' }).fetcher, 'https://a.org/', 'k', { action: 'optimize', deck: 'x' })).rejects.toThrow('Optimize again.');
    const old = askFsrs(server(404, 'Not Found').fetcher, 'https://a.org/', 'k', { action: 'optimize', deck: 'x' });
    await expect(old).rejects.toBeInstanceOf(FsrsRefused);
    await expect(old).rejects.toThrow("hasn't updated");
    await expect(askFsrs(server(502, 'Bad Gateway').fetcher, 'https://a.org/', 'k', { action: 'optimize', deck: 'x' })).rejects.toThrow("MCP, which isn't turned on");
    await expect(askFsrs(server(500, 'oops').fetcher, 'https://a.org/', 'k', { action: 'optimize', deck: 'x' })).rejects.toThrow('answered 500');
  });
});
