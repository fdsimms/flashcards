import { describe, expect, it } from 'vitest';
import { everyFile, NO_TAKES, onlyLines, withLineBack, withLineSent, withTake, type Takes } from '../../src/reader/situationTakes';

const heard = (takes: Takes, uri: string, text: string) => withTake(takes, { uri, text }).takes;

describe('what the microphone heard', () => {
  it('is kept until a line is sent, and one with nothing in it is dropped at once', () => {
    expect(withTake(NO_TAKES, { uri: 'a', text: ' ' })).toEqual({ takes: NO_TAKES, drop: ['a'] });
    expect(withTake(NO_TAKES, { uri: 'a', text: 'ขอ' })).toEqual({ takes: { waiting: [{ uri: 'a', text: 'ขอ' }], byLine: {} }, drop: [] });
  });

  it('goes with the line that says the same words, the newest of them, and the rest are dropped', () => {
    let takes = heard(NO_TAKES, 'first', 'ขอน้ำ  ครับ');
    takes = heard(takes, 'other', 'ขอข้าวครับ');
    takes = heard(takes, 'second', 'ขอน้ำ ครับ');
    const sent = withLineSent(takes, 1, ' ขอน้ำ ครับ ');
    expect(sent.takes.byLine[1].uri).toBe('second');
    expect(sent.takes.waiting).toEqual([]);
    expect(sent.drop).toEqual(['first', 'other']);
  });

  it("goes with no line once the words were changed, so nobody hears a line they didn't say", () => {
    const sent = withLineSent(heard(NO_TAKES, 'a', 'ขอน้ำ'), 1, 'ขอน้ำแข็ง');
    expect(sent).toEqual({ takes: NO_TAKES, drop: ['a'] });
  });

  it('waits again when the turn failed, for the line sent again as it was', () => {
    const sent = withLineSent(heard(NO_TAKES, 'a', 'ขอน้ำ'), 3, 'ขอน้ำ').takes;
    const back = withLineBack(sent, 3);
    expect(back).toEqual({ waiting: [{ uri: 'a', text: 'ขอน้ำ' }], byLine: {} });
    expect(withLineSent(back, 3, 'ขอน้ำ').takes.byLine[3].uri).toBe('a');
    expect(withLineBack(sent, 5)).toBe(sent);
  });
});

describe('the feedback', () => {
  it('keeps only the corrected lines, and names every other file to delete', () => {
    let takes = withLineSent(heard(NO_TAKES, 'a', 'หนึ่ง'), 1, 'หนึ่ง').takes;
    takes = withLineSent(heard(takes, 'b', 'สอง'), 3, 'สอง').takes;
    takes = heard(takes, 'c', 'สาม');
    const kept = onlyLines(takes, [3, 7]);
    expect(kept.takes).toEqual({ waiting: [], byLine: { 3: { uri: 'b', text: 'สอง' } } });
    expect(kept.drop).toEqual(['c', 'a']);
    expect(everyFile(takes)).toEqual(['c', 'a', 'b']);
  });
});
