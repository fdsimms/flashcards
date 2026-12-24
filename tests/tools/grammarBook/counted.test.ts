import { describe, expect, it } from 'vitest';
import type { Note } from '../../../src/core/types';
import { classifierNamed, classifierRows, countedEnglish, countedNamed, countedNouns, countedText, mixedNouns, otherClassifiers, type CountedForm } from '../../../src/tools/grammarBook/counted';
import { omniNote } from '../../support/fixtures';

const th = (Entry: string, Meaning: string, Classifier: string, tags: string[] = []): Note => ({ ...omniNote({ Entry, Meaning, Classifier }), id: Entry, tags });
const COUNT = ['en::count'];
const NOTES = [
  th('แมว', 'a cat', 'ตัว', COUNT), th('ปลา', 'fish (animal)', 'ตัว', ['en::uncountable']), th('ครู', 'teacher', 'คน'), th('ห้อง', 'room', 'ห้อง', COUNT),
  th('กาแฟ', 'coffee', 'แก้ว, ถ้วย'), th('หนัง', '1. movie; film<br>2. leather', 'เรื่อง', COUNT), th('ไป', 'to go', ''),
];
const nouns = countedNouns(NOTES, new Set(['ครู']), 'th');
const noun = (word: string) => nouns.find((n) => n.word === word)!;
const FORMS: CountedForm[] = ['two', 'many', 'this', 'which'];

describe('the nouns with a classifier', () => {
  it('are the deck\'s, the studied ones first', () => {
    expect(nouns.map((n) => [n.word, ...n.classifiers])).toEqual([['ครู', 'คน'], ['แมว', 'ตัว'], ['ปลา', 'ตัว'], ['ห้อง', 'ห้อง'], ['กาแฟ', 'แก้ว', 'ถ้วย'], ['หนัง', 'เรื่อง']]);
  });
  it('are only Thai\'s, whose order this is', () => {
    expect(countedNouns(NOTES, new Set(), 'ja')).toEqual([]);
  });
  it('are offered one of each classifier at a time', () => {
    expect(mixedNouns(nouns).map((n) => n.word)).toEqual(['แมว', 'ครู', 'ห้อง', 'กาแฟ', 'หนัง', 'ปลา']);
    expect(mixedNouns([])).toEqual([]);
  });
});

describe('a noun counted and pointed out', () => {
  it('puts the number before the classifier, and this and which after it', () => {
    expect(FORMS.map((f) => countedText('แมว', 'ตัว', f))).toEqual(['แมวสองตัว', 'แมวกี่ตัว', 'แมวตัวนี้', 'แมวตัวไหน']);
  });
  it('is said once when it counts itself', () => {
    expect(FORMS.map((f) => countedText('ห้อง', 'ห้อง', f))).toEqual(['สองห้อง', 'กี่ห้อง', 'ห้องนี้', 'ห้องไหน']);
  });
  it('has English for one that English counts', () => {
    expect(FORMS.map((f) => countedEnglish(noun('แมว'), f))).toEqual(['two cats', 'how many cats?', 'this cat', 'which cat?']);
    expect(countedEnglish(noun('หนัง'), 'two')).toBe('two movies');
    // คน only counts people, whatever the note says of the English.
    expect(countedEnglish(noun('ครู'), 'two')).toBe('two teachers');
    expect(FORMS.map((f) => countedEnglish(noun('กาแฟ'), f))).toEqual([undefined, undefined, 'this coffee', 'which coffee?']);
  });
});

describe('the classifiers', () => {
  const rows = classifierRows(nouns);
  it('list the nouns each one counts, the one with the most first', () => {
    expect(rows[0]).toMatchObject({ classifier: 'ตัว', counts: 'animals, and tables, chairs and clothes' });
    expect(rows[0].nouns.map((n) => n.word)).toEqual(['แมว', 'ปลา']);
    expect(rows.map((r) => r.classifier).sort()).toEqual(['ตัว', 'คน', 'ห้อง', 'แก้ว', 'ถ้วย', 'เรื่อง'].sort());
  });
  it('are followed by the ones that count none of the nouns', () => {
    const rest = otherClassifiers(rows).map((r) => r.classifier);
    expect(rest).toContain('ใบ');
    expect(rest).not.toContain('ตัว');
  });
  it('are found by name, a noun by its word or a meaning', () => {
    expect(classifierNamed(nouns, 'ใบ')).toMatchObject({ classifier: 'ใบ', nouns: [] });
    expect(classifierNamed(nouns, 'แมว')).toBeUndefined();
    expect(['แมว', 'cat', 'film', 'leather', 'dog'].map((t) => countedNamed(nouns, t).map((n) => n.word))).toEqual([['แมว'], ['แมว'], ['หนัง'], ['หนัง'], []]);
  });
});
