import { describe, expect, it } from 'vitest';
import type { Language } from '../../../src/reader/api';
import { FRIENDS } from '../../../src/reader/justTalk';
import { waysToSay } from '../../../src/reader/picture/barLines';
import { eveningOf, type Evening } from '../../../src/reader/picture/meeting';
import { saysNew, stillSo } from '../../../src/reader/picture/regularLines';
import { CHANGING, FACTS, makeStranger, type Fact, type Meeting } from '../../../src/reader/picture/strangers';

const LANGUAGES = Object.keys(FRIENDS) as Language[];
const PLOY: Meeting = {
  game: 'meet', language: 'th', name: 'Ploy', spelled: 'พลอย', gender: 'female', face: 'denim', manner: 'shy', home: 'Chiang Mai', work: 'teacher', loves: 'dogs', hates: 'shrimp', shared: 'loves', drink: 'beer', snacks: [],
  back: { at: 0, times: 1, wait: 0, was: { work: 'nurse' }, heard: [] },
};
const first = (m: Meeting): Evening => eveningOf({ lines: [] }, m), friend = (m: Meeting): Evening => ({ ...first(m), here: true, known: new Set<Fact>(['name']) });
const lines = (m: Meeting, fact: Fact, now: Evening) => waysToSay(m, fact, now, 'khrap');

describe('someone met before', () => {
  it('is asked whether it’s still so, with what it is left out, or for it again', () => {
    expect(lines(PLOY, 'work', first(PLOY))).toEqual({ lines: [{ line: 'ยังเป็น…อยู่ไหมครับ', english: 'Are you still…?' }, { line: 'ขอโทษครับ ทำงานอะไรนะครับ', english: 'Sorry, what do you do again?' }] });
    expect(waysToSay(PLOY, 'name', first(PLOY), 'kha').lines[0]!.line).toBe('คุณ…ใช่ไหมคะ');
  });

  it('is asked the way someone their age is', () => {
    const older: Meeting = { ...PLOY, language: 'pl', name: 'Ewa', spelled: 'Ewa', face: 'plum' };
    expect(lines(older, 'work', first(older)).lines[0]!.line).toBe('Nadal jest pani…?');
    const younger: Meeting = { ...older, face: 'mint' };
    expect(lines(younger, 'work', first(younger)).lines[0]!.line).toBe('Nadal jesteś…?');
  });

  it('is told about to the friend: how it is now, and that it isn’t as it was', () => {
    expect(lines(PLOY, 'work', friend(PLOY))).toEqual({
      lines: [{ line: 'ตอนนี้พลอยเป็น…แล้วครับ', english: 'Ploy is … now.' }, { line: 'พลอยไม่ได้เป็น…แล้วครับ', english: "Ploy isn't … anymore." }],
      ask: { line: 'ขอโทษครับ ทำงานอะไรนะครับ', english: 'Sorry, what do you do again?' },
    });
    // Her name isn't given away.
    expect(lines(PLOY, 'work', { ...friend(PLOY), known: new Set() }).lines[0]).toEqual({ line: 'ตอนนี้เขาเป็น…แล้วครับ', english: 'She is … now.' });
  });

  it('goes by how many there are of what it was, and of what it is now', () => {
    const paula: Meeting = { ...PLOY, language: 'es', name: 'Paula', spelled: 'Paula', loves: 'dogs', back: { ...PLOY.back!, was: { loves: 'singing' } } };
    expect(lines(paula, 'loves', first(paula)).lines[0]!.line).toBe('¿Todavía te gusta…?');
    expect(lines(paula, 'loves', friend(paula)).lines.map((l) => l.line)).toEqual(['Ahora a Paula le gustan…', 'A Paula ya no le gusta…']);
  });

  it('puts a Greek name the way it’s said after “to”', () => {
    const who = { first: 'Νίκος', inside: 'Νίκος', named: true };
    expect(saysNew('el', 'loves', who, 'Nikos', { now: true, then: false }).map((l) => l.line)).toEqual(['Τώρα στον Νίκο αρέσουν…', 'Στον Νίκο δεν αρέσει πια…']);
  });

  it('has a line for each in every language, each with a gap and its English', () => {
    for (const language of LANGUAGES) {
      const met = makeStranger(language), m: Meeting = { ...met, back: { ...PLOY.back!, was: { work: 'nurse', loves: 'singing', hates: 'snakes' } } };
      for (const fact of FACTS) for (const many of [true, false]) expect(stillSo(language, fact, many).english).toContain('…');
      const all = [...FACTS.map((f) => lines(m, f, first(m)).lines[0]!), ...CHANGING.flatMap((f) => lines(m, f, friend(m)).lines), ...CHANGING.flatMap((f) => lines(m, f, { ...friend(m), known: new Set() }).lines)];
      for (const { line, english } of all) {
        expect(line, `${language} ${english}`).toContain('…');
        expect(/undefined|[!]|^\s|\s$/.test(line), line).toBe(false);
        expect(english).not.toMatch(/[’]|undefined/);
      }
      expect(new Set(all.slice(0, 5).map((l) => l.line)).size).toBe(5);
    }
  });
});
