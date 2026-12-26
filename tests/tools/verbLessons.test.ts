import { describe, expect, it } from 'vitest';
import { DRILL_STEPS, type ArticleStep } from '../../src/tools/skills';
import { askedForms } from '../../src/tools/tenseCards';
import { verbStep } from '../../src/tools/verbCards';
import { askedVerb, cardLesson, type VerbDrill } from '../../src/tools/verbLessons';
import { groupKey, ownKey, studiedVerbs, teachingIn } from '../../src/tools/verbTeaching';
import { phraseTense, pl, sg } from '../../src/tools/lessonKeys';
import { tenseGroups } from '../../src/tools/verbGroups';
import { GERMAN, NOWY, POLISH } from '../support/nouns';
import { SPANISH, verbNote, verbOf, wordCard } from '../support/verbs';

const verbs = Object.values(SPANISH).map(verbOf);
const step = (id: string) => DRILL_STEPS.find((s) => s.id === id)!;
const present = { step: step('tense-es-present'), language: 'es' as const, verbs };
const lesson = (done: string[], studied = verbs) => cardLesson({ ...present, verbs: studied }, teachingIn('es', studied, done))!;
const asked = (done: string[]) => lesson(done).drill.verbs!.filter((v) => askedForms(v, 'present').length).map((v) => v.entry);
const GROUPS = ['es|present|ar', 'es|present|er', 'es|present|ir', 'es|present|ie'];

describe('a tense card', () => {
  it('waits for its first group, then asks only the groups practiced and teaches the next', () => {
    expect(lesson([])).toMatchObject({ blocked: true, next: { tense: 'present', group: { id: 'ar' } } });
    expect(lesson(['es|present|ar'])).toMatchObject({ blocked: false, next: { tense: 'present', group: { id: 'er' } } });
    expect(asked(['es|present|ar'])).toEqual(['cantar', 'lavar']);
    expect(lesson(GROUPS)).toMatchObject({ blocked: false });
    expect(lesson(GROUPS).next).toBeUndefined();
  });

  it("isn't blocked by a deck whose verbs are all on their own", () => {
    expect(lesson([], [verbOf(SPANISH.ser), verbOf(SPANISH.tener)])).toMatchObject({ blocked: false });
  });
});

describe('a verb card', () => {
  const card = (entry: keyof typeof SPANISH, done: string[]) =>
    cardLesson({ step: verbStep(entry, entry), language: 'es', verbs: [verbOf(SPANISH[entry])], tenses: ['present'] }, teachingIn('es', verbs, done))!;

  it("waits for its verb's group", () => {
    expect(card('cerrar', GROUPS.slice(0, 3))).toMatchObject({ blocked: true, next: { group: { id: 'ie' } } });
    expect(card('cerrar', GROUPS)).toMatchObject({ blocked: false });
  });

  it('asks a verb of its own whatever groups are to come', () => {
    expect(card('tener', []).blocked).toBe(false);
    expect(askedForms(card('tener', []).drill.verbs![0], 'present')).toHaveLength(6);
  });
});

describe('a card that asks no form taught in groups', () => {
  it('goes on as it is', () => {
    expect(cardLesson({ step: DRILL_STEPS.find((s) => s.group === 'contrast')!, language: 'es' }, teachingIn('es', verbs, []))).toBeUndefined();
  });
});

describe('the verb a question asks', () => {
  it("is a typed form's, and none for any other question", () => {
    expect(askedVerb({ kind: 'tense', noteId: 'tener', key: 'present · yo' } as never, 'es')).toEqual({ noteId: 'tener', tense: 'present' });
    expect(askedVerb({ kind: 'date' } as never, 'es')).toBeUndefined();
  });
});

it('keeps the Polish present from asking an -ować verb before that lesson', () => {
  // The card this was found on: the first three groups known, and interesować asked all the same.
  const polish = [
    verbNote('pl', 'pytać', { present: 'pytam pytasz pyta pytamy pytacie pytają' }), verbNote('pl', 'dzwonić', { present: 'dzwonię dzwonisz dzwoni dzwonimy dzwonicie dzwonią' }),
    verbNote('pl', 'gotować', { present: 'gotuję gotujesz gotuje gotujemy gotujecie gotują' }),
  ].map(verbOf);
  const at = (done: string[]) => cardLesson({ step: step('tense-pl-present'), language: 'pl', verbs: polish }, teachingIn('pl', polish, done))!;
  const waiting = at(['pl|present|am', 'pl|present|i']);
  expect(waiting.next?.group.id).toBe('uje');
  expect(waiting.drill.verbs!.filter((v) => askedForms(v, 'present').length).map((v) => v.entry)).toEqual(['pytać', 'dzwonić']);
  expect(at(['pl|present|am', 'pl|present|i', 'pl|present|uje']).drill.verbs!.every((v) => askedForms(v, 'present').length)).toBe(true);
  expect(ownKey('pl', 'present', '1')).toBe('pl|present|=1');
});

