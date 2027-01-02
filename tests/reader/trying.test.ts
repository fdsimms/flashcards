import { describe, expect, it } from 'vitest';
import type { Correction, SituationTurn } from '../../src/reader/api';
import { startChat, withMine, withTheirs, type Chat } from '../../src/reader/situations';
import { triedOf, triesOf, tryShown, withLooked, withTriedSince, withTries, withTriesHidden, wordWent, type Missing } from '../../src/reader/trying';

const turn = (over: Partial<SituationTurn> = {}): SituationTurn => ({ line: 'x', english: 'x', words: [], unknown: [], done: false, audio: null, ...over });
const correction = (id: number, english?: string): Correction => ({ id, source: 'situations', name: 'Word order', written: 'a', corrected: `said ${id}`, note: '', at: '2027-01-01T10:00:00', ...(english === undefined ? {} : { english }) });
const FISH: Missing = { word: 'ปลาเผา', english: 'grilled fish' };
const begun = (missing?: Missing, ...sent: Correction[]): Chat => withTheirs(withTries(startChat('th', 'x'), { sent, missing }), turn());
const said = (chat: Chat, line: string, over: Partial<SituationTurn> = {}): Chat => withTheirs(withMine(chat, line), turn(over));

describe('what there is to try to say', () => {
  it('is the corrections whose English is known, then the word', () => {
    const tries = triesOf(begun(FISH, correction(1, 'One'), correction(2), correction(3, '')));
    expect(tries).toEqual([
      { id: 1, english: 'One', text: 'said 1', said: false, looked: false },
      { id: 'word', english: 'grilled fish', text: 'ปลาเผา', said: false, looked: false },
    ]);
    expect(triesOf(begun())).toEqual([]);
  });

  it('is checked off by what their next line says, and stays so', () => {
    let chat = said(begun(FISH, correction(1, 'One'), correction(2, 'Two')), 'b', { used: [2], used_word: false });
    expect(triesOf(chat).map((t) => t.said)).toEqual([false, true, false]);
    chat = said(chat, 'c', { used: [], used_word: true });
    expect(triesOf(chat).map((t) => t.said)).toEqual([false, true, true]);
    // A line taken back takes its check with it.
    expect(triesOf({ ...chat, lines: chat.lines.slice(0, 3) }).map((t) => t.said)).toEqual([false, true, false]);
  });

  it('sees the word itself in a line nobody has answered, as a whole word', () => {
    expect(triesOf(withMine(begun(FISH), 'ขอปลาเผาครับ'))[0]!.said).toBe(true);
    const ja: Missing = { word: 'Ja', english: 'yes' };
    expect(triesOf(withMine(begun(ja), 'das Jahr'))[0]!.said).toBe(false);
    expect(triesOf(withMine(begun(ja), 'ja, gern'))[0]!.said).toBe(true);
  });

  it('shows the first one not said, or for a moment the one that just was', () => {
    const tries = triesOf(said(begun(FISH, correction(1, 'One'), correction(2, 'Two')), 'b', { used: [2] }));
    expect(tryShown(tries, null)).toMatchObject({ one: { id: 1 }, number: 1 });
    expect(tryShown(tries, 2)).toMatchObject({ one: { id: 2, said: true }, number: 2 });
    expect(tryShown(tries.map((t) => ({ ...t, said: t.id !== 'word' })), null)).toMatchObject({ one: { id: 'word' }, number: 3 });
    expect(tryShown(tries.map((t) => ({ ...t, said: true })), null)).toBeNull();
  });

  it('keeps what was looked up or put away while an answer was on its way', () => {
    const sent = begun(FISH, correction(1, 'One'));
    const now = withTriesHidden(withLooked(withLooked(sent, 1), 1));
    expect(now.looked).toEqual([1]);
    const back = withTheirs(withTriedSince(sent, now), turn());
    expect(back).toMatchObject({ looked: [1], triesHidden: true });
    expect(withTriedSince(sent, sent)).toEqual(sent);
  });

  it('tells the feedback which corrections were looked up and checked off', () => {
    expect(triedOf(begun(FISH, correction(1, 'One')))).toEqual({});
    const chat = withLooked(withLooked(said(begun(FISH, correction(1, 'One'), correction(2, 'Two')), 'b', { used: [1], used_word: true }), 2), 'word');
    expect(triedOf(chat)).toEqual({ looked_up: [2], checked_off: [1] });
  });
});

describe('how the word went', () => {
  it('names the word only once it has been said', () => {
    expect(wordWent(begun(undefined, correction(1, 'One')), false)).toBeNull();
    expect(wordWent(begun(FISH), true)).toEqual({ english: 'grilled fish', right: false, line: "It hasn't come up yet." });
    expect(wordWent(begun(FISH), false)).toEqual({ english: 'grilled fish', right: false, line: "It didn't come up. It comes back next time." });
    expect(wordWent(begun({ ...FISH, last: true }), false)?.line).toBe("It didn't come up.");
    const chat = withMine(begun(FISH), 'ปลาเผา');
    expect(wordWent(chat, false)).toEqual({ english: 'grilled fish', word: 'ปลาเผา', right: true, line: 'You said it without looking it up.' });
    expect(wordWent(withLooked(chat, 'word'), true)?.line).toBe('You said it, after looking it up. It comes back next time.');
  });
});
