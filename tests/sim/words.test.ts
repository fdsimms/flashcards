import { describe, expect, it } from 'vitest';
import { COURSES } from '../../src/tools/courses';
import { THAI_WORD_FACTS } from '../../sim/thaiWords';
import { wordFactsFor } from '../../sim/wordList';
import { WORD_FACTS } from '../../sim/words';
import type { Language } from '../../src/reader/api';

describe('the simulated learner’s word table', () => {
  it.each(Object.keys(COURSES) as Language[])('has every word of the %s course, and none it lacks', (language) => {
    const facts = wordFactsFor(language)!;
    const course = new Set(COURSES[language]!.flatMap((u) => u.words.map(([word]) => word)));
    expect([...course].filter((w) => !facts.has(w))).toEqual([]);
    expect([...facts.keys()].filter((w) => !course.has(w))).toEqual([]);
  });

  it('reads a Thai word by the line it is on', () => {
    expect(THAI_WORD_FACTS.get('จาน')).toEqual({ kind: 'noun', english: 'count', category: 'thing', classifier: 'ใบ', cognate: false });
    expect(THAI_WORD_FACTS.get('ซื้อ')).toEqual({ kind: 'verb', transitive: true, category: 'task', cognate: false });
    expect(THAI_WORD_FACTS.get('เปิด')).toEqual({ kind: 'verb', transitive: false, withIt: true, category: 'action', cognate: false });
    expect(THAI_WORD_FACTS.get('แพง')).toEqual({ kind: 'adjective', category: 'quality', cognate: false });
    expect(THAI_WORD_FACTS.get('ขอบคุณ')).toEqual({ kind: 'other', cognate: false });
  });

  it('reads a line as a noun, a verb, an adjective or another word', () => {
    expect(WORD_FACTS.get('woda')).toEqual({ kind: 'noun', gender: 'f', english: 'mass', category: 'food', set: 'drinks', cognate: true });
    expect(WORD_FACTS.get('kupić')).toEqual({ kind: 'verb', aspect: 'perfective', transitive: true, category: 'task', set: 'buy', cognate: false });
    expect(WORD_FACTS.get('duży')).toEqual({ kind: 'adjective', category: 'quality', set: 'size', cognate: false });
    expect(WORD_FACTS.get('że')).toEqual({ kind: 'other', set: 'link', cognate: false });
  });
});
