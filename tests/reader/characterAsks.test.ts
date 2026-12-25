import { describe, expect, it } from 'vitest';
import type { CharacterAsks } from '../../src/reader/api';
import { answerIndex, asksConversation, asksOf, askTurn, tidyAnswer } from '../../src/reader/characterAsks';
import { MAX_LINE } from '../../src/reader/situations';

const words = [{ text: 'กินข้าวหรือยัง', status: 'known' as const, gloss: null, stretch: false, deck: true, grammar: null }];
const asks = {
  name: 'Auntie Wan', gender: 'female', place: "You stop at Auntie Wan's noodle shop",
  lines: [{ line: 8, text: 'กินข้าวหรือยัง', english: 'Have you eaten?', words, audio: true }, { line: 9, text: 'มากับใคร', english: 'Who did you come with?', words, audio: false }],
} as unknown as CharacterAsks;

describe("a character's questions after a unit's text", () => {
  it('are there only when the text has some', () => {
    expect(asksOf({ asks })).toBe(asks);
    expect([asksOf({}), asksOf({ asks: { ...asks, lines: [] } })]).toEqual([null, null]);
  });

  it('are drawn as a line of theirs', () => {
    expect(askTurn(asks, 1)).toMatchObject({ line: 'มากับใคร', english: 'Who did you come with?', words, done: false });
  });

  it('go to be checked with the answers, in turn', () => {
    const sent = asksConversation('th', asks, ['ยังครับ', 'มากับแม่ครับ'], 'khrap');
    expect(sent).toMatchObject({ language: 'th', scene: asks.place, particle: 'khrap', roles: { name: 'Auntie Wan', gender: 'female' } });
    expect(sent.lines).toEqual([
      { speaker: 'them', text: 'กินข้าวหรือยัง' }, { speaker: 'you', text: 'ยังครับ' },
      { speaker: 'them', text: 'มากับใคร' }, { speaker: 'you', text: 'มากับแม่ครับ' },
    ]);
    expect(sent.lines[answerIndex(1)].text).toBe('มากับแม่ครับ');
    // Only Thai lines are judged by the learner's polite ending.
    expect(asksConversation('pl', asks, ['tak'], 'khrap')).not.toHaveProperty('particle');
    expect(asksConversation('pl', asks, ['tak']).lines).toHaveLength(2);
  });

  it('keeps an answer to one tidy line', () => {
    expect(tidyAnswer('  มา  กับ\nแม่ ')).toBe('มา กับ แม่');
    expect(tidyAnswer('ก'.repeat(MAX_LINE + 50))).toHaveLength(MAX_LINE);
  });
});
