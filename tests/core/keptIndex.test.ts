import { describe, expect, it } from 'vitest';
import { keptFor, lookalikesOf, lookalikesSteps, readForReview, sameList, soundAlikesIn, wantedLinesOf } from '../../src/core/keptIndex';
import { lookalikeIndex } from '../../src/core/lookalikes';
import { atOnce } from '../../src/core/slices';
import { soundAlikeIndex } from '../../src/core/soundAlikes';
import { wantedLines } from '../../src/core/synonyms';
import type { Note } from '../../src/core/types';
import { omniNote } from '../support/fixtures';

const es = (id: string, Entry: string, Meaning: string, Pronunciation = ''): Note => ({ ...omniNote({ Entry, Meaning, Language: 'spanish', Transliteration: '', Pronunciation, GenerateReverse: 'y' }), id });
const words = [es('a', 'esperar', 'to wait', '/espeˈɾaɾ/'), es('b', 'aguardar', 'to wait'), es('c', 'espero', 'I wait'), es('d', 'haz', 'do', '/as/'), es('e', 'has', 'have', '/as/')];
const drill = (id: string): Note => ({ id, deck: 'Languages::Skills', model: 'Basic', fields: { Front: id, Back: '' }, tags: ['skill'] });

describe('keptFor', () => {
  it('builds once for the notes it reads, and again only when one of them changes', () => {
    let built = 0;
    const kept = keptFor((n) => n.model === 'Omnilanguage', function* (read) { built++; yield; return read.map((n) => n.id); });
    const first = atOnce(kept([...words, drill('x')]));
    // A skill card released or added isn't a word.
    expect(atOnce(kept([drill('y'), ...words, { ...drill('x'), tags: [] }]))).toBe(first);
    expect(built).toBe(1);
    // An edited word is a new object, a deleted one is gone.
    const edited = words.map((n) => (n.id === 'c' ? { ...n } : n));
    expect(atOnce(kept(edited))).toEqual(first);
    expect(built).toBe(2);
    expect(atOnce(kept(words.slice(1)))).toEqual(['b', 'c', 'd', 'e']);
    expect(built).toBe(3);
  });

  it('keeps nothing from a build that was stopped', () => {
    const kept = keptFor(() => true, function* (read) { yield; return read.length; });
    kept(words).next();
    expect(atOnce(kept(words.slice(1)))).toBe(4);
    expect(atOnce(kept(words))).toBe(5);
  });
});

describe('the kept indexes', () => {
  const all = [...words, drill('x')];

  it('say what the ones worked out from scratch do', () => {
    expect(lookalikesOf(all)).toEqual(lookalikeIndex(all));
    expect(wantedLinesOf(all)).toEqual(wantedLines(all));
    expect(soundAlikesIn(all)).toEqual(soundAlikeIndex(all));
    // Each has something in it, or the three lines above would say nothing.
    expect([lookalikesOf(all).size, wantedLinesOf(all).size, soundAlikesIn(all).size].every((n) => n > 0)).toBe(true);
  });

  it('are the same objects until a word changes, and follow it when it does', () => {
    const before = [lookalikesOf(all), wantedLinesOf(all), soundAlikesIn(all)];
    expect([lookalikesOf([...all, drill('y')]), wantedLinesOf([...all, drill('y')]), soundAlikesIn([...all, drill('y')])].every((x, i) => x === before[i])).toBe(true);
    const edited = all.map((n) => (n.id === 'b' ? es('b', 'aguantar', 'to put up with') : n.id === 'e' ? es('e', 'ha', 'has', '/a/') : n));
    expect(wantedLinesOf(edited)).toEqual(wantedLines(edited));
    expect(wantedLinesOf(edited).size).toBe(0);
    expect(soundAlikesIn(edited).size).toBe(0);
    expect(lookalikesOf(edited)).toEqual(lookalikeIndex(edited));
  });

  it('are ready once read ahead of a review', () => {
    const notes = words.map((n) => ({ ...n }));
    atOnce(readForReview(notes));
    const wanted = wantedLinesOf(notes);
    expect(wantedLinesOf([...notes])).toBe(wanted);
    expect(atOnce(lookalikesSteps(notes))).toEqual(lookalikeIndex(notes));
  });
});

describe('sameList', () => {
  it('goes by the things themselves and their order', () => {
    const [a, b] = words;
    expect(sameList([a, b], [a, b])).toBe(true);
    expect(sameList([a, b], [b, a])).toBe(false);
    expect(sameList([a], [a, b])).toBe(false);
    expect(sameList([a], [{ ...a }])).toBe(false);
  });
});
