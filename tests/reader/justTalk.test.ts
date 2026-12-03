import { describe, expect, it } from 'vitest';
import { LANGUAGE_ORDER } from '../../src/reader/languages';
import { EMPTY_MEMORY, FRIENDS, forget, forgetAll, friendRoles, friendScene, MEMORY_LINE_MAX, MEMORY_MAX, memorySent, parseMemory, rememberedFor, withRemembered, type Memory } from '../../src/reader/justTalk';

describe('friends', () => {
  it('has one for every language Situations plays', () => {
    for (const l of LANGUAGE_ORDER) expect(FRIENDS[l].name).toBeTruthy();
  });

  it('sends its own name and gender as the roles, so the server never picks one', () => {
    expect(friendRoles('pl')).toEqual({ you: 'a friend', them: 'a friend', name: 'Kasia', gender: 'female' });
    expect(friendScene('pl')).toBe('Catching up with Kasia');
  });
});

describe('memory', () => {
  it('adds what a call said to remember, newest first, none twice, none too long', () => {
    let m = withRemembered(EMPTY_MEMORY, 'pl', ['You run.'], 1);
    m = withRemembered(m, 'pl', [' You  went to  Kraków. ', 'you run.', 'x'.repeat(MEMORY_LINE_MAX + 1), ''], 2);
    expect(rememberedFor(m, 'pl').map((n) => n.text)).toEqual(['You went to Kraków.', 'You run.']);
    expect(memorySent(m, 'pl')).toEqual(['You went to Kraków.', 'You run.']);
  });

  it('keeps each language apart and at most MEMORY_MAX of each, dropping the oldest', () => {
    let m = withRemembered(EMPTY_MEMORY, 'th', ['You like mango.'], 0);
    for (let i = 1; i <= MEMORY_MAX + 2; i++) m = withRemembered(m, 'pl', [`Fact ${i}.`], i);
    const pl = rememberedFor(m, 'pl');
    expect(pl).toHaveLength(MEMORY_MAX);
    expect(pl[0].text).toBe(`Fact ${MEMORY_MAX + 2}.`);
    expect(pl.some((n) => n.text === 'Fact 1.')).toBe(false);
    expect(memorySent(m, 'th')).toEqual(['You like mango.']);
  });

  it('sends and adds nothing while off', () => {
    const m: Memory = { on: false, notes: [{ language: 'pl', text: 'You run.', at: 1 }] };
    expect(memorySent(m, 'pl')).toEqual([]);
    expect(withRemembered(m, 'pl', ['You swim.'], 2)).toBe(m);
  });

  it('forgets one thing, one language, or everything', () => {
    let m = withRemembered(EMPTY_MEMORY, 'pl', ['You run.', 'You swim.'], 1);
    m = withRemembered(m, 'th', ['You like mango.'], 1);
    expect(rememberedFor(forget(m, 'pl', 'you  run.'), 'pl').map((n) => n.text)).toEqual(['You swim.']);
    expect(forgetAll(m, 'pl').notes.map((n) => n.language)).toEqual(['th']);
    expect(forgetAll(m).notes).toEqual([]);
    expect(forgetAll(m).on).toBe(true);
  });

  it('reads back what it saved and leaves out anything unreadable', () => {
    const m = withRemembered({ on: false, notes: [] }, 'pl', ['x'], 1);
    expect(parseMemory(JSON.parse(JSON.stringify(m)))).toEqual(m);
    expect(parseMemory(null)).toEqual(EMPTY_MEMORY);
    expect(parseMemory({ notes: [{ language: 'pl', text: ' ', at: 1 }, { text: 'no language', at: 1 }, 'x'] })).toEqual(EMPTY_MEMORY);
  });
});
