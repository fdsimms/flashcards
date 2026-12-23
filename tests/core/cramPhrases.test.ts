import { describe, expect, it } from 'vitest';
import { cramLessonPhrases, cramLines, parseCram, phraseLessonLines, phrasesSummary, practiceLabel, preparedLines, type Cram } from '../../src/core/cram';
import { addPhrases, isPhraseRoundId, MAX_PHRASES, phrasesNotAddedText, phraseIsUsed, phraseOfRoundId, phraseRoundId, withPhraseEdited, withPhraseUsed, withoutPhrase } from '../../src/core/cramPhrases';

const CLOCK = { now: new Date(2026, 10, 18, 9), dayStartsAtHour: 4 };

const cram = (over: Partial<Cram> = {}): Cram => ({
  id: 'race-2026-11-22', name: 'Race', date: '2026-11-22', createdAt: new Date(2026, 10, 20).toISOString(), addNew: true, rounds: [], ...over,
});
const run = { text: 'ฉันวิ่งแข่ง', english: 'I ran a race', reading: 'chǎn wîng kàeng' };

describe('addPhrases', () => {
  it('adds phrases in order, tidied, with the reading kept only when there is one', () => {
    const out = addPhrases(cram(), [{ text: ' ฉันวิ่ง  แข่ง ', english: ' I ran\n a race ', reading: '  ' }]).cram;
    expect(out.phrases).toEqual([{ text: 'ฉันวิ่ง แข่ง', english: 'I ran a race' }]);
  });
  it('leaves out one already there, one repeated, and one with no meaning', () => {
    const out = addPhrases(cram({ phrases: [run] }), [run, { text: 'ซ้อม', english: 'train' }, { text: 'ซ้อม', english: 'practice' }, { text: 'x', english: ' ' }]).cram;
    expect(out.phrases?.map((p) => p.text)).toEqual(['ฉันวิ่งแข่ง', 'ซ้อม']);
  });
  it('keeps no more than the limit', () => {
    const many = Array.from({ length: MAX_PHRASES + 3 }, (_, i) => ({ text: `ก${i}`, english: 'x' }));
    expect(addPhrases(cram(), many).cram.phrases).toHaveLength(MAX_PHRASES);
  });
  it('says what it did, so a phrase left out is never reported as added', () => {
    const almost = cram({ phrases: Array.from({ length: MAX_PHRASES - 1 }, (_, i) => ({ text: `ก${i}`, english: 'x' })) });
    const out = addPhrases(almost, [{ text: 'ก0', english: 'x' }, { text: 'ใหม่', english: 'new' }, { text: 'อีก', english: 'more' }]);
    expect(out).toMatchObject({ added: 1, already: 1, full: 1 });
    expect(out.cram.phrases).toHaveLength(MAX_PHRASES);
    expect(phrasesNotAddedText(out)).toBe(`Added 1 phrase. 1 was already on the cram. 1 didn't fit: a cram holds ${MAX_PHRASES} phrases.`);
    expect(phrasesNotAddedText(addPhrases(out.cram, [{ text: 'อีก', english: 'more' }]))).toBe(`Nothing was added. 1 didn't fit: a cram holds ${MAX_PHRASES} phrases.`);
    expect(phrasesNotAddedText(addPhrases(cram(), [run]))).toBeUndefined();
  });
});

describe('removing, editing and checking off', () => {
  it('removes a phrase and its check mark', () => {
    const c = withPhraseUsed(cram({ phrases: [run] }), run.text, true);
    const out = withoutPhrase(c, run.text);
    expect(out.phrases).toEqual([]);
    expect(out.usedPhrases).toEqual([]);
  });
  it('edits in place, and an edited text is unchecked', () => {
    const c = withPhraseUsed(cram({ phrases: [run, { text: 'ซ้อม', english: 'train' }] }), run.text, true);
    const out = withPhraseEdited(c, run.text, { text: 'ฉันวิ่งแข่งเมื่อวาน', english: 'I ran a race yesterday' });
    expect(out.phrases?.map((p) => p.text)).toEqual(['ฉันวิ่งแข่งเมื่อวาน', 'ซ้อม']);
    expect(phraseIsUsed(out, { text: 'ฉันวิ่งแข่งเมื่อวาน' })).toBe(false);
  });
  it('keeps the check mark when only the meaning changes', () => {
    const c = withPhraseUsed(cram({ phrases: [run] }), run.text, true);
    expect(phraseIsUsed(withPhraseEdited(c, run.text, { ...run, english: 'I ran in a race' }), run)).toBe(true);
  });
  it("refuses an edit that would repeat another phrase's text", () => {
    const c = cram({ phrases: [run, { text: 'ซ้อม', english: 'train' }] });
    expect(withPhraseEdited(c, 'ซ้อม', { text: run.text, english: 'x' })).toBe(c);
  });
  it('checks off and back', () => {
    const c = cram({ phrases: [run] });
    expect(phraseIsUsed(withPhraseUsed(c, run.text, true), run)).toBe(true);
    expect(phraseIsUsed(withPhraseUsed(withPhraseUsed(c, run.text, true), run.text, false), run)).toBe(false);
  });
});

