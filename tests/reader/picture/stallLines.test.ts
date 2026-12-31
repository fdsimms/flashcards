import { describe, expect, it } from 'vitest';
import { LANGUAGES } from '../../../src/reader/languages';
import type { Language } from '../../../src/reader/api';
import { seenAt, type Sale } from '../../../src/reader/picture/selling';
import { whatToSay } from '../../../src/reader/picture/stallLines';
import { STALL_IDS, STALLS, WARES, type StallPoint } from '../../../src/reader/picture/stalls';

const NONE: Sale = { order: [], counter: [], prices: {}, slip: null, paid: false };
const say = (language: Language, stall: (typeof STALL_IDS)[number], id: StallPoint, sale: Sale = NONE) => whatToSay(language, seenAt(sale, stall, id), sale, 'khrap');
const lines = (...args: Parameters<typeof say>) => say(...args).map((l) => l.line);
const ALL = Object.keys(LANGUAGES).filter((l) => l !== 'tok') as Language[];

describe('what can be said about a thing pointed at', () => {
  it('starts with having it, in every language, with the English beside it', () => {
    expect(say('th', 'noodles', 'shrimp')).toEqual([
      { line: 'เอาอันนี้ครับ', english: "I'll have this." }, { line: 'อันนี้เรียกว่าอะไรครับ', english: "What's this called?" }, { line: 'อันนี้เท่าไหร่ครับ', english: 'How much is this?' },
    ]);
    expect(lines('th', 'clothes', 'shoes')[0]).toBe('เอาคู่นี้ครับ');
    expect(whatToSay('th', seenAt(NONE, 'noodles', 'shrimp'), NONE, 'kha').map((l) => l.line)).toEqual(['เอาอันนี้ค่ะ', 'อันนี้เรียกว่าอะไรคะ', 'อันนี้เท่าไหร่คะ']);
    for (const language of ALL) for (const stall of STALL_IDS) for (const id of STALLS[stall].wares) {
      const got = say(language, stall, id);
      expect(got.length).toBeGreaterThanOrEqual(2);
      expect(new Set(got.map((l) => l.line)).size).toBe(got.length);
      for (const { line, english } of got) expect(line && english && !/undefined|function/.test(line + english)).toBeTruthy();
      expect(got[0]!.english.startsWith("I'll have")).toBe(!WARES[id].kept);
    }
  });

  it('goes with what the thing is called in the language', () => {
    expect(lines('de', 'clothes', 'hat')[0]).toBe('Ich nehme den hier, bitte.');
    expect(lines('fr', 'fruit', 'limes')[0]).toBe('Je vais prendre ceux-ci, s’il vous plaît.');
    expect(lines('es', 'fruit', 'limes')).toContain('¿Cuánto cuestan estas?');
    expect(lines('ja', 'clothes', 'hat')).toContain('かぶってみてもいいですか。');
    expect(say('en', 'clothes', 'shoes')[0]).toEqual({ line: "I'll have these.", english: "I'll have these." });
  });

  it("says first what's wrong with what was handed over", () => {
    const wrong: Sale = { ...NONE, counter: [{ id: 'bowl', ware: 'pork', option: true }], slip: { option: 'chili', wanted: false, fixed: false } };
    expect(lines('th', 'noodles', 'bowl', wrong)[0]).toBe('อันนี้มีพริกครับ ไม่เอาพริกครับ');
    expect(say('pl', 'noodles', 'bowl', { ...wrong, counter: [{ id: 'bowl', ware: 'pork', option: false }], slip: { option: 'chili', wanted: true, fixed: false } })[0]!.line).toBe('Tu nie ma chili. Poproszę z chili.');
    expect(say('th', 'noodles', 'bowl', { ...wrong, slip: { ...wrong.slip!, fixed: true } }).map((l) => l.english)).toEqual(["What's this called?", 'How much is this?']);
  });
});
