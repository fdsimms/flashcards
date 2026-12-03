import { describe, expect, it } from 'vitest';
import type { CramTalk } from '../../src/core/cram';
import type { Word } from '../../src/reader/api';
import { glossKey, MAX_SENTENCES } from '../../src/reader/cardGlosses';
import { talkGlossRequest, talkLines } from '../../src/reader/talkGlosses';

const line = (text: string, english = '') => ({ text, english });
const talk: CramTalk = {
  title: 'Work',
  says: [line('ผมเพิ่งเจอหัวหน้าใหม่ครับ', 'I just met my new manager.'), line('ผมต้องเตรียมตัวครับ', 'I need to prepare.')],
  expects: [{ question: line('เจอหัวหน้าใหม่แล้วเป็นยังไงบ้าง', 'How was it?'), answer: line('ผมเพิ่งเจอครับ', 'I just met them.') }],
  questions: [line('ผมต้องเตรียมตัวครับ'), line('  ')],
};
const word = (text: string): Word => ({ text, status: 'known', gloss: null, stretch: false, deck: true, grammar: null });

describe('the lines of a talking point', () => {
  it('lists what you say, then each question with its answer, then yours to ask, each text once and no blank ones', () => {
    expect(talkLines(talk).map((l) => l.text)).toEqual(['ผมเพิ่งเจอหัวหน้าใหม่ครับ', 'ผมต้องเตรียมตัวครับ', 'เจอหัวหน้าใหม่แล้วเป็นยังไงบ้าง', 'ผมเพิ่งเจอครับ']);
  });
});

describe('the lines asked about', () => {
  it('asks for every line with its English when nothing is kept', () => {
    const request = talkGlossRequest('th', talk, new Map());
    expect(request?.language).toBe('th');
    expect(request?.sentences[0]).toEqual({ text: 'ผมเพิ่งเจอหัวหน้าใหม่ครับ', english: 'I just met my new manager.' });
    expect(request?.sentences).toHaveLength(4);
  });

  it('leaves out lines already kept in that language, and asks nothing once all are', () => {
    const have = new Map([[glossKey('th', 'ผมต้องเตรียมตัวครับ'), [word('ผม')]]]);
    expect(talkGlossRequest('th', talk, have)?.sentences.map((s) => s.text)).not.toContain('ผมต้องเตรียมตัวครับ');
    const all = new Map(talkLines(talk).map((l) => [glossKey('th', l.text), [word('ผม')]] as [string, Word[]]));
    expect(talkGlossRequest('th', talk, all)).toBeNull();
    // Kept for another language doesn't count.
    expect(talkGlossRequest('es', talk, all)?.sentences).toHaveLength(4);
  });

  it('asks about at most the server\'s limit in one call', () => {
    const big: CramTalk = { title: 'x', questions: Array.from({ length: MAX_SENTENCES + 5 }, (_, i) => line(`ข${i}`)) };
    expect(talkGlossRequest('th', big, new Map())?.sentences).toHaveLength(MAX_SENTENCES);
  });
});
