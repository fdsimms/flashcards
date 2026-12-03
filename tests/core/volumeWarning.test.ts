import { describe, expect, it } from 'vitest';
import { DEFAULT_WARN_ABOVE, parseWarnAbove, tooLoud, volumeMoved, volumeText, WARN_ABOVE_CHOICES } from '../../src/core/volumeWarning';

const speaker = (volume: number) => ({ volume, speaker: true });

describe('tooLoud', () => {
  it('warns above the level through the speaker', () => {
    expect(tooLoud({ warnAbove: 0.5, output: speaker(0.8125), closed: false })).toBe(true);
    expect(tooLoud({ warnAbove: 0.5, output: speaker(0.5625), closed: false })).toBe(true);
  });

  it("doesn't warn at or under the level", () => {
    expect(tooLoud({ warnAbove: 0.5, output: speaker(0.5), closed: false })).toBe(false);
    expect(tooLoud({ warnAbove: 0.5, output: speaker(0.5000001), closed: false })).toBe(false);
    expect(tooLoud({ warnAbove: 0.5, output: speaker(0.25), closed: false })).toBe(false);
  });

  it("doesn't warn with headphones or a Bluetooth speaker, which aren't the iPhone's speaker", () => {
    expect(tooLoud({ warnAbove: 0.5, output: { volume: 1, speaker: false }, closed: false })).toBe(false);
  });

  it("doesn't warn when it's off, closed, or the volume can't be read", () => {
    expect(tooLoud({ warnAbove: null, output: speaker(1), closed: false })).toBe(false);
    expect(tooLoud({ warnAbove: 0.5, output: speaker(1), closed: true })).toBe(false);
    expect(tooLoud({ warnAbove: 0.5, output: null, closed: false })).toBe(false);
  });
});

describe('volumeText', () => {
  it('says the volume as a whole percent', () => {
    expect(volumeText(0.8125)).toBe('Volume is at 81%');
    expect(volumeText(1)).toBe('Volume is at 100%');
  });
});

describe('parseWarnAbove', () => {
  it('keeps a saved choice, Off included, and reads anything else as the default', () => {
    for (const c of WARN_ABOVE_CHOICES) expect(parseWarnAbove(c.value)).toBe(c.value);
    expect(parseWarnAbove(undefined)).toBe(DEFAULT_WARN_ABOVE);
    expect(parseWarnAbove(0.6)).toBe(DEFAULT_WARN_ABOVE);
    expect(parseWarnAbove('0.5')).toBe(DEFAULT_WARN_ABOVE);
  });
});

describe('volumeMoved', () => {
  it('is true for a change of a step and false for the same reading again', () => {
    expect(volumeMoved(0.5625, 0.625)).toBe(true);
    expect(volumeMoved(0.625, 0.5625)).toBe(true);
    expect(volumeMoved(0.5625, 0.5625)).toBe(false);
    expect(volumeMoved(0.5625, 0.5625004)).toBe(false);
  });
});
