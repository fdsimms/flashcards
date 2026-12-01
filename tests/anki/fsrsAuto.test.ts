import { describe, expect, it } from 'vitest';
import { FSRS_AUTO_KEY, fsrsAutoFromConfig } from '../../src/anki/fsrsAuto';
import { utf8Encode } from '../../src/anki/protobuf';

describe("the server's monthly FSRS check, as the collection keeps it", () => {
  const last = { previous: [0.4], params: [0.5], at: 1_800_000_000 };

  it('is read from the config value the server writes, as text or as the bytes SQLite gives', () => {
    // AUTO_KEY in server/mcp/franki_mcp/fsrs.py.
    expect(FSRS_AUTO_KEY).toBe('frankiFsrsOptimize');
    const json = JSON.stringify({ 1794408857989: { last } });
    expect(fsrsAutoFromConfig(json).get(1794408857989)).toEqual({ last });
    expect(fsrsAutoFromConfig(utf8Encode(json)).get(1794408857989)).toEqual({ last });
  });

  it('is empty for a collection the server never wrote it to', () => {
    expect(fsrsAutoFromConfig(null).size).toBe(0);
    expect(fsrsAutoFromConfig(undefined).size).toBe(0);
  });
});
