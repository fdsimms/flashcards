import { describe, expect, it } from 'vitest';
import { deckPresetOf } from '../../src/core/deckPreset';
import type { DeckParams } from '../../src/core/types';

const p = (presetId: number | undefined, extra: Partial<DeckParams> = {}): DeckParams =>
  ({ weights: [], desiredRetention: 0.9, maxInterval: 36500, presetId, ...extra });

describe("a deck's Anki preset", () => {
  const params = new Map([
    ['Languages', p(1)],
    ['Languages::Thai', p(1)],
    ['Languages::Polish', p(2)],
    ['Practice', p(undefined, { filtered: { reschedule: true } })],
  ]);

  it("reads the deck's own preset, a subdeck's own included", () => {
    expect(deckPresetOf('Languages', params)).toEqual({ presetId: 1 });
    expect(deckPresetOf('Languages::Polish', params)).toEqual({ presetId: 2 });
  });

  it("uses the nearest parent's preset for a deck with none of its own", () => {
    expect(deckPresetOf('Languages::Polish::Verbs', params)).toEqual({ presetId: 2 });
  });

  it('has none for a filtered deck or a deck Anki does not have', () => {
    expect(deckPresetOf('Practice', params)).toBeUndefined();
    expect(deckPresetOf('Elsewhere', params)).toBeUndefined();
  });
});
