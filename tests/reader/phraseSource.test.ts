import { describe, expect, it, vi } from 'vitest';
import { withWordRequest } from '../../src/core/askCard';
import type { PhraseExplanation, SituationTurn } from '../../src/reader/api';
import { conversationPhrase, saidPhrase, textPhrase, type SaidKept } from '../../src/reader/phraseSource';
import { startChat, withMine, withTheirs } from '../../src/reader/situations';

const roles = { you: 'a customer', them: 'the vendor', name: 'Noi', gender: 'female' as const };
const turn = (line: string, english: string): SituationTurn => ({ line, english, words: [], unknown: [], done: false, audio: null, roles });
const chat = withMine(withTheirs(withMine(withTheirs(startChat('th', 'Buying fruit'), turn('รับอะไรดีคะ', 'What would you like?')), 'เอามะม่วง'), turn('กี่ลูกคะ', 'How many?')), 'สองลูกครับ');
const feedback = {
  lines: [
    { index: 1, verdict: 'wrong' as never, corrected: 'ขอมะม่วงครับ', note: '', meant: 'Take mango.', corrected_english: "I'd like a mango." },
    { index: 3, verdict: 'right' as never, corrected: 'สองลูกครับ', note: '', meant: 'Two, please.' },
  ],
};
const explained: PhraseExplanation = { meaning: 'mango', points: [] } as never;

describe('a phrase in a finished conversation', () => {
  const said = saidPhrase(chat, feedback, { index: 1, correction: true }, 'มะม่วง');

  it('goes with every line, its English, and the corrections', () => {
    expect(said).toEqual({
      language: 'th', scene: 'Buying fruit', name: 'Noi', index: 1, in_correction: true, phrase: 'มะม่วง',
      lines: [
        { speaker: 'them', text: 'รับอะไรดีคะ', english: 'What would you like?', corrected: '' },
        { speaker: 'you', text: 'เอามะม่วง', english: "I'd like a mango.", corrected: 'ขอมะม่วงครับ' },
        { speaker: 'them', text: 'กี่ลูกคะ', english: 'How many?', corrected: '' },
        { speaker: 'you', text: 'สองลูกครับ', english: 'Two, please.', corrected: '' },
      ],
    });
    // Claude said nothing about it, or it's from before the point tried again from.
    expect(saidPhrase(chat, { lines: [] }, { index: 1, correction: false }, 'x').lines[1]).toEqual({ speaker: 'you', text: 'เอามะม่วง', english: '', corrected: '' });
  });

  it('is found in its line however its marks were typed', () => {
    // ที่ with the tone mark before the vowel, which looks the same; the comparison on the screen puts them in order.
    const typed = withMine(withTheirs(startChat('th', 'Buying fruit'), turn('อะไรคะ', 'What?')), 'ท\u0E48\u0E35นี่');
    const got = saidPhrase(typed, { lines: [] }, { index: 1, correction: false }, 'ท\u0E35\u0E48');
    expect(got.lines[1].text).toContain(got.phrase);
    expect(saidPhrase(typed, { lines: [] }, { index: 1, correction: false }, 'ท\u0E48\u0E35').phrase).toBe(got.phrase);
  });

  it('gives the word worth adding from what was asked, and keeps the question for it out of the chat', async () => {
    const answers = ['ย่าง is grilled.', 'ย่าง | grilled', 'none'];
    const api = { explainSaid: vi.fn(async () => explained), askSaid: vi.fn(async () => answers.shift()!) };
    const source = conversationPhrase(api, said, new Map());
    const turns = [{ role: 'user' as const, content: 'How do I say grilled?' }];
    await source.ask(turns, false);
    const asked = await source.asked();
    expect(await source.word?.(asked)).toEqual({ word: 'ย่าง', meaning: 'grilled' });
    expect(api.askSaid).toHaveBeenLastCalledWith(said, withWordRequest(asked), false);
    expect(await source.asked()).toEqual([...turns, { role: 'assistant', content: 'ย่าง is grilled.' }]);
    expect(await source.word?.(asked)).toBeNull();
  });

  it('goes with its correction where only the phone got the line wrong', () => {
    const [first, second] = feedback.lines;
    const sent = (more: object) => saidPhrase(chat, { lines: [{ ...first, ...more }, second] }, { index: 1, correction: true }, 'มะม่วง').lines[1].corrected;
    expect(sent({ only_misheard: true })).toBe('ขอมะม่วงครับ');
    expect(sent({ dismissed: true })).toBe('');
  });

  it('is explained once and keeps its questions while the screen is open', async () => {
    const api = { explainSaid: vi.fn(async () => explained), askSaid: vi.fn(async () => 'Yes.') };
    const kept: SaidKept = new Map();
    const first = conversationPhrase(api, said, kept);
    await first.explain(false, false);
    expect(await first.asked()).toEqual([]);
    expect(await first.ask([{ role: 'user', content: 'Is it?' }], true)).toBe('Yes.');
    expect(api.askSaid).toHaveBeenCalledWith(said, [{ role: 'user', content: 'Is it?' }], true);
    // Closed and opened again on the same phrase.
    const again = conversationPhrase(api, said, kept);
    expect(await again.explain(false, false)).toBe(explained);
    expect(api.explainSaid).toHaveBeenCalledTimes(1);
    expect(await again.asked()).toEqual([{ role: 'user', content: 'Is it?' }, { role: 'assistant', content: 'Yes.' }]);
    // The simpler one is its own, and the same words in the line as it was said are another phrase.
    await again.explain(true, false);
    await conversationPhrase(api, { ...said, in_correction: false }, kept).explain(false, false);
    expect(api.explainSaid).toHaveBeenCalledTimes(3);
  });

  it('asks again after a failure', async () => {
    const explainSaid = vi.fn().mockRejectedValueOnce(new Error('no')).mockResolvedValueOnce(explained);
    const source = conversationPhrase({ explainSaid, askSaid: vi.fn() }, said, new Map());
    await expect(source.explain(false, false)).rejects.toThrow('no');
    expect(await source.explain(false, false)).toBe(explained);
  });
});

it('a phrase in a text asks the server about its lines', async () => {
  const api = { explainPhrase: vi.fn(async () => explained), askPhrase: vi.fn(async () => 'a'), phraseChat: vi.fn(async () => []) };
  const source = textPhrase(api, 4, 1, 2, 'x');
  await source.explain(true, false);
  await source.ask([], true);
  await source.asked();
  expect(api.explainPhrase).toHaveBeenCalledWith(4, 1, 2, 'x', true, false);
  expect(api.askPhrase).toHaveBeenCalledWith(4, 1, 2, 'x', [], true);
  expect(api.phraseChat).toHaveBeenCalledWith(4, 1, 'x');
});
