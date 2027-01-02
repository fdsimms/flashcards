import { describe, expect, it } from 'vitest';
import { answerNote, answerSpeech, bestHeard, canListen, joinSegments, hearingText, recognitionLocale, saidText, spokenAnswerNote, speakingErrorText } from '../../src/core/speaking';

describe('answerNote', () => {
  const guide = 'The tone check is a guide.';
  it('with no check it is the spoken note, and nothing for a typed answer', () => {
    expect(answerNote('th-TH', true, [])).toBe(spokenAnswerNote('th-TH'));
    expect(answerNote('th-TH', false, [])).toBeUndefined();
  });
  it('a check adds its line, with the rating line once at the end', () => {
    const note = answerNote('th-TH', true, [guide])!;
    expect(note.split('Rate it as you would any answer.')).toHaveLength(2);
    expect(note.endsWith(`${guide}\n\nRate it as you would any answer.`)).toBe(true);
    expect(note).toContain('tones from context');
    expect(answerNote('th-TH', false, [guide])).toBe(`${guide}\n\nRate it as you would any answer.`);
  });
});

describe('spokenAnswerNote', () => {
  it('mentions tones only for Thai', () => {
    expect(spokenAnswerNote('th-TH')).toContain('tones');
    expect(spokenAnswerNote('pl-PL')).not.toContain('tones');
    expect(spokenAnswerNote(undefined)).not.toContain('tones');
  });
  it('mentions pitch accent for Japanese', () => {
    expect(spokenAnswerNote('ja-JP')).toContain('pitch accent');
    expect(spokenAnswerNote('th-TH')).not.toContain('pitch accent');
  });
});

describe('answerSpeech', () => {
  it('offers no spoken answer in English', () => {
    expect(answerSpeech('en-US')).toBeUndefined();
    expect(answerSpeech('en_GB')).toBeUndefined();
    expect(answerSpeech(undefined)).toBeUndefined();
    expect(answerSpeech('th-TH')).toBe('th-TH');
  });
});

describe('recognitionLocale', () => {
  const ios = ['de_DE', 'es_ES', 'es_US', 'nb_NO', 'pl_PL', 'th_TH'];
  it('takes the same locale, written as iOS writes it', () => {
    expect(recognitionLocale('th-TH', ios)).toBe('th-TH');
  });
  it('falls back to the same language', () => {
    expect(recognitionLocale('es-MX', ios)).toBe('es-ES');
    expect(recognitionLocale('no-NO', ios)).toBe('nb-NO');
  });
  it("is undefined for a language iOS can't hear", () => {
    expect(recognitionLocale('el-GR', ios)).toBeUndefined();
    expect(recognitionLocale(undefined, ios)).toBeUndefined();
  });
});

describe('bestHeard', () => {
  it('takes a number written as digits in words when those are the answer', () => {
    expect(bestHeard(['16'], 'dieciséis', 'es-MX')).toBe('dieciséis');
    expect(bestHeard(['16.'], 'dieciséis', 'es-MX')).toBe('dieciséis.');
    expect(bestHeard(['21 años'], 'veintiún años', 'es-ES')).toBe('veintiún años');
    expect(bestHeard(['1.000'], 'mil', 'es-ES')).toBe('mil');
    expect(bestHeard(['16'], 'seize', 'fr-FR')).toBe('seize');
    expect(bestHeard(['16'], 'sechzehn', 'de-DE')).toBe('sechzehn');
    expect(bestHeard(['16'], 'δεκαέξι', 'el-GR')).toBe('δεκαέξι');
    expect(bestHeard(['16'], ['十六', 'じゅうろく'], 'ja-JP')).toBe('十六');
    expect(bestHeard(['16'], 'seksten', 'nb-NO')).toBe('seksten');
    expect(bestHeard(['16'], 'szesnaście', 'pl-PL')).toBe('szesnaście');
    expect(bestHeard(['16'], 'шестнадцать', 'ru-RU')).toBe('шестнадцать');
    expect(bestHeard(['16'], 'สิบหก', 'th-TH')).toBe('สิบหก');
  });
  it('leaves digits as heard when the words are not the answer', () => {
    expect(bestHeard(['15'], 'dieciséis', 'es-MX')).toBe('15');
    expect(bestHeard(['1445'], 'las dos y cuarto', 'es-MX')).toBe('1445');
    expect(bestHeard(['5512345678'], 'cero', 'es-MX')).toBe('5512345678');
  });
  it('picks the guess closest to the answer', () => {
    expect(bestHeard(['espera', 'esperar', 'esperas'], 'esperar')).toBe('esperar');
    expect(bestHeard(['Esperar.', 'esperas'], 'esperar')).toBe('Esperar.');
  });
  it('takes the first without an answer, and skips empty guesses', () => {
    expect(bestHeard([' ', 'ไปสยามครับ', 'ไปสยาม'])).toBe('ไปสยามครับ');
    expect(bestHeard([])).toBe('');
  });
  it('picks the guess closest to any answer, such as a Japanese reading', () => {
    expect(bestHeard(['違う', 'たべる'], ['食べる', 'たべる'])).toBe('たべる');
    expect(bestHeard(['違う', '食べる'], ['食べる', 'たべる'])).toBe('食べる');
  });
});

