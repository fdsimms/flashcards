import { describe, expect, it } from 'vitest';
import { activeMisses, missReasonsFor, missReminder, withAnswer, withoutLastAnswer, type MissLog } from '../../src/core/misses';
import { omniNote } from '../support/fixtures';

const THAI = missReasonsFor(omniNote());

describe('which notes offer reasons', () => {
  it('gives Thai its own five, and Classifier only on a word that has one', () => {
    expect(THAI.map((r) => r.key)).toEqual(['tone', 'vowel-length', 'similar-letter', 'spelling', 'meaning', 'confused']);
    const keys = (over: Record<string, string>) => missReasonsFor(omniNote(over)).map((r) => r.key);
    expect(keys({ Classifier: 'เล่ม' })).toEqual(['tone', 'vowel-length', 'similar-letter', 'spelling', 'classifier', 'meaning', 'confused']);
    expect(keys({ Classifier: ' ' })).not.toContain('classifier');
    expect(keys({ PartOfSpeech: 'Classifier' })).toContain('classifier');
  });

  it('reminds about a classifier by name', () => {
    const offered = missReasonsFor(omniNote({ Classifier: 'เล่ม' }));
    expect(missReminder(['classifier'], offered)).toBe('Last time: classifier was wrong');
    expect(missReminder(['classifier'], THAI)).toBeNull();
  });

  it('gives German, Russian and Greek gender, stress, ending and meaning', () => {
    for (const language of ['German', 'Russian', 'Greek']) {
      expect(missReasonsFor(omniNote({ Language: language, deck: 'x' })).map((r) => r.key)).toEqual(['gender', 'stress', 'ending', 'meaning', 'confused']);
    }
  });

  it('gives Spanish, French and Polish gender, spelling, ending and meaning', () => {
    // Polish stress is fixed, so a Polish word is missed by its spelling, not its stress.
    for (const language of ['Spanish', 'French', 'Polish']) {
      expect(missReasonsFor(omniNote({ Language: language, deck: 'x' })).map((r) => r.key)).toEqual(['gender', 'spelling', 'ending', 'meaning', 'confused']);
    }
  });

  it('gives Norwegian its word tone as well', () => {
    expect(missReasonsFor(omniNote({ Language: 'Norwegian', deck: 'x' })).map((r) => r.key)).toEqual(['gender', 'spelling', 'ending', 'tone', 'meaning', 'confused']);
  });

  it('gives Japanese reading, pitch accent and meaning', () => {
    expect(missReasonsFor(omniNote({ Language: 'Japanese', deck: 'x' })).map((r) => r.key)).toEqual(['reading', 'pitch', 'meaning', 'confused']);
  });

  it('offers only the mix-up for a language not listed, and nothing for a note that is not Omnilanguage', () => {
    expect(missReasonsFor(omniNote({ Language: 'Italian' })).map((r) => r.key)).toEqual(['confused']);
    const basic = { ...omniNote(), model: 'Basic', fields: { Front: 'a', Back: 'b' } };
    expect(missReasonsFor(basic)).toEqual([]);
  });
});

describe('active misses', () => {
  it('stays until two answers have come after it', () => {
    expect(activeMisses(['tone'])).toEqual(['tone']);
    expect(activeMisses(['tone', undefined])).toEqual(['tone']);
    expect(activeMisses(['tone', undefined, undefined])).toEqual([]);
  });

  it('starts the count over when the reason is chosen again', () => {
    expect(activeMisses(['tone', undefined, 'tone', undefined])).toEqual(['tone']);
  });

  it('is not cleared by a different reason, and lists the latest first', () => {
    expect(activeMisses(['tone', 'spelling'])).toEqual(['spelling', 'tone']);
    expect(activeMisses(['tone', undefined, 'spelling'])).toEqual(['spelling']);
  });

  it('is empty for a card with no answers or no reasons', () => {
    expect(activeMisses([])).toEqual([]);
    expect(activeMisses([undefined, undefined])).toEqual([]);
  });
});

describe('the reminder', () => {
  it('names one reason, or several', () => {
    expect(missReminder(['tone'], THAI)).toBe('Last time: tone was wrong');
    expect(missReminder(['vowel-length', 'tone'], THAI)).toBe('Last time: tone and vowel length were wrong');
    // A mix-up isn't something that was wrong: it keeps its own wording, after the others.
    expect(missReminder(['confused'], THAI)).toBe('Last time: mixed up with another word');
    expect(missReminder(['confused', 'tone'], THAI)).toBe('Last time: tone was wrong, mixed up with another word');
  });

  it('is null with nothing to remind about, or for a reason the language no longer offers', () => {
    expect(missReminder([undefined], THAI)).toBeNull();
    expect(missReminder(['gender'], THAI)).toBeNull();
  });
});

describe('the session log', () => {
  it('adds an answer, and takes the latest back on undo without touching the original', () => {
    const empty: MissLog = new Map();
    const one = withAnswer(empty, 'c1', 'tone');
    const two = withAnswer(one, 'c1', undefined);
    expect(empty.size).toBe(0);
    expect(one.get('c1')).toEqual(['tone']);
    expect(two.get('c1')).toEqual(['tone', undefined]);
    expect(withoutLastAnswer(two, 'c1').get('c1')).toEqual(['tone']);
    expect(two.get('c1')).toEqual(['tone', undefined]);
  });

  it('leaves a card with no answers as it is', () => {
    const log: MissLog = new Map();
    expect(withoutLastAnswer(log, 'c1')).toBe(log);
  });
});
