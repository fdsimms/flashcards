import { describe, expect, it } from 'vitest';
import type { Note } from '../../src/core/types';
import type { Language } from '../../src/reader/api';
import { groupLesson } from '../../src/tools/conjugationTables';
import { phraseTense, pl, sg } from '../../src/tools/lessonKeys';
import { columnsThatFit, lessonTable, type LessonTable } from '../../src/tools/lessonTable';
import { tenseGroups, verbGroup } from '../../src/tools/verbGroups';
import { groupKey, studiedVerbs, teachingIn } from '../../src/tools/verbTeaching';
import { GERMAN, NOWY, POLISH } from '../support/nouns';
import { SPANISH, wordCard } from '../support/verbs';

const every = (language: Language, ...tenses: string[]) => tenses.flatMap((tense) => tenseGroups(language, tense).map((g) => groupKey(language, tense, g)));
const lessonOf = (language: Language, notes: readonly Note[], tense: string, id: string, done: readonly string[]) =>
  groupLesson(teachingIn(language, studiedVerbs(notes, notes.map((n) => wordCard(n.id)), 'Deck'), done), tense, verbGroup(language, tense, id)!)!;
const table = (...args: Parameters<typeof lessonOf>) => lessonTable(args[0], lessonOf(...args));
/** A table in short, each form's marked part in brackets. */
const drawn = ({ columns, rows }: LessonTable) => [
  columns.map((c) => c.head).join(' | '),
  ...rows.map((r) => `${r.head}: ${r.cells.map((cell) => cell.map(({ text, part }) => (part.end > part.start ? `${text.slice(0, part.start)}[${text.slice(part.start, part.end)}]${text.slice(part.end)}` : text)).join(' ')).join(' | ')}`),
];
const spanish = Object.values(SPANISH);
const polish = Object.values(POLISH);

describe("a lesson's table", () => {
  it('sets a verb beside those of the groups known', () => {
    const ir = table('es', spanish, 'present', 'ir', ['es|present|ar', 'es|present|er'])!;
    expect(drawn(ir).slice(0, 3)).toEqual(['hablar | comer | vivir', 'yo: habl[o] | com[o] | viv[o]', 'tú: habl[as] | com[es] | viv[es]']);
    expect(ir.rows[0].label).toBe('yo (I)');
    expect(table('es', spanish, 'present', 'ar', [])).toBeUndefined();
  });

  it('sets a kind of noun beside those known, with a row for each case so far', () => {
    const done = every('pl', sg('accusative'));
    expect(drawn(table('pl', polish, sg('genitive'), 'thing', [...done, `pl|${sg('genitive')}|a`, `pl|${sg('genitive')}|alive`])!)).toEqual([
      'kobieta | ptak | telefon',
      'accusative: kobiet[ę] | ptak[a] | telefon',
      'genitive: kobiet[y] | ptak[a] | telefon[u]',
    ]);
  });

  it("is a list for a language's first case, and for the first kind of noun in any", () => {
    expect(table('pl', polish, sg('accusative'), 'alive', [`pl|${sg('accusative')}|a`])).toBeUndefined();
    expect(table('pl', polish, sg('genitive'), 'a', every('pl', sg('accusative')))).toBeUndefined();
  });

  it('keeps the plural to the plural', () => {
    const soft = table('pl', polish, pl('genitive'), 'soft', [...every('pl', sg('accusative'), pl('accusative'), sg('genitive')), `pl|${pl('genitive')}|ów`])!;
    expect(drawn(soft)).toEqual(['telefon | hotel', 'accusative: telefon[y] | hotel[e]', 'genitive: telefon[ów] | hotel[i]']);
  });

  it('has the cases across for articles and adjectives, with the noun they go with', () => {
    const german = Object.values(GERMAN);
    const tense = phraseTense('definite');
    const dative = table('de', german, tense, 'dative', [`de|${tense}|accusative`])!;
    expect(drawn(dative)).toEqual([
      'nominative | accusative | dative',
      'masculine: der | d[en] | d[em]',
      'feminine: die | die | d[er]',
      'neuter: das | das | d[em]',
      'plural: die | die | d[en] Kinder[n]',
    ]);
    expect(dative.rows.map((r) => r.sub)).toEqual(['Mann', 'Frau', 'Kind', 'Kinder']);
    expect(dative.rows[3].cells[2].map((line) => !!line.noun)).toEqual([false, true]);
    const adjectives = phraseTense('singular');
    expect(drawn(table('pl', [...polish, NOWY], adjectives, 'accusative', every('pl', sg('accusative')))!)).toEqual([
      'nominative | accusative', 'masculine: duży | duży', 'masculine, alive: duży | duż[ego]', 'feminine: duża | duż[ą]', 'neuter: duże | duże',
    ]);
  });
});

describe('a table too wide for the screen', () => {
  it("leaves out the group taught last, then the one before, and never the lesson's own", () => {
    const ir = table('es', spanish, 'present', 'ir', ['es|present|ar', 'es|present|er'])!;
    expect([40, 24, 12].map((room) => columnsThatFit(ir, room))).toEqual([[0, 1, 2], [0, 2], [2]]);
  });

  it('leaves out the cases in the middle first', () => {
    const tense = phraseTense('definite');
    const genitive = table('de', Object.values(GERMAN), tense, 'genitive', [`de|${tense}|accusative`, `de|${tense}|dative`])!;
    expect([60, 30, 20, 9].map((room) => columnsThatFit(genitive, room))).toEqual([[0, 1, 2, 3], [0, 2, 3], [0, 3], [3]]);
  });
});
