import { describe, expect, it } from 'vitest';
import { carryOver, cramLines, type Cram } from '../../src/core/cram';
import { addedText, addMissedLines, lessonButton, hasMissedLines, missedHeading, missedLines, missedOfParam, missedParam, nextLesson, phrasesByKind, youSaidText, type MissedLine } from '../../src/core/cramMissed';
import { addPhrases, MAX_PHRASES, phraseIsUsed, withPhraseEdited, withPhraseUsed } from '../../src/core/cramPhrases';

const NOW = new Date(2026, 10, 18, 9); // a Wednesday
const H = 4;
const cram = (over: Partial<Cram> = {}): Cram => ({
  id: 'thai-lesson-2026-11-19', name: 'Thai lesson', date: '2026-11-19', createdAt: NOW.toISOString(), addNew: true, rounds: [], language: 'th', ...over,
});
const much: MissedLine = { text: 'เท่าไหร่ครับ', english: 'How much is it?', youSaid: 'กี่บาทไหม' };
const noChili: MissedLine = { text: 'ไม่ใส่พริกครับ', english: 'No chili, please.', youSaid: 'ไม่พริกครับ' };

describe('the lines that can go on a cram', () => {
  const said = new Map([[1, 'กี่บาทไหม'], [3, 'ขอบคุณครับ'], [5, 'x'], [7, 'กี่บาทนะ']]);
  it('are the corrected ones that came with a meaning, each once', () => {
    expect(missedLines([
      { index: 1, verdict: 'wrong', corrected: 'เท่าไหร่ครับ', meant: 'How much is it?' },
      { index: 3, verdict: 'right', corrected: 'ขอบคุณครับ', meant: 'Thank you.' },
      { index: 5, verdict: 'wrong', corrected: 'y', meant: '' },
      { index: 7, verdict: 'unnatural', corrected: ' เท่าไหร่ครับ ', meant: 'How much?' },
      { index: 9, verdict: 'wrong', corrected: 'z', meant: 'No line of theirs.' },
    ], said)).toEqual([{ text: 'เท่าไหร่ครับ', english: 'How much?', youSaid: 'กี่บาทนะ' }]);
  });
  it("take the corrected line's own English over what was said wrong", () => {
    expect(missedLines([{ index: 1, verdict: 'wrong', corrected: 'เท่าไหร่ครับ', meant: 'How many baht, right?', corrected_english: 'How much is it?' }], said))
      .toEqual([{ text: 'เท่าไหร่ครับ', english: 'How much is it?', youSaid: 'กี่บาทไหม' }]);
  });
});