describe('speakingErrorText', () => {
  it('says nothing when stopped on purpose, and what to do otherwise', () => {
    expect(speakingErrorText('aborted')).toBeUndefined();
    expect(speakingErrorText('no-speech')).toMatch(/^Didn't hear anything/);
    expect(speakingErrorText('something new')).toMatch(/Try again/);
  });
});

describe('saidText', () => {
  it('is the final text, else what was heard so far when it only ended on a pause', () => {
    expect(saidText({ final: 'ซื้อของ', interim: 'ซื้อ' })).toBe('ซื้อของ');
    expect(saidText({ final: '', interim: ' ซื้อของ ' })).toBe('ซื้อของ');
    // iOS can say it heard nothing after words it had already heard.
    expect(saidText({ final: '', interim: 'ซื้อของ', error: 'no-speech' })).toBe('ซื้อของ');
  });
  it('is nothing in silence, or when something cut it off partway', () => {
    expect(saidText({ final: '', interim: '' })).toBeUndefined();
    expect(saidText({ final: '', interim: 'ซื้อ', error: 'interrupted' })).toBeUndefined();
    expect(saidText({ final: '', interim: 'ซื้อ', error: 'network' })).toBeUndefined();
  });
});

describe('canListen', () => {
  const base = { on: true, locale: 'th-TH', offline: false, onDevice: false };
  it('hides the microphone offline only for a language heard by Apple\'s servers', () => {
    expect(canListen(base)).toBe(true);
    expect(canListen({ ...base, offline: true })).toBe(false);
    expect(canListen({ ...base, offline: true, onDevice: true })).toBe(true);
    // A build that can't tell keeps it, as before.
    expect(canListen({ ...base, offline: true, onDevice: null })).toBe(true);
  });

  it('needs the setting and a language that can be heard', () => {
    expect(canListen({ ...base, on: false })).toBe(false);
    expect(canListen({ ...base, locale: undefined })).toBe(false);
  });
});

describe('hearingText', () => {
  it('says whether a language can be heard offline', () => {
    expect(hearingText(true, true)).toBe('Works offline too');
    expect(hearingText(true, false)).toBe('Works only when online');
    expect(hearingText(true, null)).toBe('Supported');
    expect(hearingText(false, null)).toBe('Not supported');
    expect(hearingText(null, null)).toBe('');
  });
});

describe('joinSegments', () => {
  // How long after the last result: with a pause between them, and while still talking.
  const PAUSED = 1500, TALKING = 300;
  it('replaces the segment while it is being revised', () => {
    const a = joinSegments('', '', 'ผม', false, PAUSED);
    const b = joinSegments(a.done, a.last, 'ผมไม่', false, PAUSED);
    expect(b.text).toBe('ผมไม่');
  });
  it('keeps what was said before a pause when a new transcript starts', () => {
    const a = joinSegments('', '', 'ไม่เคย', false, PAUSED);
    const b = joinSegments(a.done, a.last, 'ครับ', false, PAUSED);
    expect(b.text).toBe('ไม่เคยครับ');
    expect(joinSegments(b.done, b.last, 'ครับผม', false, PAUSED).text).toBe('ไม่เคยครับผม');
  });
  it('puts a space between segments of a spaced language', () => {
    const a = joinSegments('', '', 'I have never', false, PAUSED);
    expect(joinSegments(a.done, a.last, 'run before', false, PAUSED).text).toBe('I have never run before');
  });
  it('goes on from a finished segment even when the next one starts with the same word', () => {
    expect(joinSegments('', 'ผมไปตลาด', 'ผม', true, PAUSED).text).toBe('ผมไปตลาดผม');
    const b = joinSegments('', 'ผมไปตลาด', 'ผม', true, PAUSED);
    expect(joinSegments(b.done, b.last, 'ผมซื้อผลไม้', false, PAUSED).text).toBe('ผมไปตลาดผมซื้อผลไม้');
    // The same words again, or with more on the end, are still that segment (iOS repeats the last one as it stops).
    expect(joinSegments('', 'ผมไปตลาด', 'ผมไปตลาด', true, PAUSED).text).toBe('ผมไปตลาด');
    expect(joinSegments('', 'ผมไป', 'ผมไปตลาด', true, PAUSED).text).toBe('ผมไปตลาด');
  });
  it('has a sentence once when iOS corrects the start of it as it finishes', () => {
    for (const [first, then] of [['เคยแต่อยากไปมากครับ', 'ไม่เคยแต่อยากไปมากครับ'], ['ไม่เคยไปครับ', 'เคยไปครับ'], ['I never went there', 'Well, I never went there.'], ['quiero dos cervezas', 'Yo quiero dos cervezas']]) {
      for (const finished of [false, true]) {
        expect(joinSegments('', first!, then!, finished, PAUSED).text).toBe(then);
        // What came before it stays.
        expect(joinSegments('สวัสดีครับ', first!, then!, finished, PAUSED).done).toBe('สวัสดีครับ');
      }
    }
  });
  it('has only the last of what iOS makes of words still being said', () => {
    const a = joinSegments('สวัสดีครับ', 'มายบอย', 'My boy ครับ', false, TALKING);
    expect(a.text).toBe('สวัสดีครับ My boy ครับ');
    expect(joinSegments(a.done, a.last, 'ไม่บ่อยครับ', false, TALKING).text).toBe('สวัสดีครับไม่บ่อยครับ');
    // A word after a whole sentence is new, however soon: losing the sentence would be worse than writing it twice.
    expect(joinSegments('', 'เมื่อวานผมไปตลาด', 'แล้ว', false, TALKING).text).toBe('เมื่อวานผมไปตลาดแล้ว');
    // Once iOS has finished with them, what comes next is new however soon.
    expect(joinSegments('', 'ไม่บ่อย', 'ครับ', true, TALKING).text).toBe('ไม่บ่อยครับ');
  });
  it('goes on with new speech, which starts with a word or two or is about something else', () => {
    expect(joinSegments('', 'ผมไม่ชอบแมวครับ', 'ไม่', true, PAUSED).text).toBe('ผมไม่ชอบแมวครับไม่');
    expect(joinSegments('', 'ผมไม่ชอบแมวครับ', 'แล้วคุณล่ะครับ', true, PAUSED).text).toBe('ผมไม่ชอบแมวครับแล้วคุณล่ะครับ');
    expect(joinSegments('', 'tengo un perro', 'se llama Toby', false, PAUSED).text).toBe('tengo un perro se llama Toby');
    expect(joinSegments('', 'ครับ', 'ไม่ครับ', true, PAUSED).text).toBe('ครับไม่ครับ');
  });
  it('ignores an empty result', () => {
    const a = joinSegments('', '', 'ไม่เคย', false, PAUSED);
    expect(joinSegments(a.done, a.last, '  ', false, PAUSED).text).toBe('ไม่เคย');
  });
});
