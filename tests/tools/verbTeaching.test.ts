import { describe, expect, it } from 'vitest';
import { DRILL_STEPS } from '../../src/tools/skills';
import { askedForms } from '../../src/tools/tenseCards';
import { verbGroup } from '../../src/tools/verbGroups';
import { groupKey, isOwnKey, ownKey, stepTenses, studiedVerbs, taughtFillers, taughtVerbs, teachingIn } from '../../src/tools/verbTeaching';
import { SPANISH, verbOf, wordCard } from '../support/verbs';

const verbs = Object.values(SPANISH).map(verbOf);
const key = (id: string) => groupKey('es', 'present', verbGroup('es', 'present', id)!);
const plain = [key('ar'), key('er'), key('ir')];
const every = [...plain, key('ie')];
const teach = (done: readonly string[] = [], practice: Parameters<typeof teachingIn>[3] = []) => teachingIn('es', verbs, done, practice);
/** The verbs a card would ask in the present. */
const asked = (list: ReturnType<typeof taughtVerbs>) => list.filter((v) => askedForms(v, 'present').length).map((v) => v.entry);

describe('what has been taught', () => {
  it('goes one group at a time, in order, and only those the deck has a verb of', () => {
    const order: string[] = [];
    for (let done: string[] = []; ;) {
      const group = teach(done).next('present');
      if (!group) break;
      order.push(group.id);
      done = [...done, key(group.id)];
    }
    expect(order).toEqual(['ar', 'er', 'ir', 'ie']);
    expect(teachingIn('es', [verbOf(SPANISH.subir)], []).next('present')?.id).toBe('ir');
    expect(teachingIn('es', [], []).next('present')).toBeUndefined();
  });

  it('counts a tense practiced before it had groups as its first one', () => {
    const t = teach(['es|present']);
    expect(t.isDone('present', verbGroup('es', 'present', 'ar')!)).toBe(true);
    expect(t.next('present')?.id).toBe('er');
  });

  it('keeps the old key for a tense that is all one group', () => {
    expect(groupKey('es', 'future', verbGroup('es', 'future', 'all')!)).toBe('es|future');
    expect(key('ar')).toBe('es|present|ar');
    expect(isOwnKey(ownKey('es', 'present', '12'))).toBe(true);
    expect(isOwnKey(key('ar'))).toBe(false);
  });

  it('places each verb: taught, waiting for its group, met or new', () => {
    const place = (t: ReturnType<typeof teach>, entry: keyof typeof SPANISH) => t.place(verbOf(SPANISH[entry]), 'present');
    expect([place(teach([key('ar')]), 'cantar'), place(teach([key('ar')]), 'barrer'), place(teach(every), 'tener')]).toEqual(['taught', 'waiting', 'new']);
    expect(place(teach([...every, ownKey('es', 'present', 'tener')]), 'tener')).toBe('met');
    // A form typed before is a verb met.
    expect(place(teach(every, [{ noteId: 'tener', key: 'present · yo' }] as never), 'tener')).toBe('met');
    // With no verb of its group that could fill the table, a verb is on its own.
    const half = { ...verbOf(SPANISH.subir), forms: verbOf(SPANISH.subir).forms.slice(0, 2) };
    expect(teachingIn('es', [half], []).place(half, 'present')).toBe('new');
  });

  it('reads only words that have been studied, in the deck and under it', () => {
    const notes = [SPANISH.cantar, SPANISH.barrer, { ...SPANISH.subir, deck: 'Deck::More' }, { ...SPANISH.lavar, deck: 'Other' }];
    expect(studiedVerbs(notes, [wordCard('cantar'), wordCard('barrer', 0), wordCard('subir'), wordCard('lavar')], 'Deck').map((v) => v.entry)).toEqual(['cantar', 'subir']);
  });
});

describe('what a card may ask', () => {
  it('is never a verb whose group is still to come', () => {
    expect(asked(taughtVerbs(teach([]), ['present'], verbs))).toEqual([]);
    expect(asked(taughtVerbs(teach([key('ar')]), ['present'], verbs))).toEqual(['cantar', 'lavar']);
    expect(asked(taughtVerbs(teach(plain), ['present'], verbs))).toEqual(['cantar', 'lavar', 'barrer', 'correr', 'subir']);
  });

  it('brings in the verbs of their own one at a time, once the groups are done', () => {
    const done = asked(taughtVerbs(teach(every), ['present'], verbs));
    expect(done).toContain('cerrar');
    expect(done.filter((v) => v === 'tener' || v === 'ser')).toHaveLength(1);
    expect(asked(taughtVerbs(teach(every), ['present'], verbs, 'all'))).toHaveLength(verbs.length);
    expect(asked(taughtVerbs(teach([...every, ownKey('es', 'present', 'ser')]), ['present'], verbs, 'met'))).toEqual(['cantar', 'lavar', 'barrer', 'correr', 'subir', 'cerrar', 'ser']);
    expect(asked(taughtVerbs(teach([...every, ownKey('es', 'present', 'ser')]), ['present'], verbs, 'none'))).not.toContain('ser');
  });

  it('takes the forms still to come out of the words for a sentence, and leaves the other words alone', () => {
    const filler = (id: string) => ({ id, text: id, forms: { 'present · yo': 'x', 'preterite · yo': 'y' } });
    const word = { id: 'casa', text: 'casa' };
    const out = taughtFillers(teach([key('ar')]), ['present'], [filler('cantar'), filler('barrer'), word] as never);
    expect(out.map((f) => Object.keys(f.forms ?? {}))).toEqual([['present · yo', 'preterite · yo'], ['preterite · yo'], []]);
    expect(taughtFillers(teach([]), [], [filler('barrer')] as never)).toEqual([filler('barrer')]);
  });

  it('is told by the tenses its card asks', () => {
    const tenses = (id: string, language: 'es' | 'pl' | 'el') => stepTenses(DRILL_STEPS.find((s) => s.id === id)!, language);
    expect(tenses('tense-es-present', 'es')).toEqual(['present']);
    expect(tenses('grammar-pl.past', 'pl')).toEqual(['past']);
    // θα and να each open with their own forms, before a sentence asks for one.
    expect(tenses('grammar-el.tha', 'el')).toEqual(['future']);
    expect(tenses('grammar-el.na', 'el')).toEqual(['subjunctive']);
  });
});

it('reads a verb the same whatever order the notes come in', () => {
  const back = teachingIn('es', [...verbs].reverse(), []);
  expect(back.groupsIn('present').map((g) => g.verbs.map((v) => v.entry))).toEqual(teach().groupsIn('present').map((g) => g.verbs.map((v) => v.entry)));
});
