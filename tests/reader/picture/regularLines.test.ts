import { describe, expect, it } from 'vitest';
import type { Language } from '../../../src/reader/api';
import { FRIENDS } from '../../../src/reader/justTalk';
import { waysToSay } from '../../../src/reader/picture/barLines';
import { stillSo } from '../../../src/reader/picture/regularLines';
import { FACTS, makeStranger, type Fact, type Meeting } from '../../../src/reader/picture/strangers';

const LANGUAGES = Object.keys(FRIENDS) as Language[];
const PLOY: Meeting = {
  game: 'meet', language: 'th', name: 'Ploy', spelled: 'พลอย', gender: 'female', face: 'denim', manner: 'shy', home: 'Chiang Mai', work: 'teacher', loves: 'dogs', hates: 'shrimp', shared: 'loves', drink: 'beer', snacks: [],
  back: { at: 0, times: 1, wait: 0, was: { work: 'nurse' }, heard: [] },
};
const lines = (m: Meeting, fact: Fact) => waysToSay(m, fact, 'khrap');

describe('someone met before', () => {
  it('is asked whether it’s still so, with what it is left out, or for it again', () => {
    expect(lines(PLOY, 'work')).toEqual([{ line: 'ยังเป็น…อยู่ไหมครับ', english: 'Are you still…?' }, { line: 'ขอโทษครับ ทำงานอะไรนะครับ', english: 'Sorry, what do you do again?' }]);
    expect(waysToSay(PLOY, 'name', 'kha')[0]!.line).toBe('คุณ…ใช่ไหมคะ');
  });

  it('is asked the way someone their age is', () => {
    const older: Meeting = { ...PLOY, language: 'pl', name: 'Ewa', spelled: 'Ewa', face: 'plum' };
    expect(lines(older, 'work')[0]!.line).toBe('Nadal jest pani…?');
    const younger: Meeting = { ...older, face: 'mint' };
    expect(lines(younger, 'work')[0]!.line).toBe('Nadal jesteś…?');
  });

  it('goes by how many there are of what it was', () => {
    const paula: Meeting = { ...PLOY, language: 'es', name: 'Paula', spelled: 'Paula', loves: 'dogs', back: { ...PLOY.back!, was: { loves: 'singing' } } };
    expect(lines(paula, 'loves')[0]!.line).toBe('¿Todavía te gusta…?');
  });

  it('has a line for each in every language, each with a gap and its English', () => {
    for (const language of LANGUAGES) {
      const met = makeStranger(language), m: Meeting = { ...met, back: { ...PLOY.back!, was: { work: 'nurse', loves: 'singing', hates: 'snakes' } } };
      for (const fact of FACTS) for (const many of [true, false]) expect(stillSo(language, fact, many).english).toContain('…');
      const all = FACTS.map((f) => lines(m, f)[0]!);
      for (const { line, english } of all) {
        expect(line, `${language} ${english}`).toContain('…');
        expect(/undefined|[!]|^\s|\s$/.test(line), line).toBe(false);
        expect(english).not.toMatch(/[’]|undefined/);
      }
      expect(new Set(all.map((l) => l.line)).size).toBe(5);
    }
  });
});
