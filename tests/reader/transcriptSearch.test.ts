import { describe, expect, it } from 'vitest';
import { markedPieces, searchTranscript, thaiRomanFromIpa } from '../../src/reader/transcriptSearch';

const w = (text: string, translit?: string, ipa?: string) => ({ text, translit, ipa });
const linesOf = (query: string, lines: Parameters<typeof searchTranscript>[0], language = 'th') => searchTranscript(lines, query, language).map((m) => m.line);
const wordsOf = (query: string, lines: Parameters<typeof searchTranscript>[0], language = 'th') => searchTranscript(lines, query, language).map((m) => [...m.words]);

describe('searching a transcript', () => {
  const lines = [
    { words: [w('สวัสดี'), w(' '), w('ค่ะ')], english: 'Hello' },
    { words: [w('ครู'), w('เอ')], english: 'Teacher Ae' },
    { words: [w('Hello'), w(' '), w('World')], english: '' },
  ];

  it('finds lines by their words or English, ignoring case and spaces', () => {
    expect(linesOf('สวัสดีค่ะ', lines)).toEqual([0]);
    expect(linesOf(' ครู ', lines)).toEqual([1]);
    expect(linesOf('helloworld', lines)).toEqual([2]);
    expect(linesOf('teacher', lines)).toEqual([1]);
    expect(linesOf('  ', lines)).toEqual([]);
  });

  it('says which words to highlight, a match across words and spaces included', () => {
    expect(wordsOf('สวัสดีค่ะ', lines)).toEqual([[0, 2]]);
    expect(wordsOf('ดีค่', lines)).toEqual([[0, 2]]);
    expect(wordsOf('รู', lines)).toEqual([[0]]);
  });

  it('says where in the English to highlight, each place, over its spaces', () => {
    const [match] = searchTranscript([{ words: [w('ก')], english: 'Chewing, then chew ing' }], 'wing', 'th');
    expect(match!.english).toEqual([[3, 7], [17, 22]]);
    expect(searchTranscript([{ words: [w('ก')], english: 'a b ab' }], 'ab', 'th')[0]!.english).toEqual([[0, 3], [4, 6]]);
    expect(markedPieces('a b ab', [[0, 3], [4, 6]])).toEqual([
      { text: 'a b', found: true }, { text: ' ', found: false }, { text: 'ab', found: true },
    ]);
  });

  const thai = [{ words: [w('หมา', 'mǎa'), w(' '), w('วิ่ง', undefined, '/wiŋ˥˩/'), w('ไป', 'bpai')], english: '' }];

  it('finds Thai by romanization, from the deck or the IPA, without tones or vowel length', () => {
    expect(wordsOf('wing', thai)).toEqual([[2]]);
    expect(wordsOf('Ma', thai)).toEqual([[0]]);
    expect(wordsOf('maa wing', thai)).toEqual([[0, 2]]);
    expect(wordsOf('pai', thai)).toEqual([[3]]);
    expect(wordsOf('bpai', thai)).toEqual([[3]]);
  });

  it('starts a romanized match at a syllable, and never runs it over an unknown word', () => {
    expect(linesOf('ing', thai)).toEqual([]);
    expect(linesOf('maawing', [{ words: [w('หมา', 'mǎa'), w('อะไร'), w('วิ่ง', 'wîng')] }])).toEqual([]);
  });

  it('romanizes Thai IPA the way the deck writes it', () => {
    const cases: [string, string][] = [
      ['/ʔaː˧.haːn˩˩˦/', 'a-han'], ['/kat̚˨˩/', 'gat'], ['/lia̯ŋ˦˥/', 'liang'], ['/t͡ɕaj˧/', 'jai'],
      ['/kʰɔːŋ˩˩˦.len˥˩/', 'khawng-len'], ['/lɛːw˦˥/', 'laeo'], ['/kʰɤːj˩˩˦/', 'khəi'], ['/sia̯w˩˩˦/', 'siao'], ['/hiw˩˩˦/', 'hiu'],
    ];
    for (const [ipa, roman] of cases) expect(thaiRomanFromIpa(ipa)).toBe(roman);
  });

  it('finds Japanese by romaji, a syllable still being typed left off', () => {
    const ja = [{ words: [w('食べる', 'たべる'), w('コーヒー')] }];
    expect(wordsOf('taberu', ja, 'ja')).toEqual([[0]]);
    expect(wordsOf('tabem', ja, 'ja')).toEqual([[0]]);
    expect(wordsOf('ko-hi-', ja, 'ja')).toEqual([[1]]);
  });

  it('finds Russian by a word that has a romanization, and never reads its IPA as Thai', () => {
    const ru = [{ words: [w('собака', 'sobáka'), w('бежит', undefined, '/bʲɪˈʐɨt/')] }];
    expect(wordsOf('sobaka', ru, 'ru')).toEqual([[0]]);
    expect(linesOf('bi', ru, 'ru')).toEqual([]);
  });

  it('looks for no romanization in a language written in Latin letters', () => {
    expect(linesOf('wing', thai, 'es')).toEqual([]);
  });
});
