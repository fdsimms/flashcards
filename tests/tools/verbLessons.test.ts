import { describe, expect, it } from 'vitest';
import { DRILL_STEPS, type ArticleStep } from '../../src/tools/skills';
import { askedForms } from '../../src/tools/tenseCards';
import { verbStep } from '../../src/tools/verbCards';
import { askedVerb, cardLesson, type VerbDrill } from '../../src/tools/verbLessons';
import { groupKey, ownKey, studiedVerbs, teachingIn } from '../../src/tools/verbTeaching';
import { adjectiveTense, phraseTense, pl, sg } from '../../src/tools/lessonKeys';
import { tenseGroups } from '../../src/tools/verbGroups';
import { JAPANESE, NORWEGIAN, NORWEGIAN_NOUNS } from '../support/adjectives';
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
  it("is the adjective's in Norwegian and Japanese, whose cards and sentences ask one", () => {
    const step = DRILL_STEPS.find((s) => s.group === 'articles' && (s as ArticleStep).language === 'ja')!;
    expect(askedVerb({ kind: 'tense', noteId: '静か', key: 'past · plain' } as never, { step, language: 'ja' })).toEqual({ noteId: '静か', tense: adjectiveTense('negative') });
    expect(askedVerb({ kind: 'frame', frame: 'its-not', filler: { id: 'いい' } } as never, { step, language: 'ja' })).toEqual({ noteId: 'いい', tense: adjectiveTense('polite') });
    expect(askedVerb({ kind: 'frame', frame: 'want-to', filler: { id: '食べる' } } as never, { step, language: 'ja' })).toEqual({ noteId: '食べる', tense: 'desire' });
  });

  it("is a typed form's, and none for any other question", () => {
    const step = (group: string) => DRILL_STEPS.find((s) => s.group === group)!;
    expect(askedVerb({ kind: 'tense', noteId: 'tener', key: 'present · yo' } as never, { step: step('tenses'), language: 'es' })).toEqual({ noteId: 'tener', tense: 'present' });
    expect(askedVerb({ kind: 'date' } as never, { step: step('dates'), language: 'es' })).toBeUndefined();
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

describe('a Norwegian or a Japanese adjectives card', () => {
  const card = (language: 'nb' | 'ja', name: string, words: ReturnType<typeof read>, done: string[]) => {
    const step = (DRILL_STEPS.filter((s) => s.group === 'articles') as ArticleStep[]).find((s) => s.rung === name && s.language === language)!;
    return cardLesson<VerbDrill>({ step, language, verbs: words, fillers: [] }, teachingIn(language, words, done))!;
  };
  const asked = (found: ReturnType<typeof card>, tense: string) => found.drill.verbs!.filter((v) => v.adjective && !v.untaught?.has(tense)).map((v) => v.entry);
  const kinds = adjectiveTense('indefinite');
  const norwegian = read([...Object.values(NORWEGIAN), ...Object.values(NORWEGIAN_NOUNS)]);

  it('teaches a kind at a time and asks the ones taught', () => {
    expect(card('nb', 'indefinite', norwegian, [])).toMatchObject({ blocked: true, next: { tense: kinds, group: { id: 't' } } });
    const one = card('nb', 'indefinite', norwegian, [`nb|${kinds}|t`]);
    expect(one).toMatchObject({ blocked: false, next: { tense: kinds, group: { id: '-' } } });
    expect(asked(one, kinds)).toEqual(['dyr', 'grønn']);
  });

  it('brings in the adjectives of no kind one at a time once the kinds are done, and none the card never asks', () => {
    const done = ['t', '-', 'en'].map((id) => `nb|${kinds}|${id}`);
    const all = card('nb', 'indefinite', norwegian, done);
    expect(all.next).toBeUndefined();
    expect(asked(all, kinds)).toEqual(expect.arrayContaining(['dyr', 'grønn', 'billig', 'sulten']));
    expect(asked(all, kinds).filter((w) => ['bra', 'liten'].includes(w))).toHaveLength(1);
    // Sunn isn't tagged as a quality.
    expect(all.drill.verbs!.some((v) => v.entry === 'sunn')).toBe(false);
  });

  it('waits for the lesson on "the big ..." after every kind', () => {
    const definite = phraseTense('definite');
    const at = (done: string[]) => card('nb', 'definite', norwegian, done.map((id) => `nb|${kinds}|${id}`));
    expect(at(['t'])).toMatchObject({ blocked: true, next: { tense: kinds, group: { id: '-' } } });
    expect(at(['t', '-', 'en'])).toMatchObject({ blocked: true, next: { tense: definite, group: { id: 'definite' } } });
    expect(card('nb', 'definite', norwegian, [...['t', '-', 'en'].map((id) => `nb|${kinds}|${id}`), groupKey('nb', definite, tenseGroups('nb', definite)[0])])).toMatchObject({ blocked: false });
  });

  it("asks a Japanese card's own forms, い adjectives before な ones", () => {
    const words = read(Object.values(JAPANESE));
    const tense = adjectiveTense('polite');
    expect(card('ja', 'polite', words, [`ja|${adjectiveTense('negative')}|い`])).toMatchObject({ blocked: true, next: { tense, group: { id: 'い' } } });
    const one = card('ja', 'polite', words, [`ja|${tense}|い`]);
    expect(one).toMatchObject({ blocked: false, next: { tense, group: { id: 'な' } } });
    expect(asked(one, tense).sort()).toEqual(['かわいい', '新しい']);
  });
});
