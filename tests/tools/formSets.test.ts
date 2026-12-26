import { describe, expect, it } from 'vitest';
import { drillPrompts, type PracticeRecord } from '../../src/core/forms';
import type { Card, Note } from '../../src/core/types';
import { chosenForms, formSets, type FormSection } from '../../src/tools/formSets';
import { ownKey, groupKey } from '../../src/tools/verbTeaching';
import { verbGroup } from '../../src/tools/verbGroups';
import { adjectiveTense, pl, sg } from '../../src/tools/lessonKeys';
import { JAPANESE, NORWEGIAN } from '../support/adjectives';
import { NOWY, POLISH } from '../support/nouns';
import { SPANISH, verbNote, wordCard } from '../support/verbs';

const ES = 'Languages::Español';
const PL = 'Languages::Polish';
const at = (deck: string, notes: readonly Note[]): Note[] => notes.map((n) => ({ ...n, deck }));
const all = at(ES, Object.values(SPANISH));
const cardsOf = (notes: readonly Note[]): Card[] => notes.map((n) => wordCard(n.id));
const key = (id: string, tense = 'present') => groupKey('es', tense, verbGroup('es', tense, id)!);
const sets = (done: readonly string[] = [], notes: readonly Note[] = all, deck = ES, practice: readonly PracticeRecord[] = []) =>
  formSets(deck, { notes, cards: cardsOf(notes), done, practice });
const every = [key('ar'), key('er'), key('ir'), key('ie')];
/** A section in short: what each set is called, with "on" or "lesson" where it is. */
const shown = (s: FormSection) => s.sets.map((x) => `${x.name}${x.on ? ' on' : ''}${x.lesson ? ' lesson' : ''}`);
const word = (text: Record<string, string>, id: string, deck = ES): Note => ({ id, type: 'Omnilanguage', deck, tags: [], fields: { Entry: id, ...text } } as unknown as Note);

