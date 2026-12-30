import { describe, expect, it } from 'vitest';
import { compareTense } from '../../src/tools/tenseCards';

const asked = (answers: string[], person = '', lead?: string) => ({ answers, otherForms: [], person, lead });
const text = (parts: { text: string }[]) => parts.map((p) => p.text).join('');
const marked = (parts: { text: string; kind: string }[]) => parts.filter((p) => p.kind !== 'same').map((p) => p.text);

describe('compareTense', () => {
  it('draws kana against the reading, with the written word under it', () => {
    const c = compareTense('おっきかった', asked(['大きかった', 'おおきかった']), 'ja-JP');
    expect(text(c.comparison.expected)).toBe('おおきかった');
    expect(marked(c.comparison.typed)).toEqual(['っ']);
    expect(marked(c.comparison.expected)).toEqual(['お']);
    expect(c.under).toBe('大きかった');
    expect(c.reading).toBe('おおきかった');
    expect(c.also).toEqual([]);
  });

  it('draws kanji against the written word, with its reading to set over it', () => {
    const c = compareTense('大きいかった', asked(['大きかった', 'おおきかった']), 'ja-JP');
    expect(text(c.comparison.expected)).toBe('大きかった');
    expect(c.under).toBeUndefined();
    expect(c.reading).toBe('おおきかった');
  });

  it("doesn't mark the word before the blank when it was left out", () => {
    const c = compareTense('γραψο', asked(['θα γράψω'], '', 'θα'), 'el-GR');
    expect(text(c.comparison.typed)).toBe('γραψο');
    expect(text(c.comparison.expected)).toBe('γράψω');
    expect(c.under).toBeUndefined();
  });

  it("doesn't mark a person typed with the form", () => {
    const c = compareTense('yo hable', asked(['hablé'], 'yo'), 'es-ES');
    expect(text(c.comparison.typed)).toBe('hable');
    expect(marked(c.comparison.expected)).toEqual(['é']);
    expect(c.under).toBeUndefined();
  });
});