describe('round ids', () => {
  it('names a phrase apart from any note and finds it again', () => {
    const c = cram({ phrases: [run] });
    const id = phraseRoundId(run);
    expect(isPhraseRoundId(id)).toBe(true);
    expect(isPhraseRoundId('1700000000000')).toBe(false);
    expect(phraseOfRoundId(c, id)).toEqual(run);
    expect(phraseOfRoundId(cram(), id)).toBeUndefined();
  });
});

describe('where phrases reach', () => {
  it("are lines of Listen's lesson, leaving out any too long to send, ahead of the words", () => {
    const c = cram({ phrases: [run, { text: 'ก'.repeat(300), english: 'too long' }] });
    expect(phraseLessonLines(c)).toEqual([{ text: run.text, english: run.english }]);
    const lesson = cramLessonPhrases(c, [], 'th', { now: new Date(2026, 10, 18, 9), dayStartsAtHour: 4 });
    expect(lesson.phrases).toEqual([{ text: run.text, english: run.english }]);
    expect(lesson.lines).toEqual([run.text]);
  });
  it("are labeled lines for the tutor of a rehearsal", () => {
    expect(preparedLines(cram({ phrases: [run] }))).toEqual(['Phrase to practice: ฉันวิ่งแข่ง (I ran a race)']);
  });
  it('survive being saved and read back', () => {
    const c = cram({ phrases: [run], usedPhrases: ['x'] });
    expect(parseCram(JSON.stringify(c))).toMatchObject({ phrases: [run], usedPhrases: ['x'] });
  });
});

describe('practice with phrases', () => {
  it('names the phrases in the Practice button', () => {
    const phrases = (n: number) => Array.from({ length: n }, (_, i) => ({ text: `p${i}`, english: `p${i}` }));
    expect(practiceLabel(cram({ phrases: phrases(3) }), ['1', '2'], CLOCK)).toBe('Practice 2 words and 3 phrases');
    expect(practiceLabel(cram({ phrases: phrases(1) }), ['1', '2'], CLOCK)).toBe('Practice 2 words and 1 phrase');
    expect(practiceLabel(cram({ phrases: phrases(2) }), [], CLOCK)).toBe('Practice 2 phrases');
    expect(practiceLabel(cram(), ['1', '2'], CLOCK)).toBe('Practice 2 words');
  });
  it('sums up a cram of phrases alone', () => {
    expect(phrasesSummary(1)).toBe('1 phrase.');
    expect(phrasesSummary(3)).toBe('3 phrases.');
  });
});

describe('a frame sentence', () => {
  const said = { text: 'Oni skończyli', english: 'They finished.', frame: 'u-they', aspect: 'perfective' as const };
  it('keeps its frame and aspect when added, and in its practice line', () => {
    const out = addPhrases(cram(), [said]).cram;
    expect(out.phrases).toEqual([said]);
    expect(cramLines({ themes: [], phrases: out.phrases })[0]).toMatchObject({ aspect: 'perfective' });
  });
  it('drops them once its text is changed, and keeps them when only the English is', () => {
    const c = cram({ phrases: [said] });
    expect(withPhraseEdited(c, said.text, { text: said.text, english: 'They are done.' }).phrases?.[0]).toMatchObject({ frame: 'u-they', aspect: 'perfective' });
    expect(withPhraseEdited(c, said.text, { text: 'Oni kończyli', english: said.english }).phrases?.[0]).toEqual({ text: 'Oni kończyli', english: said.english });
  });
});
