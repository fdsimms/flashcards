import { describe, expect, it } from 'vitest';
import { DRILL_STEPS, type ArticleStep } from '../../src/tools/skills';
import { askedForms } from '../../src/tools/tenseCards';
import { verbGroup } from '../../src/tools/verbGroups';
import { deckTeaching, frameTense, groupKey, isOwnKey, ownKey, stepTenses, studiedVerbs, taughtFillers, taughtVerbs, teachingIn } from '../../src/tools/verbTeaching';
import { adjectiveTense, phraseTense, pl, sg } from '../../src/tools/lessonKeys';
import { adjectiveNote, GERMAN, NOWY, POLISH } from '../support/nouns';
import { SPANISH, verbOf, wordCard } from '../support/verbs';

const verbs = Object.values(SPANISH).map(verbOf);
const key = (id: string) => groupKey('es', 'present', verbGroup('es', 'present', id)!);
const plain = [key('ar'), key('er'), key('ir')];
const every = [...plain, key('ie')];
const teach = (done: readonly string[] = [], practice: Parameters<typeof teachingIn>[3] = []) => teachingIn('es', verbs, done, practice);
/** The verbs a card would ask in the present. */
const asked = (list: ReturnType<typeof taughtVerbs>) => list.filter((v) => askedForms(v, 'present').length).map((v) => v.entry);

describe("a deck's teaching", () => {
  it('is kept while its words and what was practiced stay the same, and says what working it out again would', () => {
    const first = deckTeaching('es', 'Español', verbs, []);
    expect(deckTeaching('es', 'Español', [...verbs], [])).toBe(first);
    // Another deck's comes and goes beside it.
    expect(deckTeaching('es', 'Otro', verbs.slice(1), [])).not.toBe(first);
    expect(deckTeaching('es', 'Español', verbs, [])).toBe(first);
    const later = deckTeaching('es', 'Español', verbs, [key('ar')]);
    expect(later.next('present')?.id).toBe(teach([key('ar')]).next('present')?.id);
    expect(later.next('present')?.id).toBe('er');
    expect(deckTeaching('es', 'Español', [verbOf(SPANISH.subir)], []).next('present')?.id).toBe('ir');
  });
});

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

describe('nouns', () => {
  const notes = Object.values(POLISH);
  const nouns = studiedVerbs(notes, notes.map((n) => wordCard(n.id)), 'Deck');
  const at = (done: string[]) => teachingIn('pl', nouns, done);
  const noun = (id: string) => nouns.find((n) => n.noteId === id)!;
  const genitive = (id: string) => `pl|${sg('genitive')}|${id}`;

  it('are taught a kind at a time in one case, and its plural apart', () => {
    expect(at([]).groupsIn(sg('genitive')).map((g) => [g.group.id, g.verbs.map((v) => v.entry)])).toEqual([
      ['a', ['lampa', 'zupa']], ['alive', ['kot', 'parasol', 'sąsiad']], ['thing', ['bilet', 'most']], ['neuter', ['kino', 'pióro']],
    ]);
    const t = at([genitive('a')]);
    expect([t.place(noun('lampa'), sg('genitive')), t.place(noun('kot'), sg('genitive')), t.place(noun('lampa'), pl('genitive'))]).toEqual(['taught', 'waiting', 'waiting']);
  });

  it("are asked only in the cases they've been taught in", () => {
    const [lampa] = taughtVerbs(at([genitive('a')]), [sg('genitive'), pl('genitive')], [noun('lampa')]);
    expect([...lampa.untaught!]).toEqual([pl('genitive')]);
    expect(askedForms(lampa, 'genitive').map((f) => f.key)).toEqual([sg('genitive')]);
  });

  it('go into no sentence in a case still to come', () => {
    const filler = { id: 'lampa', text: 'lampa', english: 'lamp', categories: ['thing'], known: true, forms: { [sg('genitive')]: 'lampy', [pl('genitive')]: 'lamp', [sg('accusative')]: 'lampę' } } as never;
    const [kept] = taughtFillers(at([genitive('a')]), [sg('genitive'), pl('genitive')], [filler]);
    expect(Object.keys(kept.forms!)).toEqual([sg('genitive'), sg('accusative')]);
  });
});

