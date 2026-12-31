import { describe, expect, it } from 'vitest';
import { askAbout, askHowToSay, EXAMPLE_WORD } from '../../src/reader/askWord';
import { LANGUAGE_ORDER } from '../../src/reader/languages';
import { THING_IDS } from '../../src/reader/picture/things';

describe('asking for a word', () => {
  it('asks what a thing is called, in every language a picture comes in', () => {
    const questions = LANGUAGE_ORDER.map((l) => askAbout(l, 'basket', 'khrap'));
    expect(new Set(questions.map((q) => q.question)).size).toBe(LANGUAGE_ORDER.length);
    for (const q of questions) expect(q.ask).toBe('Ask what this is called');
  });

  it("ends a Thai question the learner's way", () => {
    expect(askAbout('th', 'cat', 'khrap').question).toBe('อันนี้ภาษาไทยเรียกว่าอะไรครับ');
    expect(askAbout('th', 'cat', 'kha').question).toBe('อันนี้ภาษาไทยเรียกว่าอะไรคะ');
    expect(askHowToSay('th', EXAMPLE_WORD, 'kha')).toBe('“chopsticks” ภาษาไทยพูดว่าอะไรคะ');
    expect(askHowToSay('es', EXAMPLE_WORD, 'kha')).toBe('¿Cómo se dice «chopsticks» en español?');
  });

  it('asks about a person with the English word, and never as a thing', () => {
    expect(askAbout('de', 'woman', 'khrap')).toEqual({ ask: 'Ask how to say “woman”', question: 'Wie sagt man „woman“ auf Deutsch?' });
    for (const l of LANGUAGE_ORDER) expect(askAbout(l, 'man', 'khrap').question).not.toBe(askAbout(l, 'cat', 'khrap').question);
  });

  it('never gives an English answer away to someone learning English', () => {
    expect(askHowToSay('en', EXAMPLE_WORD, 'khrap')).toBeNull();
    for (const id of THING_IDS) expect(Object.values(askAbout('en', id, 'khrap')).join(' ')).not.toMatch(new RegExp(`\\b${id}\\b`));
  });
});
