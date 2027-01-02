import { describe, expect, it } from 'vitest';
import { withGuesses } from '../../src/core/misheard';
import { compareTyped } from '../../src/core/typedCompare';

const guesses = (parts: { text: string; guess?: true }[]) => parts.filter((p) => p.guess).map((p) => p.text);
const mistakes = (parts: { text: string; kind: string; guess?: true }[]) => parts.filter((p) => p.kind !== 'same' && !p.guess).map((p) => p.text);

describe('withGuesses', () => {
  it('tells a misheard word apart from a mistake in the same line', () => {
    const c = withGuesses(compareTyped('อ๋อ ผมไม่เข้าใจครับ คิดว่าคุณทำอาหารครับ', 'อ๋อ กรไม่เข้าใจครับ คิดคุณทำอาหารครับ'), [{ wrote: 'กร', said: 'ผม' }]);
    expect(guesses(c.typed)).toEqual(['กร']);
    expect(guesses(c.expected)).toEqual(['ผม']);
    expect(mistakes(c.expected)).toEqual(['ว่า']);
  });

  it('marks the whole word, though only some of its letters differ', () => {
    const c = withGuesses(compareTyped('คุณชอบปลาย่างไหมครับ', 'คุณชอบปลาว่างไหมครับ'), [{ wrote: 'ว่าง', said: 'ย่าง' }]);
    expect(guesses(c.typed)).toEqual(['ว่าง']);
    expect(guesses(c.expected)).toEqual(['ย่าง']);
    expect(mistakes([...c.typed, ...c.expected])).toEqual([]);
  });

  it('marks a word left out because nobody could tell what it was', () => {
    const c = withGuesses(compareTyped('คุณชอบปลาไหมครับ', 'เพ็ญคลับคุณชอบปลาไหมครับ'), [{ wrote: 'เพ็ญคลับ', said: '' }]);
    expect(guesses(c.typed)).toEqual(['เพ็ญคลับ']);
    expect(guesses(c.expected)).toEqual([]);
  });

  it('cuts one stretch that holds a misheard word and a mistake', () => {
    const c = withGuesses({ ...compareTyped('b', 'a'), typed: [{ text: 'กรไป', kind: 'extra' }], expected: [{ text: 'ผมมา', kind: 'missing' }] }, [{ wrote: 'กร', said: 'ผม' }]);
    expect(c.typed).toEqual([{ text: 'กร', kind: 'extra', guess: true }, { text: 'ไป', kind: 'extra' }]);
    expect(c.expected).toEqual([{ text: 'ผม', kind: 'missing', guess: true }, { text: 'มา', kind: 'missing' }]);
  });

  it('goes past a place where the same word was right, and takes each place once', () => {
    const c = withGuesses({ ...compareTyped('b', 'a'), typed: [{ text: 'ว่าง', kind: 'same' }, { text: 'ว่าง', kind: 'extra' }, { text: ' ', kind: 'same' }, { text: 'ว่าง', kind: 'extra' }] }, [{ wrote: 'ว่าง', said: '' }, { wrote: 'ว่าง', said: '' }]);
    expect(c.typed.map((p) => !!p.guess)).toEqual([false, true, false, true]);
  });

  it('leaves a line alone with no misheard word, or one it can\'t find', () => {
    const c = compareTyped('hola', 'ola');
    expect(withGuesses(c, undefined)).toBe(c);
    expect(withGuesses(c, [{ wrote: 'adiós', said: 'hola' }]).typed).toEqual(c.typed);
  });
});
