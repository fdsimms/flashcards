import { describe, expect, it } from 'vitest';
import { answersFromTurns, canAskMore, freeTitle, hasAnswer, questionRequest, saidFromText, saidFromTurns, SAY_QUESTIONS, SAY_SAID_MAX, SAY_TURNS_MAX, type SayTurn } from '../../src/core/cramSay';

const q = (text: string): SayTurn => ({ asker: 'claude', text });
const a = (text: string): SayTurn => ({ asker: 'you', text });

describe('questionRequest', () => {
  it('tidies the topic and turns, drops empty ones and keeps the latest within what the server takes', () => {
    const many = Array.from({ length: SAY_TURNS_MAX + 4 }, (_, i) => (i % 2 ? a(`answer ${i}`) : q(`question ${i}`)));
    const r = questionRequest('th', '  The 5k   race ', [q('  '), ...many]);
    expect(r.topic).toBe('The 5k race');
    expect(r.turns).toHaveLength(SAY_TURNS_MAX);
    expect(r.turns?.[SAY_TURNS_MAX - 1]?.text).toBe(`answer ${SAY_TURNS_MAX + 3}`);
  });
});

describe('the chat', () => {
  it('offers another question until the limit, and only after the last one is answered', () => {
    expect(canAskMore([])).toBe(false);
    expect(canAskMore([q('One?')])).toBe(false);
    expect(canAskMore([q('One?'), a('Yes')])).toBe(true);
    const full = Array.from({ length: SAY_QUESTIONS }, (_, i) => [q(`Q${i}?`), a('Yes')]).flat();
    expect(canAskMore(full)).toBe(false);
  });

  it('needs an answer with something in it before there is anything to turn into lines', () => {
    expect(hasAnswer([q('One?')])).toBe(false);
    expect(hasAnswer([q('One?'), a('   ')])).toBe(false);
    expect(hasAnswer([q('One?'), a('Fine')])).toBe(true);
  });

  it('writes each answer under its question and keeps the newest when it is too long', () => {
    expect(saidFromTurns([q('How did it go?'), a('  Pretty   good '), q('The hill?'), a('Steep')])).toBe('Asked: How did it go? Said: Pretty good\nAsked: The hill? Said: Steep');
    expect(saidFromTurns([a('No question first')])).toBe('No question first');
    const long = saidFromTurns([q('Q?'), a('x'.repeat(SAY_SAID_MAX + 50))]);
    expect(long).toHaveLength(SAY_SAID_MAX);
  });
});

describe('free write', () => {
  it('collapses spaces and stays within what the server takes', () => {
    expect(saidFromText('  Ran   the\n5k ')).toBe('Ran the 5k');
    expect(saidFromText('x'.repeat(SAY_SAID_MAX + 5))).toHaveLength(SAY_SAID_MAX);
  });
});

describe('what a talking point keeps', () => {
  it("keeps a chat's answers alone", () => {
    expect(answersFromTurns([q('How was it?'), a('  Great,  thanks '), q('Who came?'), a('My sister')])).toBe('Great, thanks\nMy sister');
    expect(answersFromTurns([q('How was it?')])).toBe('');
  });
  it('numbers a title the cram already has', () => {
    expect(freeTitle('Race day', ['Other'])).toBe('Race day');
    expect(freeTitle('Race day', ['race DAY', 'Race day 2'])).toBe('Race day 3');
  });
});