const every = (language: 'pl' | 'de', ...tenses: string[]) => tenses.flatMap((tense) => tenseGroups(language, tense).map((g) => groupKey(language, tense, g)));
const read = (notes: Parameters<typeof studiedVerbs>[0]) => studiedVerbs(notes, [...notes].map((n) => wordCard(n.id)), 'Deck');

describe('a case card', () => {
  const nouns = read(Object.values(POLISH));
  const at = (done: string[]) => cardLesson({ step: step('case-pl-genitive'), language: 'pl', verbs: nouns }, teachingIn('pl', nouns, done))!;
  const keys = (done: string[]) => new Set(at(done).drill.verbs!.flatMap((v) => askedForms(v, 'genitive').map((f) => f.key)));

  it('teaches every kind of noun in the singular before the plural, and asks only the singular until then', () => {
    expect(at([])).toMatchObject({ blocked: true, next: { tense: sg('genitive'), group: { id: 'a' } } });
    const singular = every('pl', sg('genitive'));
    expect(at(singular.slice(0, 1))).toMatchObject({ blocked: false, next: { tense: sg('genitive'), group: { id: 'alive' } } });
    expect(at(singular)).toMatchObject({ blocked: false, next: { tense: pl('genitive'), group: { id: 'ów' } } });
    expect(keys(singular)).toEqual(new Set([sg('genitive')]));
    expect(keys([...singular, `pl|${pl('genitive')}|none`])).toEqual(new Set([sg('genitive'), pl('genitive')]));
    expect(at([...singular, ...every('pl', pl('genitive'))]).next).toBeUndefined();
  });
});

describe('a noun card', () => {
  const nouns = read(Object.values(POLISH));
  const at = (done: string[]) => cardLesson({ step: verbStep('kot', 'kot', 'noun'), language: 'pl', verbs: [nouns.find((n) => n.noteId === 'kot')!], tenses: ['genitive'] }, teachingIn('pl', nouns, done))!;
  it("waits for its noun's kind, in the singular, then in the plural", () => {
    const [a, alive] = [`pl|${sg('genitive')}|a`, `pl|${sg('genitive')}|alive`];
    expect(at([])).toMatchObject({ blocked: true, next: { tense: sg('genitive'), group: { id: 'a' } } });
    expect(at([a])).toMatchObject({ blocked: true, next: { tense: sg('genitive'), group: { id: 'alive' } } });
    expect(at([a, alive])).toMatchObject({ next: { tense: pl('genitive'), group: { id: 'ów' } } });
    expect(at([a, alive, `pl|${pl('genitive')}|ów`])).toMatchObject({ blocked: false });
  });
});

describe('an articles and adjectives card', () => {
  const rung = (language: 'pl' | 'de', name: string) => (DRILL_STEPS.filter((s) => s.group === 'articles') as ArticleStep[]).find((s) => s.rung === name && s.language === language)!;

  it('teaches a case at a time and asks the ones taught', () => {
    const german = read(Object.values(GERMAN));
    const tense = phraseTense('definite');
    const at = (done: string[]) => cardLesson<VerbDrill>({ step: rung('de', 'definite'), language: 'de', verbs: german, fillers: [] }, teachingIn('de', german, done))!;
    expect(at([])).toMatchObject({ blocked: true, next: { tense, group: { id: 'accusative' } } });
    expect(at([`de|${tense}|accusative`])).toMatchObject({ blocked: false, next: { group: { id: 'dative' } }, drill: { cases: ['accusative'] } });
    expect(at(every('de', tense)).next).toBeUndefined();
  });

  it('teaches the nouns first where their cases have lessons', () => {
    const polish = read([...Object.values(POLISH), NOWY]);
    const at = (done: string[]) => cardLesson<VerbDrill>({ step: rung('pl', 'singular'), language: 'pl', verbs: polish, fillers: [] }, teachingIn('pl', polish, done))!;
    expect(at([])).toMatchObject({ blocked: true, next: { tense: sg('accusative'), group: { id: 'a' } } });
    expect(at([`pl|${sg('accusative')}|a`])).toMatchObject({ blocked: true, next: { tense: phraseTense('singular'), group: { id: 'accusative' } } });
    const taught = at([`pl|${sg('accusative')}|a`, `pl|${phraseTense('singular')}|accusative`]);
    expect(taught.drill.cases).toEqual(['accusative']);
    expect(taught.blocked).toBe(false);
  });
});
