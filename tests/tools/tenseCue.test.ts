import { describe, expect, it } from 'vitest';
import { tenseCue, tenseLine } from '../../src/tools/tenseCue';

const q = (tense: string, person: string, meaning: string) => ({ tense, person, meaning });

describe('tenseCue', () => {
  it('writes the English to say from the first sense', () => {
    expect(tenseCue('fr', q('perfect', 'il', "to try hard; to strive; to do one's utmost"))).toEqual({
      label: 'French past (passé composé)', who: 'il', whoEnglish: 'he', english: 'He tried hard.',
    });
    expect(tenseCue('fr', q('present', 'il', '1. to spit 2. to cough up (money, informal)'))?.english).toBe('He spits.');
    expect(tenseCue('es', q('perfect', 'yo', 'to flee'))?.english).toBe('I have fled.');
    expect(tenseCue('es', q('imperfect', 'ellos', 'to be tired'))?.english).toBe('They used to be tired.');
    expect(tenseCue('ru', q('past', 'мы', "to do one's best"))?.english).toBe('We did our best.');
  });

  it('leaves the English out where it would read wrong', () => {
    for (const cue of [
      tenseCue('fr', q('subjunctive', 'il', 'to spit')),
      tenseCue('fr', q('present', 'il', 'to suffer from; to pay the price for')),
      tenseCue('fr', q('present', 'il', 'to help each other')),
      tenseCue('fr', q('present', 'il', 'spit')),
    ]) {
      expect(cue).toBeDefined();
      expect(cue?.english).toBeUndefined();
    }
  });

  it('has no cue for a line that is not a person, or a drill with its own prompt', () => {
    expect(tenseCue('pl', q('genitive', 'singular', 'cat'))).toBeUndefined();
    expect(tenseCue('de', { ...q('dative', 'ich', 'man'), prompt: 'mit + der Mann' })).toBeUndefined();
  });

  it('names a question in a line without dots', () => {
    expect(tenseLine('fr', { ...q('perfect', 'il', 'to burst'), entry: 'crever' })).toBe('il + crever');
  });
});
