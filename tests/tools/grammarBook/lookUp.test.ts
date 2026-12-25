import { describe, expect, it } from 'vitest';
import { foundNothing, isEnding, lookUp } from '../../../src/tools/grammarBook/lookUp';
import { countedNouns } from '../../../src/tools/grammarBook/counted';
import { grammarBook } from '../../../src/tools/grammarBook/book';
import { bookWords } from '../../../src/tools/grammarBook/yourWords';
import { omniNote } from '../../support/fixtures';
import { RU_NOTES } from './ruWords';
import { NOTES } from './words';

const words = bookWords(NOTES, new Set(['okno', 'mama']), 'pl');
const look = (typed: string) => lookUp('pl', words, [], typed);
const read = (typed: string) => look(typed).words.map((w) => [w.word.word, w.readings.map((r) => r.name)]);

describe('a form', () => {
  it('says everything it can be, and never picks one', () => {
    expect(read('okna')).toEqual([['okno', ['Nominative plural', 'Genitive singular', 'Accusative plural', 'Vocative plural']]]);
    expect(read('mamie')).toEqual([['mama', ['Dative singular', 'Locative singular']]]);
    expect(look('okna').words[0].readings[1]).toMatchObject({ use: "Of, and what there isn't", after: 'After do, od, bez, dla, u', page: 'pl.genitive' });
    // More than one, of the plain form, is its own page.
    expect(look('okna').words[0].readings[0].page).toBe('pl.plural');
  });
  it('is found without its accents, or in capitals', () => {
    expect(read('corek')).toEqual([['córka', ['Genitive plural']]]);
    expect(read(' OKIEN ')).toEqual([['okno', ['Genitive plural']]]);
  });
  it('of a verb says the tense and who', () => {
    expect(look('pomagam').words[0].readings).toEqual([{ key: 'present · ja', name: 'Present: I', page: 'pl.present' }]);
  });
  it('of an adjective says which genders share it', () => {
    expect(read('dużego')).toEqual([['duży', ['Genitive masculine or neuter', 'Accusative masculine, for a person or an animal']]]);
  });
});

describe('an ending', () => {
  it('is told apart by its hyphen', () => {
    expect(isEnding('-ach')).toBe(true);
    expect(isEnding('ach')).toBe(false);
    expect(isEnding('-')).toBe(false);
  });
  it('says what it means on the words in the deck, the commonest first', () => {
    const { endings } = look('-ach');
    expect(endings.map((e) => [e.reading.name, e.samples, e.count])).toEqual([['Locative plural', ['oknach', 'mamach', 'kobietach'], 8]]);
    expect(look('-em').endings.map((e) => e.reading.name)).toEqual(['Instrumental singular', 'Past: I, a man']);
  });
  it('leaves out words that end that way unchanged', () => {
    // mama and kobieta end in -a, and aren't in a case that put it there.
    expect(look('-a').endings.map((e) => e.reading.name)).not.toContain('Nominative singular');
    expect(look('-et').endings).toEqual([]);
  });
});

describe('a word that takes a case', () => {
  it('says which, with its example', () => {
    expect(look('bez').governors.map((g) => [g.word, g.case, g.example.text])).toEqual([['bez', 'genitive', 'Kawa bez mleka.']]);
  });
  it('says each one it can take', () => {
    expect(look('na').governors.map((g) => g.case)).toEqual(['accusative', 'locative']);
  });
  it('is found by a form of the verb, and by the word without się', () => {
    expect(look('pomagam').governors.map((g) => g.case)).toEqual(['dative']);
    expect(look('interesować').governors.map((g) => g.word)).toEqual(['interesować się']);
    expect(look('dzwonić').governors.map((g) => g.word)).toEqual(['dzwonić do']);
  });
});

describe('pages', () => {
  it('are found by a word they teach', () => {
    expect(look('mnie').pages.map((p) => p.id)).toEqual(['pl.book.pronouns']);
    expect(look('nie ma').pages[0].id).toBe('pl.negation');
    expect(look('żeby').pages[0].id).toBe('pl.purpose');
  });
  it('are found by name, and by part of one', () => {
    expect(look('genitive').pages[0].id).toBe('pl.genitive');
    expect(look('gen').pages.map((p) => p.id)).toEqual(expect.arrayContaining(['pl.genitive', 'pl.negation', 'pl.book.gender']));
    expect(look('word order').pages[0].id).toBe('pl.book.word-order');
  });
  it('are not matched by a letter or two', () => {
    expect(look('of').pages).toEqual([]);
  });
});

