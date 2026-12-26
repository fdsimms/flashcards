import { describe, expect, it } from 'vitest';
import { DRILL_STEPS } from '../../src/tools/skills';
import { askedForms } from '../../src/tools/tenseCards';
import { verbStep } from '../../src/tools/verbCards';
import { askedVerb, cardLesson } from '../../src/tools/verbLessons';
import { ownKey, teachingIn } from '../../src/tools/verbTeaching';
import { SPANISH, verbNote, verbOf } from '../support/verbs';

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
