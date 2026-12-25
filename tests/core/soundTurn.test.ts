import { describe, expect, it } from 'vitest';
import { hasSoundTurn, takeSoundTurn } from '../../src/core/soundTurn';

describe('whose turn it is to sound', () => {
  it('is the latest request\'s, so one still waiting for its recording gives way', () => {
    const line = takeSoundTurn();
    expect(hasSoundTurn(line)).toBe(true);
    const word = takeSoundTurn();
    expect(hasSoundTurn(line)).toBe(false);
    expect(hasSoundTurn(word)).toBe(true);
  });

  it('is nobody\'s before a hook has asked', () => {
    expect(hasSoundTurn(-1)).toBe(false);
  });
});
