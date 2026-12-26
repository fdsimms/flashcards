import { describe, expect, it } from 'vitest';
import { doerOf, reflexiveFor } from '../../src/tools/reflexive';

describe("a reflexive verb's pronoun", () => {
  it('follows who the sentence is about', () => {
    expect(['I want to {}.', "I'm going to {}.", 'You should {}.', 'Could you {}?', 'Shall we {}?', 'He used to {}.'].map(doerOf)).toEqual(['I', 'I', 'you', 'you', 'we', undefined]);
  });

  it('goes on the end of a Spanish infinitive', () => {
    expect(reflexiveFor('es', 'levantarse', 'I want to {}.')).toBe('levantarme');
    expect(reflexiveFor('es', 'vestirse', 'You should {}.')).toBe('vestirte');
    expect(reflexiveFor('es', 'reírse', 'Shall we {}?')).toBe('reírnos');
    expect(reflexiveFor('es', 'quejarse de', 'I might {}.')).toBe('quejarme de');
    expect(reflexiveFor('es', 'comer', 'I want to {}.')).toBe('comer');
  });

  it('comes before a French or a German one, and after a Norwegian one', () => {
    expect(reflexiveFor('fr', 'se lever', 'I want to {}.')).toBe('me lever');
    expect(reflexiveFor('fr', "s'habiller", 'You should {}.')).toBe("t'habiller");
    expect(reflexiveFor('fr', "s'habiller", 'Shall we {}?')).toBe('nous habiller');
    expect(reflexiveFor('de', 'sich waschen', 'I need to {}.')).toBe('mich waschen');
    expect(reflexiveFor('de', 'sich merken', 'I need to {}.')).toBe('mir merken');
    expect(reflexiveFor('de', 'sich die Zähne putzen', 'You should {}.')).toBe('dir die Zähne putzen');
    expect(reflexiveFor('de', 'sich Sorgen machen', 'I want to {}.')).toBe('mir Sorgen machen');
    expect(reflexiveFor('nb', 'skynde seg', 'I need to {}.')).toBe('skynde meg');
  });

  it('stays as written where it never changes, or nobody in particular does it', () => {
    expect(reflexiveFor('pl', 'uczyć się', 'I want to {}.')).toBe('uczyć się');
    expect(reflexiveFor('es', 'levantarse', 'He would {}.')).toBe('levantarse');
  });
});