it('finds nothing for a word it doesn\'t know, or nothing typed', () => {
  expect(foundNothing(look('zzz'))).toBe(true);
  expect(foundNothing(look('  '))).toBe(true);
  expect(foundNothing(look('okna'))).toBe(false);
});

it('answers every example it suggests', () => {
  for (const typed of grammarBook('pl')!.lookUp.examples) expect(foundNothing(look(typed)), typed).toBe(false);
});

describe('in Russian', () => {
  const russian = bookWords(RU_NOTES, new Set(), 'ru');
  const find = (typed: string) => lookUp('ru', russian, [], typed);

  it('a form typed with е is the one with ё too, and says so', () => {
    const { words: [spring], yo } = find('весны');
    expect(spring.readings.map((r) => [r.name, r.dotted])).toEqual([['Nominative plural', 'вёсны'], ['Genitive singular', undefined], ['Accusative plural', 'вёсны']]);
    expect(yo).toBe('Most Russian texts leave the dots off ё, so **весны** can also be **вёсны**.');
    expect(find('ребенок').yo).toBe('Most Russian texts leave the dots off ё, so this is **ребёнок**.');
  });
  it('a form typed with ё is only that one', () => {
    expect(find('вёсны').words[0].readings.map((r) => r.name)).toEqual(['Nominative plural', 'Accusative plural']);
    expect([find('вёсны').yo, find('друзей').yo]).toEqual([undefined, undefined]);
  });
  it('is found with the stress mark a copied word brings', () => {
    expect(find('весна́').words[0].word.word).toBe('весна');
    expect(find('ме́жду').governors.map((g) => g.case)).toEqual(['instrumental']);
  });
  it('says each case it can be, with its page', () => {
    expect(find('друзей').words[0].readings.map((r) => [r.name, r.page])).toEqual([['Genitive plural', 'ru.genitive'], ['Accusative plural', 'ru.accusative']]);
    expect(find('новых').words[0].readings.map((r) => r.name)).toEqual(['Genitive plural', 'Accusative plural, for people or animals', 'Prepositional plural']);
  });
  it('answers every example it suggests', () => {
    for (const typed of grammarBook('ru')!.lookUp.examples) expect(foundNothing(find(typed)), typed).toBe(false);
  });
});

describe('in Thai', () => {
  const thai = [['แมว', 'cat', 'ตัว'], ['ครู', 'teacher', 'คน']].map(([Entry, Meaning, Classifier]) => ({ ...omniNote({ Entry, Meaning, Classifier }), id: Entry, tags: [] }));
  const nouns = countedNouns(thai, new Set(), 'th');
  const find = (typed: string) => lookUp('th', [], nouns, typed);

  it('a small word is everything it does, and the pages about it', () => {
    expect(find('แล้ว').small?.uses.map((u) => u.key)).toContain('nomore');
    expect(find('มั้ย').small?.word).toBe('ไหม');
    expect(find('ได้').pages[0].id).toBe('th.book.dai');
  });
  it('an English word is each way to say it', () => {
    expect(find('can').ways?.rows.map((r) => r.word)).toEqual(['ได้', 'เป็น', 'ไหว']);
    expect(find(' Can ').ways).toBeDefined();
  });
  it('a noun, in Thai or English, is what counts it', () => {
    expect([find('แมว').nouns[0].classifiers, find('teacher').nouns[0].word]).toEqual([['ตัว'], 'ครู']);
  });
  it('a classifier is the nouns it counts', () => {
    expect(find('ตัว').classifier?.nouns.map((n) => n.word)).toEqual(['แมว']);
    expect(find('ตัว').nouns).toEqual([]);
  });
  it('answers every example it suggests, with an empty deck too', () => {
    for (const typed of grammarBook('th')!.lookUp.examples) expect(foundNothing(lookUp('th', [], [], typed)), typed).toBe(false);
    expect(foundNothing(find('zzz'))).toBe(true);
  });
});