describe('articles and adjectives', () => {
  const read = (notes: Parameters<typeof studiedVerbs>[0]) => studiedVerbs(notes, [...notes].map((n) => wordCard(n.id)), 'Deck');

  it("are among a deck's words, with or without Forms lines, but never a noun or a verb of a lesson", () => {
    const words = read([adjectiveNote('alt', {}), NOWY, POLISH.lampa]);
    expect(words.map((w) => [w.entry, !!w.adjective])).toEqual([['alt', true], ['nowy', true], ['lampa', false]]);
    expect(teachingIn('pl', words, []).groupsIn(sg('accusative')).flatMap((g) => g.verbs.map((v) => v.entry))).toEqual(['lampa']);
  });

  it("have a case's lesson once some of the deck's nouns have been taught in it", () => {
    const words = read([...Object.values(POLISH), NOWY]);
    const tense = phraseTense('singular');
    expect(teachingIn('pl', words, []).groupsIn(tense)).toEqual([]);
    const t = teachingIn('pl', words, [`pl|${sg('accusative')}|a`]);
    expect(t.groupsIn(tense).map((g) => [g.group.id, g.verbs.map((v) => v.cells[tense][0])])).toEqual([['accusative', ['nową lampę', 'nową zupę']]]);
    expect(t.next(tense)?.id).toBe('accusative');
  });

  it('are read a word at a time, their nouns first, and then kept', () => {
    const words = read([...Object.values(POLISH), NOWY]);
    const tense = phraseTense('singular');
    const done = [`pl|${sg('accusative')}|a`];
    const t = teachingIn('pl', words, done);
    expect([...t.readSteps(tense)].length).toBeGreaterThan(words.length);
    expect(t.groupsIn(tense)).toEqual(teachingIn('pl', words, done).groupsIn(tense));
    expect([...t.readSteps(tense)]).toEqual([]);
  });

  it("wait for no noun lesson in German, which has none", () => {
    const t = teachingIn('de', read(Object.values(GERMAN)), []);
    expect(t.groupsIn(phraseTense('definite')).map((g) => g.group.id)).toEqual(['accusative', 'dative', 'genitive']);
    expect(t.groupsIn(phraseTense('weak'))).toEqual([]);
  });
});

describe('the lessons a card asks for', () => {
  const of = (id: string, language: 'pl' | 'de' | 'es' | 'ja') => stepTenses(DRILL_STEPS.find((s) => s.id === id)!, language);
  it("are a case's singular, then its plural, or an articles card's own", () => {
    expect(of('case-pl-genitive', 'pl')).toEqual([sg('genitive'), pl('genitive')]);
    expect(of('case-pl-nominative', 'pl')).toEqual([pl('nominative')]);
    const articles = DRILL_STEPS.find((s) => s.group === 'articles' && 'rung' in s && s.rung === 'definite')!;
    expect(stepTenses(articles, 'de')).toEqual([phraseTense('definite')]);
  });

  it("are the kinds of adjective for a Norwegian or a Japanese card, and for a sentence with one in it", () => {
    const articles = (language: 'nb' | 'ja', rung: string) => stepTenses((DRILL_STEPS.filter((s) => s.group === 'articles') as ArticleStep[]).find((s) => s.language === language && s.rung === rung)!, language);
    expect(articles('nb', 'indefinite')).toEqual([adjectiveTense('indefinite')]);
    expect(articles('nb', 'definite')).toEqual([adjectiveTense('indefinite'), phraseTense('definite')]);
    expect(articles('ja', 'linking')).toEqual([adjectiveTense('linking')]);
    expect(frameTense('ja', 'its-not')).toBe(adjectiveTense('polite'));
    // Taught by the point itself, and a verb's.
    expect([frameTense('ja', 'one-thats'), frameTense('ja', 'wont')]).toEqual([undefined, 'polite']);
    expect(of('grammar-ja.adjective_negative', 'ja')).toEqual([adjectiveTense('polite')]);
  });

  it("are the singular's for a point on a case", () => {
    expect(of('grammar-pl.genitive', 'pl')).toEqual([sg('genitive')]);
  });
});
