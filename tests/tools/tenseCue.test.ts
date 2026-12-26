import { describe, expect, it } from 'vitest';
import { cueWho, tenseCue, tenseLine } from '../../src/tools/tenseCue';

const q = (tense: string, person: string, meaning: string, entry = '', answers: string[] = ['x']) => ({ tense, person, meaning, entry, answers });

describe('tenseCue', () => {
  it('writes the English to say from the first sense', () => {
    expect(tenseCue('fr', q('perfect', 'il', "to try hard; to strive; to do one's utmost", 'peiner', ['il a peiné']))).toEqual({
      label: 'French past (passé composé)', before: 'il', who: 'il', whoEnglish: 'he', english: 'He tried hard.', note: 'Type a form of avoir or être and the verb.',
    });
    expect(tenseCue('fr', q('present', 'il', '1. to spit 2. to cough up (money, informal)'))?.english).toBe('He spits.');
    expect(tenseCue('es', q('perfect', 'yo', 'to flee'))?.english).toBe('I have fled.');
    expect(tenseCue('es', q('imperfect', 'ellos', 'to be tired'))?.english).toBe('They used to be tired.');
    expect(tenseCue('ru', q('past', 'мы', "to do one's best"))?.english).toBe('We did our best.');
    expect(tenseCue('de', q('subjunctive II', 'er', 'to go'))).toMatchObject({ label: 'German subjunctive II', english: 'He would go.' });
  });

  it('puts a subjunctive after a verb of wanting, with its que or να before the blank', () => {
    expect(tenseCue('es', q('present subjunctive', 'él', 'to speak'))).toMatchObject({ before: 'que él', english: 'They want him to speak.' });
    expect(tenseCue('fr', q('subjunctive', 'il', 'to spit'))).toMatchObject({ before: "qu'il", english: 'They want him to spit.' });
    expect(tenseCue('fr', q('subjunctive', 'nous', "to do one's best"))).toMatchObject({ before: 'que nous', english: 'They want us to do our best.' });
    expect(tenseCue('el', q('subjunctive', 'εγώ', 'to write', 'γράφω', ['να γράψω']))).toMatchObject({ label: 'Greek verbs after να', before: 'εγώ να' });
    expect(tenseCue('el', q('future', 'εγώ', 'to write', 'γράφω', ['θα γράψω']))).toMatchObject({ label: 'Greek future with θα', before: 'εγώ θα', english: 'I will write.' });
  });

  it('asks a command with no person before the blank', () => {
    const cue = tenseCue('es', q('imperative', 'tú', 'to speak'))!;
    expect(cue).toEqual({ label: 'Spanish command', who: 'tú', whoEnglish: 'said to one person', english: 'Speak!' });
    expect(cueWho(cue)).toBe('said to one person');
  });

  it("names a Japanese form as its lesson does and says it in English", () => {
    const eat = (tense: string, person: string) => tenseCue('ja', q(tense, person, 'to eat', '食べる'));
    expect(eat('polite', 'past negative')).toEqual({ label: 'Japanese polite past negative', english: "I didn't eat." });
    expect(eat('polite', 'present')?.english).toBe('I eat.');
    expect(eat('past', 'plain')?.english).toBe('I ate.');
    expect(eat('negative', 'plain')?.english).toBe("I don't eat.");
    expect(eat('desire', 'plain')?.english).toBe('I want to eat.');
    expect(eat('desire', 'negative')?.english).toBe("I don't want to eat.");
    expect(eat('volitional', 'plain')?.english).toBe("Let's eat.");
    expect(eat('conditional', 'たら')).toEqual({ label: 'Japanese "if" form with たら', english: 'If I eat…' });
    expect(eat('te-form', 'plain')).toEqual({ label: 'Japanese て form' });
    expect(tenseCue('ja', q('negative', 'plain', 'to be late', '遅れる'))?.english).toBe('I am not late.');
  });

  it("says who is speaking only where the English doesn't", () => {
    expect(cueWho(tenseCue('pl', q('past', 'ja (m)', 'to write'))!)).toBe('I, a man');
    expect(tenseCue('pl', q('past', 'ja (m)', 'to write'))).toMatchObject({ before: 'ja', english: 'I wrote.' });
    expect(cueWho(tenseCue('pl', q('past', 'one', 'to write'))!)).toBe('they, no men');
    expect(cueWho(tenseCue('fr', q('present', 'vous', 'to spit'))!)).toBeUndefined();
    expect(cueWho(tenseCue('fr', q('present', 'il', 'spit'))!)).toBe('he');
  });

  it('leaves the English out where it would read wrong', () => {
    for (const cue of [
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
    expect(tenseLine('fr', q('perfect', 'il', 'to burst', 'crever'))).toBe('il + crever');
    expect(tenseLine('el', q('future', 'εγώ', 'to regret', 'μετανιώνω'))).toBe('εγώ θα + μετανιώνω');
    expect(tenseLine('es', q('imperative', 'tú', 'to speak', 'hablar'))).toBe('hablar, command');
    expect(tenseLine('ja', q('desire', 'plain', 'to eat', '食べる'))).toBe('食べる, "want to" form (たい)');
  });
});
