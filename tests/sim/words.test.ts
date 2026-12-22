import { describe, expect, it } from 'vitest';
import { COURSES } from '../../src/tools/courses';
import { WORD_FACTS } from '../../sim/words';

describe('the simulated learner’s word table', () => {
  it('has every word of the Polish course, and none it lacks', () => {
    const course = new Set(COURSES.pl!.flatMap((u) => u.words.map(([word]) => word)));
    expect([...course].filter((w) => !WORD_FACTS.has(w))).toEqual([]);
    expect([...WORD_FACTS.keys()].filter((w) => !course.has(w))).toEqual([]);
  });

  it('reads a line as a noun, a verb, an adjective or another word', () => {
    expect(WORD_FACTS.get('woda')).toEqual({ kind: 'noun', gender: 'f', english: 'mass', category: 'food', set: 'drinks', cognate: true });
    expect(WORD_FACTS.get('kupić')).toEqual({ kind: 'verb', aspect: 'perfective', transitive: true, category: 'task', set: 'buy', cognate: false });
    expect(WORD_FACTS.get('duży')).toEqual({ kind: 'adjective', category: 'quality', set: 'size', cognate: false });
    expect(WORD_FACTS.get('że')).toEqual({ kind: 'other', set: 'link', cognate: false });
  });
});
