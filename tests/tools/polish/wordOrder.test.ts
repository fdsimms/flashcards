import { describe, expect, it } from 'vitest';
import { polishOrder } from '../../../src/tools/polish/wordOrder';
import { frameView, type FrameFiller } from '../../../src/tools/frames';

const said = (before: string, slot: string, after = '') => {
  const parts = polishOrder({ before, slot, after });
  return `${parts.before}${parts.slot}${parts.after}`;
};

describe('where Polish puts się', () => {
  it('goes before the verb when something is said before it', () => {
    expect(said('Chcę ', 'uczyć się')).toBe('Chcę się uczyć');
    expect(said('On będzie ', 'uczyć się')).toBe('On będzie się uczyć');
    expect(said('On już ', 'nauczył się')).toBe('On już się nauczył');
    expect(said('Czy pan ', 'uczy się', '?')).toBe('Czy pan się uczy?');
    expect(said('Ponieważ muszę ', 'uczyć się', ', zostaję w domu')).toBe('Ponieważ muszę się uczyć, zostaję w domu');
    expect(said('Muszę ', 'przypomnieć sobie')).toBe('Muszę sobie przypomnieć');
  });
  it('leaves what else the verb is said with after it', () => {
    expect(said('Chcę ', 'uczyć się polskiego')).toBe('Chcę się uczyć polskiego');
  });
  it('goes before nie, which stays with the verb', () => {
    expect(said('Proszę nie ', 'bać się')).toBe('Proszę się nie bać');
  });
  it('stays after a verb that opens the sentence, and in a command', () => {
    expect(said('', 'ucz się', ', proszę')).toBe('ucz się, proszę');
    expect(said('Nie ', 'bój się', '!')).toBe('Nie bój się!');
  });
  it('stays where words come after it', () => {
    expect(said('On ', 'uczył się', ' cały dzień')).toBe('On uczył się cały dzień');
  });
  it('leaves any other verb as it is', () => {
    expect(said('Chcę ', 'czytać')).toBe('Chcę czytać');
  });
  it("is put right in a frame's sentence", () => {
    const filler: FrameFiller = { id: 'u', text: 'uczyć się', meaning: 'to study', categories: ['action'], forms: {} };
    expect(frameView('pl', { frame: 'want-to', filler })!.text).toBe('Chcę się uczyć');
  });
});
