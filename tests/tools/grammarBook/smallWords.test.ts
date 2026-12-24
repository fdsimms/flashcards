import { describe, expect, it } from 'vitest';
import { bookPage } from '../../../src/tools/grammarBook/book';
import { hereIs, smallWord, smallWordsOn, usesText } from '../../../src/tools/grammarBook/smallWords';
import { THAI_SMALL_WORDS, THAI_WAYS } from '../../../src/tools/grammarBook/thaiSmallWords';

/** Meanings as the reader has them, where the rules read one: a verb's starts "to". */
const GLOSS: Record<string, string> = {
  ไป: 'to go', มา: 'to come', กิน: 'to eat', ซื้อ: 'to buy', อาบน้ำ: 'to shower', นอน: 'to sleep', รอ: 'to wait', ทำงาน: 'to work', ว่ายน้ำ: 'to swim', พูด: 'to speak; to talk',
  ดู: 'to look, to watch', เอา: 'to take', ชอบ: 'to like', ตก: 'to fall', เรียน: 'to study', ขับ: 'to drive', ช่วย: 'to help', เปิด: 'to open',
  ของขวัญ: 'gift', ทะเล: 'sea, beach', แม่: 'mom', ครู: 'teacher', หวัด: 'a cold', ร้าน: 'shop', ตลาด: 'market', บ้าน: 'house', น้ำ: 'water', หนัง: 'movie', กาแฟ: 'coffee', ภาษาไทย: 'Thai', ของ: 'thing',
};
/** What the word in brackets does in a sentence split as the reader splits it. */
const at = (line: string) => {
  const tokens = line.split('|');
  const index = tokens.findIndex((t) => t.startsWith('['));
  return hereIs('th', tokens.map((t) => { const text = t.replace(/[[\]]/g, ''); return { text, gloss: GLOSS[text] }; }), index);
};
const use = (line: string) => at(line)?.use?.key;