describe('what each kind of form offers', () => {
  it("lists a tense's verb groups as they're taught, a group whose lesson is to come apart, then the verbs of none", () => {
    const [section, ...more] = sets([key('ar'), key('er')]).sections('present');
    expect(more).toEqual([]);
    expect(section.title).toBe('Verbs in the present');
    expect(section.asks).toBe(true);
    expect(shown(section)).toEqual(['-ar verbs on', '-er verbs on', '-ir verbs lesson', 'e to ie lesson', 'Other verbs']);
    expect(section.sets[2].lesson).toEqual({ language: 'es', tense: 'present', group: 'ir', deck: ES });
  });

  it('turns a group on by itself once its lesson is done, and the other verbs once one has been met', () => {
    const [ir] = sets([key('ar'), key('er'), key('ir')]).sections('present')[0].sets.filter((s) => s.name === '-ir verbs');
    expect(ir).toMatchObject({ on: true });
    expect(ir.lesson).toBeUndefined();
    expect(shown(sets([...every, ownKey('es', 'present', 'tener')]).sections('present')[0]).at(-1)).toBe('Other verbs on');
  });

  it('offers only what the deck has, and nothing to choose where every verb is made one way', () => {
    expect(shown(sets(every, at(ES, [SPANISH.cantar])).sections('present')[0])).toEqual(['-ar verbs on']);
    expect(sets(every, at(ES, [SPANISH.cantar])).sections('present')[0].asks).toBe(false);
    const future = at(ES, [verbNote('es', 'cantar', { future: 'cantaré cantarás cantará cantaremos cantaréis cantarán' })]);
    expect(sets([key('all', 'future')], future).sections('future')[0].asks).toBe(false);
    // Its lesson is still to come: the one group is there to tap.
    expect(sets([], future).sections('future')[0]).toMatchObject({ asks: true, sets: [{ name: 'All verbs', on: false }] });
    expect(sets().sections('conditional')).toEqual([]);
  });

  it("goes by part of speech for words that aren't verbs, and asks nothing about a note's own field", () => {
    const notes = [
      word({ PartOfSpeech: 'adjective', Forms: 'genitive · masculine: dobrego', Plural: 'dobrzy' }, 'dobry', PL),
      word({ PartOfSpeech: 'pronoun', Forms: 'genitive · masculine: mojego', Plural: 'moi' }, 'mój', PL),
    ];
    const polish = sets([], notes, PL);
    expect(polish.sections('genitive').map((s) => s.title)).toEqual(['Words in the genitive']);
    expect(shown(polish.sections('genitive')[0])).toEqual(['Adjective on', 'Pronoun on']);
    expect(polish.sections('plural').every((s) => !s.asks)).toBe(true);
  });

  it("lists a case's nouns by kind, the singular and the plural apart, then its other words", () => {
    const polish = sets([`pl|${sg('genitive')}|a`], at(PL, [...Object.values(POLISH), NOWY]), PL);
    const genitive = polish.sections('genitive');
    expect(genitive.map((s) => s.title)).toEqual(['Nouns in the genitive', 'Nouns in the genitive plural', 'Other words in the genitive']);
    expect(shown(genitive[0])).toEqual(['-a nouns on', 'People and animals lesson', 'Masculine things lesson', 'Neuter nouns lesson']);
    expect(genitive[0].sets[1].lesson).toEqual({ language: 'pl', tense: sg('genitive'), group: 'alive', deck: PL });
    expect(genitive[1].sets.every((s) => s.lesson?.tense === pl('genitive'))).toBe(true);
    // The nominative singular is the question itself.
    expect(polish.sections('nominative').map((s) => s.title)).toEqual(['Nouns in the nominative plural', 'Other words in the nominative']);
    const lampa = polish.words.find((w) => w.note.id === 'lampa')!;
    expect(polish.setOf(lampa, lampa.forms.find((f) => f.key === sg('nominative'))!)).toBeUndefined();
  });

  it('lists Norwegian and Japanese adjectives by kind under each kind of form their lesson is on, picked apart', () => {
    const JA = 'Languages::日本語';
    const verb = verbNote('ja', '食べる', { negative: '食べない, 食べなかった', past: '食べた' });
    const japanese = sets([`ja|${adjectiveTense('negative')}|い`], at(JA, [...Object.values(JAPANESE), verb]), JA);
    const negative = japanese.sections('negative');
    expect(negative.map((s) => s.title)).toEqual(['Verbs in the negative form', 'Adjectives in the negative form']);
    expect(shown(negative[1])).toEqual(['い adjectives on', 'な adjectives lesson', 'Other adjectives']);
    expect(negative[1].sets[1].lesson).toEqual({ language: 'ja', tense: adjectiveTense('negative'), group: 'な', deck: JA });
    const past = japanese.sections('past')[1];
    expect(past.title).toBe('Adjectives in the past');
    expect(past.sets[0].id).not.toBe(negative[1].sets[0].id);
    expect(japanese.sections('before a noun').map((s) => s.title)).toEqual(['Adjectives before a noun']);
    const 新しい = japanese.words.find((w) => w.note.id === '新しい')!;
    expect(japanese.setOf(新しい, 新しい.forms.find((f) => f.key === 'past · plain')!)).toBe(past.sets[0].id);
    const nb = sets([], at('Languages::Norsk', Object.values(NORWEGIAN)), 'Languages::Norsk').sections('indefinite');
    expect(nb.map((s) => [s.title, shown(s)])).toEqual([['Adjectives in the indefinite', ['Most adjectives lesson', 'Adjectives with no -t lesson', 'Adjectives in -en, -el and -er lesson', 'Other adjectives']]]);
  });

  it('keeps two languages of one deck apart', () => {
    const notes = [...all, ...at(PL, [verbNote('pl', 'pytać', { present: 'pytam pytasz pyta pytamy pytacie pytają' })])];
    const both = sets([key('ar')], notes, 'Languages').sections('present');
    expect(both.map((s) => s.title)).toEqual(['Spanish verbs in the present', 'Polish verbs in the present']);
    expect(both[1].sets[0].lesson).toMatchObject({ language: 'pl', deck: PL });
    const ids = both.flatMap((s) => s.sets.map((x) => x.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("reads the whole language's verbs for a subdeck, as Review does", () => {
    const notes = [{ ...SPANISH.cantar, deck: `${ES}::Tier 1` }, { ...SPANISH.subir, deck: `${ES}::Tier 2` }];
    const [section] = sets([], notes, `${ES}::Tier 2`).sections('present');
    expect(section.sets.map((s) => s.lesson)).toEqual([{ language: 'es', tense: 'present', group: 'ir', deck: ES }]);
  });
});

describe('what the drill asks', () => {
  const drill = (from: ReturnType<typeof sets>, chosen: string[], notes: readonly Note[] = all) =>
    drillPrompts({ deck: ES, sets: chosen, sentence: false }, { notes: [...notes], cards: cardsOf(notes), practice: [], dayStartsAtHour: 4, takes: chosenForms(from, chosen) }).prompts;
  const idOf = (from: ReturnType<typeof sets>, name: string) => from.sections('present')[0].sets.find((s) => s.name === name)!.id;

  it('asks only the group chosen', () => {
    const from = sets(every);
    const prompts = drill(from, [idOf(from, '-ir verbs')]);
    expect(new Set(prompts.map((p) => p.noteId))).toEqual(new Set(['subir']));
    expect(prompts).toHaveLength(6);
    expect(drill(from, [])).toEqual([]);
  });

  it('brings in one verb of no group at a time, with its table first', () => {
    const from = sets(every);
    const prompts = drill(from, [idOf(from, 'Other verbs')]);
    const asked = [...new Set(prompts.map((p) => p.noteId))];
    expect(asked).toHaveLength(1);
    expect(from.tables(prompts).map((t) => [t.language, t.own.verb.noteId, t.own.tense])).toEqual([['es', asked[0], 'present']]);
    // Shown, it's one of those asked, and the next comes with it.
    const later = sets([...every, ownKey('es', 'present', asked[0])]);
    const next = drill(later, [idOf(later, 'Other verbs')]);
    expect(new Set(next.map((p) => p.noteId))).toEqual(new Set(['tener', 'ser']));
    expect(later.tables(next).map((t) => t.own.verb.noteId)).toEqual(['tener', 'ser'].filter((v) => v !== asked[0]));
  });

  it("shows no table for a verb of a group, and finds a new verb's in a prompt that stands for two tenses", () => {
    const from = sets(every);
    expect(from.tables(drill(from, [idOf(from, '-ar verbs')]))).toEqual([]);
    expect(from.tables([{ noteId: 'tener', key: 'imperfect · yo', keys: ['imperfect · yo', 'present · yo'] }]).map((t) => t.own.tense)).toEqual(['present']);
  });
});