describe('adding them', () => {
  it('puts them after the phrases there, and they are practiced and said as phrases are', () => {
    const { cram: out, full } = addMissedLines(cram({ phrases: [{ text: 'สวัสดี', english: 'Hello' }] }), [much, noChili]);
    expect(full).toBe(0);
    expect(out.phrases?.map((p) => p.text)).toEqual(['สวัสดี', much.text, noChili.text]);
    expect(cramLines(out).map((l) => l.text)).toContain(much.text);
    const { missed, others } = phrasesByKind(out);
    expect(missed).toEqual([much, noChili]);
    expect(others.map((p) => p.text)).toEqual(['สวัสดี']);
    expect(missedHeading(out, missed)).toBe('Lines to get right (0 of 2 said)');
    expect(missedHeading(withPhraseUsed(out, much.text, true), missed)).toBe('Lines to get right (1 of 2 said)');
    expect(youSaidText(much)).toBe('You said: กี่บาทไหม');
    expect(hasMissedLines(out, [much, noChili])).toBe(true);
    expect(hasMissedLines(out, [{ ...much, youSaid: 'x' }])).toBe(false);
    expect(hasMissedLines(cram(), [much])).toBe(false);
  });

  it('marks one already on the cram, to be said again, keeping its reading', () => {
    const on = withPhraseUsed(cram({ phrases: [{ text: much.text, english: 'How much?', reading: 'tâo-rài' }] }), much.text, true);
    const { cram: out } = addMissedLines(on, [much]);
    expect(out.phrases).toEqual([{ text: much.text, english: 'How much?', reading: 'tâo-rài', youSaid: much.youSaid }]);
    expect(phraseIsUsed(out, much)).toBe(false);
  });

  it('says how many a full cram had no room for', () => {
    const almost = cram({ phrases: Array.from({ length: MAX_PHRASES - 1 }, (_, i) => ({ text: `ก${i}`, english: 'x' })) });
    const { cram: out, full } = addMissedLines(almost, [much, noChili]);
    expect(full).toBe(1);
    expect(out.phrases).toHaveLength(MAX_PHRASES);
    expect(addedText(2, full, out, NOW, H)).toBe(`1 line added to Thai lesson tomorrow. 1 didn't fit: a cram holds ${MAX_PHRASES} phrases.`);
    expect(addedText(2, 0, out, NOW, H)).toBe('2 lines added to Thai lesson tomorrow.');
    expect(addedText(1, 1, out, NOW, H)).toBe(`Nothing was added to Thai lesson tomorrow. 1 didn't fit: a cram holds ${MAX_PHRASES} phrases.`);
  });

  it('keeps what was said wrong through an edit, and when it goes on to the next cram unsaid', () => {
    const { cram: on } = addMissedLines(cram(), [much, noChili]);
    const edited = withPhraseEdited(on, much.text, { text: 'เท่าไหร่คะ', english: 'How much?' });
    expect(edited.phrases?.[0]).toEqual({ text: 'เท่าไหร่คะ', english: 'How much?', youSaid: much.youSaid });
    expect(addPhrases(cram(), [much]).cram.phrases).toEqual([much]);
    const next = carryOver([{ ...withPhraseUsed(on, much.text, true), finishedAt: new Date(2026, 10, 19, 20).toISOString() }], new Set());
    expect(next?.phrases).toEqual([noChili]);
  });
});

describe('which lesson they go to', () => {
  const later = cram({ id: 'trip', name: 'Trip', date: '2026-11-28' });
  const languageOf = (c: Cram) => c.language;
  it('is the soonest one still running in the language', () => {
    const over = cram({ id: 'over', date: '2026-11-17' });
    const done = cram({ id: 'done', finishedAt: NOW.toISOString() });
    const polish = cram({ id: 'pl', language: 'pl', date: '2026-11-18' });
    expect(nextLesson([later, over, done, polish, cram()], languageOf, 'th', NOW, H)?.id).toBe('thai-lesson-2026-11-19');
    expect(nextLesson([over, done, polish], languageOf, 'th', NOW, H)).toBeUndefined();
  });
  it('is named on the button with its day, or the button plans one', () => {
    expect(lessonButton(2, cram({ date: '2026-11-19' }), NOW, H)).toEqual({ label: 'Add 2 corrected lines to your lesson', hint: 'Thai lesson tomorrow' });
    expect(lessonButton(1, cram({ date: '2026-11-20' }), NOW, H)).toEqual({ label: 'Add 1 corrected line to your lesson', hint: 'Thai lesson on Friday' });
    expect(lessonButton(1, later, NOW, H).hint).toBe('Trip on Nov 28');
    expect(lessonButton(2, undefined, NOW, H)).toEqual({ label: 'Plan a lesson with these 2 lines', hint: 'You choose the day next' });
    expect(lessonButton(1, undefined, NOW, H).label).toBe('Plan a lesson with this line');
  });
  it('comes back from the route as it was sent', () => {
    expect(missedOfParam(missedParam([much, noChili]))).toEqual([much, noChili]);
    expect(missedOfParam('[{"text":"x"},null]')).toEqual([]);
    expect(missedOfParam('{')).toEqual([]);
    expect(missedOfParam(undefined)).toEqual([]);
  });
});
