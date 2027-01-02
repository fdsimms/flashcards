import { describe, expect, it } from 'vitest';
import { heardLabel, heardSaid, heardTitle } from '../../../src/reader/picture/aboutYou';
import { eveningOf } from '../../../src/reader/picture/meeting';
import type { Meeting } from '../../../src/reader/picture/strangers';

const PLOY: Meeting = { game: 'meet', language: 'th', name: 'Ploy', spelled: 'พลอย', gender: 'female', face: 'denim', manner: 'shy', home: 'Chiang Mai', work: 'nurse', loves: 'singing', hates: 'spicy', shared: 'hates', drink: 'beer', snacks: ['peanuts'] };
const AGAIN: Meeting = { ...PLOY, work: 'teacher', back: { at: 0, times: 1, wait: 0, was: { work: 'nurse' }, heard: [] } };

describe('what she understood of the learner, in words', () => {
  it('is over what’s known by whom, by name only once the learner has it', () => {
    const over = (m: Meeting, known: 'name'[]) => heardTitle({ ...eveningOf({ lines: [] }, m), known: new Set(known) }, m);
    expect([over(PLOY, []), over(PLOY, ['name'])]).toEqual(['What they know about you', 'What Ploy knows about you']);
    expect([over(AGAIN, []), over(AGAIN, ['name'])]).toEqual(['What she remembers about you', 'What Ploy remembers about you']);
  });

  it('is a label beside each, and a sentence afterwards', () => {
    expect(heardLabel({ about: 'pet', what: 'a horse' })).toBe('Pet: a horse');
    expect(heardSaid({ about: 'pet', what: 'a horse', said: 'You have a horse.' })).toBe('You have a horse.');
  });

  it('is put together here where a server didn’t say it', () => {
    expect(heardSaid({ about: 'name', what: 'Alex' })).toBe('Your name is Alex.');
    expect(heardSaid({ about: 'from', what: 'Boston' })).toBe("You're from Boston.");
    expect(heardSaid({ about: 'food', what: 'noodles' })).toBe('Food: noodles.');
  });
});
