import { describe, expect, it } from 'vitest';
import { POLISH_BOOK } from '../../../src/tools/grammarBook/polish';
import { ADJECTIVE_HEAD, adjectiveTable, bookWords, casePool, caseTable, endingOf, endingRows, verbTables } from '../../../src/tools/grammarBook/yourWords';
import { BUTY, CHLEB, CORKA, DUZY, KOBIETA, MAMA, NOC, NOTES, OKNO, PIES, pl, POMAGAC } from './words';

const ids = (...notes: { id: string }[]) => new Set(notes.map((n) => n.id));
const words = bookWords(NOTES, ids(OKNO, KOBIETA, CHLEB, PIES, MAMA, NOC), 'pl');
const word = (w: string) => words.find((x) => x.word === w)!;

describe('bookWords', () => {
  it('reads the words with forms, the ones being studied first', () => {
    expect(words.map((w) => w.word)).toEqual(['okno', 'kobieta', 'chleb', 'mama', 'pies', 'noc', 'córka', 'buty', 'duży', 'pomagać']);
    expect([word('okno').kind, word('duży').kind, word('pomagać').kind, word('buty').kind]).toEqual(['noun', 'adjective', 'verb', 'noun']);
  });

  it('leaves out other languages, skill cards and words with no forms', () => {
    expect(bookWords(NOTES, new Set(), 'ru')).toEqual([]);
    expect(bookWords([{ ...OKNO, tags: ['skill'] }, { ...OKNO, fields: { ...OKNO.fields, Forms: '' } }], new Set(), 'pl')).toEqual([]);
  });
});

describe('endingOf', () => {
  it('sets apart what changes', () => {
    expect(endingOf('kobieta', 'kobiecie')).toEqual({ stem: 'kobie', ending: 'cie' });
    expect(endingOf('chleb', 'chlebem')).toEqual({ stem: 'chleb', ending: 'em' });
  });
  it('colors nothing for a form that is the word, or the word with its ending gone', () => {
    expect(endingOf('okno', 'okno')).toEqual({ stem: 'okno', ending: '' });
    expect(endingOf('kobieta', 'kobiet')).toEqual({ stem: 'kobiet', ending: '' });
  });
});

describe('endingRows', () => {
  it('shows one of each kind of noun first', () => {
    const { rows, more } = endingRows(words, 'genitive', 'singular');
    expect(rows.map((r) => [r.word, r.stem + r.ending])).toEqual([['kobieta', 'kobiety'], ['pies', 'psa'], ['chleb', 'chleba'], ['okno', 'okna']]);
    expect(more).toBe(true);
    expect(endingRows(words, 'genitive', 'singular', 1).rows.map((r) => r.word)).toEqual(['noc', 'mama']);
    // Round again to the first set.
    expect(endingRows(words, 'genitive', 'singular', 2).rows).toEqual(rows);
  });
  it('keeps to studied words where there are enough, and adds the deck\'s others where not', () => {
    expect(endingRows(words, 'locative', 'plural').rows.map((r) => r.word)).not.toContain('buty');
    const few = bookWords(NOTES, ids(OKNO), 'pl');
    expect(endingRows(few, 'locative', 'plural').rows).toHaveLength(4);
  });
  it('is empty with no noun that has the form', () => {
    expect(endingRows(bookWords([POMAGAC, DUZY], new Set(), 'pl'), 'genitive', 'singular')).toEqual({ rows: [], more: false });
  });
});

describe('caseTable', () => {
  it('puts a noun in every case it lists', () => {
    expect(caseTable(word('chleb'), POLISH_BOOK.cases, 'singular').map((r) => `${r.guide.case} ${r.stem}${r.ending}`)).toEqual([
      'nominative chleb', 'genitive chleba', 'dative chlebowi', 'accusative chleb', 'instrumental chlebem', 'locative chlebie', 'vocative chlebie',
    ]);
    expect(caseTable(word('buty'), POLISH_BOOK.cases, 'singular')).toEqual([]);
  });
  it('is offered the nouns with a singular first', () => {
    expect(casePool(bookWords([BUTY, CORKA], new Set(), 'pl')).map((w) => w.word)).toEqual(['córka', 'buty']);
  });
});

describe('adjectiveTable', () => {
  it('has a row for each case, the neuter taking the masculine\'s form where they share one', () => {
    const table = adjectiveTable(word('duży'), POLISH_BOOK.cases)!;
    expect(ADJECTIVE_HEAD).toHaveLength(4);
    expect(table.map((r) => r.cells.map((c) => c.stem + c.ending).join(' '))).toEqual([
      'duży duża duże duże', 'dużego dużej dużego dużych', 'dużemu dużej dużemu dużym', 'duży dużą duże duże', 'dużym dużą dużym dużymi', 'dużym dużej dużym dużych',
    ]);
    expect(table[0].cells[0]).toEqual({ stem: 'duż', ending: 'y' });
    expect(adjectiveTable(word('okno'), POLISH_BOOK.cases)).toBeUndefined();
  });
});

describe('verbTables', () => {
  const verb = (entry: string, stem: string, irregular = '') => pl(entry, 'to do it', ['ja', 'ty', 'on', 'my', 'wy', 'oni']
    .map((who, i) => `present · ${who}: ${irregular && !i ? `<span class="irregular">${irregular}</span>` : `${stem}${['m', 'sz', '', 'my', 'cie', 'ją'][i]}`}`).join('<br>'));
  it('is a verb with every person, the ones being studied and the regular ones first', () => {
    const [czytac, dac, grac] = [verb('czytać', 'czyta'), verb('dać', 'da', 'dam'), verb('grać', 'gra')];
    const table = verbTables([dac, czytac, grac, OKNO], new Set(['grać']), 'pl', 'present')!;
    expect(table.verbs.map((v) => v.entry)).toEqual(['grać', 'czytać', 'dać']);
    expect(table.shape.rows).toHaveLength(6);
    expect(table.verbs[0].cells.my).toEqual(['gramy']);
  });
  it('is nothing with no such verb, in another language, or for a tense with no persons', () => {
    expect(verbTables([OKNO], new Set(), 'pl', 'present')).toBeUndefined();
    expect(verbTables([POMAGAC], new Set(), 'ru', 'present')).toBeUndefined();
    expect(verbTables([POMAGAC], new Set(), 'pl', 'genitive')).toBeUndefined();
  });
});
