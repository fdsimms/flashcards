import { describe, expect, it } from 'vitest';
import { either, formsAt, modelNouns, nounGroups } from '../../src/tools/nounRules';

const nouns = modelNouns(['nominative', 'genitive'], { kot: ['cat', 'kot kota', 'koty kotów'], dom: ['house', 'dom domu', 'domy domów'] });

describe('the nouns a lesson shows', () => {
  it('have every form by its Forms key', () => {
    expect(nouns.kot).toEqual({ meaning: 'cat', forms: { 'nominative · singular': 'kot', 'genitive · singular': 'kota', 'nominative · plural': 'koty', 'genitive · plural': 'kotów' } });
    expect(() => modelNouns(['nominative', 'genitive'], { kot: ['cat', 'kot', 'koty kotów'] })).toThrow('kot needs 2 forms in each number');
  });

  it("take the one of a rule's choices that is theirs", () => {
    const rule = { id: 'm', name: 'masculine nouns', one: '', rule: '', make: (noun: string) => either(`${noun}a`, `${noun}u`), models: ['kot', 'dom'] };
    const [group] = nounGroups(nouns, { 'genitive · singular': [rule] })['genitive · singular'];
    expect(group.models.map((m) => [m.entry, m.meaning, m.way])).toEqual([['kot', 'cat', 0], ['dom', 'house', 1]]);
  });
});

it('gives each way of making a form once, without the ones a rule has none of', () => {
  expect(either('kota', undefined, 'kotu', 'kota')).toEqual([['kota'], ['kotu']]);
  expect([formsAt({ a: 'x' })('a'), formsAt({ a: 'x' })('b')]).toEqual([['x'], []]);
});
