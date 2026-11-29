import { describe, expect, it } from 'vitest';
import { pastParticiple } from '../../src/tools/englishVerbs';

describe('pastParticiple', () => {
  it('knows the irregular verbs a learner meets', () => {
    for (const [verb, participle] of [['eat', 'eaten'], ['drink', 'drunk'], ['buy', 'bought'], ['sleep', 'slept'], ['pay', 'paid'], ['go', 'gone'], ['do', 'done'], ['take', 'taken'], ['write', 'written'], ['read', 'read']]) {
      expect(pastParticiple(verb)).toBe(participle);
    }
  });
  it('follows the regular rules', () => {
    for (const [verb, participle] of [['wait', 'waited'], ['open', 'opened'], ['order', 'ordered'], ['arrive', 'arrived'], ['study', 'studied'], ['stay', 'stayed'], ['stop', 'stopped'], ['plan', 'planned'], ['book', 'booked'], ['check', 'checked'], ['work', 'worked'], ['park', 'parked'], ['print', 'printed']]) {
      expect(pastParticiple(verb)).toBe(participle);
    }
  });
  it('changes only the first word, and keeps the rest as written', () => {
    expect(pastParticiple('wake up')).toBe('woken up');
    expect(pastParticiple('open it')).toBe('opened it');
    expect(pastParticiple('check in')).toBe('checked in');
    expect(pastParticiple('take a photo')).toBe('taken a photo');
    expect(pastParticiple('Lower the price')).toBe('lowered the price');
    expect(pastParticiple('')).toBe('');
  });
});
