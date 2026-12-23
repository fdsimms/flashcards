import { describe, expect, it } from 'vitest';
import { SKILL_UNCHECKED_TAG } from '../../src/core/skillTag';
import type { Note } from '../../src/core/types';
import { takesBack, takesCardOf, takesQuestion, takesSegments, takesSentences, takesWord, takesWordsWithoutCard, uncheckedTakes } from '../../src/tools/takesCards';
import { drillBack } from '../../src/tools/skills';

const note = (id: string, fields: Record<string, string>, tags: string[] = [], deck = 'German'): Note => ({ id, deck, model: 'Basic', fields, tags } as unknown as Note);
const BACK = drillBack('<ol><li>I can&#39;t think of anything.<br><b>Mir</b> fällt nichts ein.</li><li>Tom &amp; I<br>Uns &amp; <b>ihm</b></li></ol>');

describe('takes cards', () => {
  it('reads the sentences on a Back and writes back the ones kept', () => {
    const sentences = takesSentences(BACK);
    expect(sentences.map((s) => s.english)).toEqual(["I can't think of anything.", 'Tom & I']);
    const one = takesBack(BACK, sentences.slice(1));
    expect(takesSentences(one)).toEqual(sentences.slice(1));
    expect(one).toContain('Rate how it went');
  });

  it('marks what the word takes', () => {
    expect(takesSegments('<b>Mir</b> fällt <b>nichts</b> ein.')).toEqual([
      { text: 'Mir', marked: true }, { text: ' fällt ', marked: false }, { text: 'nichts', marked: true }, { text: ' ein.', marked: false },
    ]);
  });

  it('asks a sentence not asked lately, else the one asked longest ago', () => {
    const word = { entry: 'einfallen', takes: 'dative' };
    const s = [{ english: 'a', html: 'A' }, { english: 'b', html: 'B' }, { english: 'c', html: 'C' }];
    expect(takesQuestion(word, s, ['takes:a', 'takes:c'], () => 0)?.english).toBe('b');
    expect(takesQuestion(word, s, ['takes:b', 'takes:c', 'takes:a'], () => 0)?.english).toBe('b');
    expect(takesQuestion(word, [], [], () => 0)).toBeUndefined();
  });

  it('knows its word from its tags, and what the word takes from the note', () => {
    expect(takesCardOf(['skill', 'skill::takes::12', 'skill::lang::de'])).toEqual({ wordNoteId: '12', language: 'de' });
    expect(takesCardOf(['skill', 'skill::verb::12', 'skill::lang::de'])).toBeUndefined();
    expect(takesWord(note('12', { Entry: 'einfallen', KeyForms: 'takes: dative object (mir fällt ein)' }))).toEqual({ entry: 'einfallen', takes: 'dative object' });
    expect(takesWord(note('13', { Entry: 'Hund', KeyForms: '' }))).toBeUndefined();
  });

  it('counts the words with no card, and lists the cards not checked', () => {
    const words = [note('1', { Entry: 'a', KeyForms: 'takes: dative' }), note('2', { Entry: 'b', KeyForms: 'takes: dative' })];
    const card = note('3', { Back: BACK }, ['skill', 'skill::takes::1', 'skill::lang::de', SKILL_UNCHECKED_TAG], 'German::Skills');
    expect(takesWordsWithoutCard([...words, card], 'German')).toBe(1);
    expect(uncheckedTakes([...words, card], 'German').map((u) => [u.note.id, u.sentences.length])).toEqual([['3', 2]]);
    expect(uncheckedTakes([card], 'Thai')).toEqual([]);
  });
});
