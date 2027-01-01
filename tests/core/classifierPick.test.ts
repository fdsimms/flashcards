import { describe, expect, it } from 'vitest';
import { classifierLine, classifierQuestion, classifierRating, classifiersIn } from '../../src/core/classifierPick';
import { omniNote } from '../support/fixtures';

const noun = (entry: string, classifier: string) => omniNote({ Entry: entry, Classifier: classifier, PartOfSpeech: 'noun' });
const POOL = ['ตัว', 'ใบ', 'ดอก', 'ลูก', 'อัน', 'คัน'];
const mushroom = noun('เห็ด', 'ดอก');

describe('classifier pick', () => {
  it('gathers each Thai noun classifier once', () => {
    const notes = [noun('หมา', 'ตัว'), noun('แมว', 'ตัว'), noun('กระเป๋า', 'ใบ, ลูก'), noun('วัน', 'วัน'), omniNote({ Entry: 'กิน', Classifier: 'x' })];
    expect(classifiersIn(notes, () => true)).toEqual(['ตัว', 'ลูก', 'ใบ'].sort());
    expect(classifiersIn(notes, () => false)).toEqual([]);
  });

  it('offers the answer among four, in the same order for one showing, never อัน as a wrong one', () => {
    for (let i = 0; i < 20; i++) {
      const q = classifierQuestion(mushroom, 'reverse', POOL, `n1:${i}`)!;
      expect(q.choices).toHaveLength(4);
      expect(new Set(q.choices).size).toBe(4);
      expect(q.choices).toContain('ดอก');
      expect(q.choices).not.toContain('อัน');
      expect(classifierQuestion(mushroom, 'reverse', POOL, `n1:${i}`)).toEqual(q);
    }
    expect(classifierQuestion(noun('ของ', 'อัน'), 'forward', POOL, 's')!.choices).toContain('อัน');
  });

  it("doesn't offer another classifier the note lists as a wrong one", () => {
    const q = classifierQuestion(noun('กระเป๋า', 'ใบ, ลูก'), 'forward', POOL, 's')!;
    expect(q.answer).toBe('ใบ');
    expect(q.choices).not.toContain('ลูก');
  });

  it('asks nothing of a listening card, a word that counts itself, or with nothing else to offer', () => {
    expect(classifierQuestion(mushroom, 'audio', POOL, 's')).toBeUndefined();
    expect(classifierQuestion(noun('วัน', 'วัน'), 'reverse', POOL, 's')).toBeUndefined();
    expect(classifierQuestion(noun('เห็ด', ''), 'reverse', POOL, 's')).toBeUndefined();
    expect(classifierQuestion(mushroom, 'reverse', ['ดอก', 'อัน'], 's')).toBeUndefined();
  });

  it('outlines Hard only for a wrong pick on the meaning to word card', () => {
    const q = classifierQuestion(mushroom, 'reverse', POOL, 's')!;
    expect(classifierRating(q, 'ใบ', 'reverse', true)).toBe(2);
    expect(classifierRating(q, 'ดอก', 'reverse', true)).toBeUndefined();
    expect(classifierRating(q, undefined, 'reverse', true)).toBeUndefined();
    expect(classifierRating(q, 'ใบ', 'reverse', false)).toBeUndefined();
    expect(classifierRating(q, 'ใบ', 'forward', true)).toBeUndefined();
  });

  it('says what a listed classifier counts', () => {
    expect(classifierLine('ดอก')).toBe('ดอก counts flowers and mushrooms.');
    expect(classifierLine('zzz')).toBeUndefined();
  });
});