describe('what a small word does', () => {
  it('is told by where it sits', () => {
    const uses: [string, string][] = [
      ['ไป|[ได้]', 'can'], ['พูด|ภาษาไทย|[ได้]|ไหม', 'can'], ['ไป|ไม่|[ได้]', 'cant'], ['[ได้]|ไป|ทะเล', 'got'], ['ไม่|[ได้]|ไป', 'didnt'], ['ยัง|ไม่|[ได้]|กิน', 'notyet'], ['[ได้]|ของขวัญ', 'get'], ['กาแฟ|ก็|[ได้]', 'either'], ['[ได้]|ครับ', 'yes'],
      ['กิน|[แล้ว]', 'done'], ['ไม่|ไป|[แล้ว]', 'nomore'], ['อาบน้ำ|[แล้ว]|ไป|นอน', 'then'], ['รอ|มา|สอง|วัน|[แล้ว]', 'for'], ['ปี|ที่|[แล้ว]', 'last'], ['[แล้ว]|คุณ|ล่ะ', 'and'],
      ['[ให้]|ของขวัญ|แม่', 'give'], ['ซื้อ|[ให้]', 'for'], ['[ให้]|เขา|ไป', 'let'], ['ทำ|[ให้]|เครียด', 'make'], ['ขอ|[ให้]|โชคดี', 'wish'],
      ['เขา|[เป็น]|ครู', 'is'], ['ว่ายน้ำ|[เป็น]', 'skill'], ['[เป็น]|หวัด', 'ill'],
      ['ไป|[ไหม]', 'yesno'], ['คุณ|เป็น|ครู|ใช่|[ไหม]', 'tag'], ['ไป|ได้|[ไหม]', 'possible'], ['ไป|ดู|หนัง|กัน|[ไหม]', 'shall'],
      ['แม่|[อยู่]|บ้าน', 'place'], ['ทำงาน|[อยู่]', 'ongoing'], ['ยัง|หิว|[อยู่]', 'still'],
      ['[ไป]|ตลาด', 'go'], ['[ไป]|ซื้อ|ของ', 'goand'], ['เอา|[ไป]', 'away'], ['แพง|[ไป]', 'too'],
      ['[มา]|ไหม', 'come'], ['เอา|น้ำ|[มา]', 'here'], ['ทำงาน|[มา]|สาม|ปี', 'for'],
      ['ร้าน|[ที่]|ชอบ', 'that'], ['ครั้ง|[ที่]|สอง', 'nth'], ['[ที่]|นี่', 'here'], ['รอ|[ที่]|บ้าน', 'at'],
      ['ฝน|[ยัง]|ไม่|ตก', 'notyet'], ['[ยัง]|หิว|อยู่', 'still'], ['กิน|ข้าว|หรือ|[ยัง]', 'yet'], ['[ยัง]|ครับ', 'alone'],
      ['กาแฟ|[ก็]|ได้', 'either'], ['ถ้า|ว่าง| |[ก็]|มา|ได้', 'then'], ['ฝน|ตก| |[ก็]|เลย|ไม่|ไป', 'so'], ['ผม|[ก็]|ชอบ|เหมือนกัน', 'also'],
    ];
    for (const [line, key] of uses) expect(use(line), line).toBe(key);
  });

  it('is read the same where the reader keeps two words as one', () => {
    expect(['ไป|[ได้ไหม]', '[ไม่ได้]|ไป', 'กาแฟ|[ก็ได้]', '[ทำให้]|เครียด', '[ขอให้]|โชคดี', 'กิน|ข้าว|[หรือยัง]', 'ปี|[ที่แล้ว]'].map(use)).toEqual(['possible', 'didnt', 'either', 'make', 'wish', 'yet', 'last']);
  });

  it('names the words of the sentence that say so, and what the other place would mean', () => {
    const here = at('คุณ|พูด|ภาษาไทย|[ได้]|ไหม')!;
    expect(here.says).toBe('It comes after the verb **พูด**, so it means "can". **ไหม** makes it a question.\n\nBefore the verb, **ได้พูด** would be "got to speak".');
    expect(here.pages.map((p) => p.id)).toEqual(['th.book.dai', 'th.got_to', 'th.yes_no']);
  });

  it('takes the verb that does it, not the ไป after it', () => {
    expect(at('ช่วย|เอา|น้ำ|ไป|[ได้]|ไหม')?.says).toMatch(/after the verb \*\*เอา\*\*/);
  });

  it('is left to the list where the sentence doesn\'t settle it', () => {
    // Bought for him to eat, or let him buy and eat: only the situation says.
    for (const line of ['ซื้อ|[ให้]|เขา|กิน', 'เปิด|[ได้]|แล้ว']) {
      expect(at(line), line).toBeDefined();
      expect(at(line)?.use, line).toBeUndefined();
      expect(at(line)?.says, line).toBeUndefined();
    }
  });

  it('is not said of any other word, or in a language without them', () => {
    expect(at('[ไป]|ได้')).toBeDefined();
    expect(at('[กิน]|ได้')).toBeUndefined();
    expect(at('[ได้ยิน]')).toBeUndefined();
    expect(hereIs('pl', [{ text: 'do' }], 0)).toBeUndefined();
    expect(hereIs('th', [{ text: 'ได้' }], -1)).toBeUndefined();
  });

  it('is the same word in its other spelling', () => {
    expect(smallWord('th', 'มั้ย')?.word).toBe('ไหม');
    expect(use('ไป|[มั้ย]')).toBe('yesno');
  });
});

describe('the uses', () => {
  const uses = THAI_SMALL_WORDS.flatMap((w) => w.uses.map((u) => ({ ...u, word: w.word })));
  it('each have the word in their line, and a page', () => {
    for (const u of uses) {
      expect(u.text, u.english).toContain(u.word);
      expect(bookPage(u.page)?.language, u.page).toBe('th');
      expect(`${u.where}${u.means}`, u.text).not.toMatch(/[.:\u2014]$|·/);
    }
    for (const w of THAI_SMALL_WORDS) {
      expect(new Set(w.uses.map((u) => u.key)).size, w.word).toBe(w.uses.length);
      for (const p of w.pages) expect(bookPage(p), p).toBeDefined();
    }
  });
  it('are on the pages about the word', () => {
    expect(smallWordsOn('th.already').map((w) => w.word)).toEqual(['แล้ว']);
    expect(smallWordsOn('th.classifiers')).toEqual([]);
    expect(smallWordsOn('nowhere')).toEqual([]);
  });
  it('are written out for asking Claude about the page', () => {
    expect(usesText('th.book.dai').split('\n\n')[0]).toBe('**ได้**, after the verb: can. ไปได้, "I can go."');
    expect(usesText('th.book.time')).toBe('');
  });
});

describe('the ways to say an English word', () => {
  it('each have a page and the word in their line, and no word is asked for twice', () => {
    for (const w of THAI_WAYS) {
      expect(w.rows.length, w.says[0]).toBeGreaterThan(1);
      for (const r of w.rows) {
        expect(bookPage(r.page)?.language, r.page).toBe('th');
        // มา...แล้ว goes around the length of time.
        for (const part of r.word.split('...')) expect(r.text, r.word).toContain(part);
      }
    }
    const says = THAI_WAYS.flatMap((w) => w.says);
    expect(new Set(says).size).toBe(says.length);
  });
});
