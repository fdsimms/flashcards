import { describe, expect, it } from 'vitest';
import { afterMixed, besidePart, cellAsk, cellKey, changedPart, endingPart, fillPages, groupLesson, lastTaught, mixedPrompts, shownPart, tenseUse, type Part } from '../../src/tools/conjugationTables';
import { checkTense } from '../../src/tools/tenseCards';
import { verbGroup } from '../../src/tools/verbGroups';
import { shapeLabels, tableShape, tableVerb } from '../../src/tools/verbTables';
import { groupKey, teachingIn } from '../../src/tools/verbTeaching';
import type { Language } from '../../src/reader/api';
import type { Note } from '../../src/core/types';
import { adjectiveTense, phraseTense, pl, sg } from '../../src/tools/lessonKeys';
import { JAPANESE, NORWEGIAN, NORWEGIAN_NOUNS } from '../support/adjectives';
import { GERMAN, POLISH } from '../support/nouns';
import { SPANISH, verbNote, verbOf } from '../support/verbs';

const lessonOf = (language: Language, tense: string, id: string, notes: readonly Note[], done: readonly string[] = []) => {
  const group = verbGroup(language, tense, id)!;
  const keys = done.map((d) => groupKey(language, tense, verbGroup(language, tense, d)!));
  return groupLesson(teachingIn(language, notes.map(verbOf), keys), tense, group)!;
};
const spanish = Object.values(SPANISH);
const picked = (form: string, part: Part) => `${form.slice(0, part.start)}[${form.slice(part.start, part.end)}]${form.slice(part.end)}`;
/** The first verb a lesson shows, with what's picked out in it. */
const shown = (language: Language, lesson: ReturnType<typeof lessonOf>, index = 0) =>
  shapeLabels(lesson.shape).map((label) => picked(lesson.shown[index].cells[label][0], shownPart(language, lesson, index, label))).join(' ');

describe("a group's lesson", () => {
  it('shows its verb beside one of each group known already', () => {
    const lesson = lessonOf('es', 'present', 'ir', spanish, ['ar', 'er']);
    expect(lesson.beside.map((v) => v.entry)).toEqual(['hablar', 'comer']);
    expect(lesson.shown.map((v) => v.entry)).toEqual(['vivir']);
    expect(lesson.fill.map((v) => v.entry)).toEqual(['subir']);
    expect(lesson.known.map((g) => g.map((v) => v.entry))).toEqual([['cantar', 'lavar'], ['barrer', 'correr']]);
  });

  it('shows the first group alone', () => {
    expect(lessonOf('es', 'present', 'ar', spanish)).toMatchObject({ beside: [], known: [] });
  });

  it('sets a verb that changes beside the plain one it would be', () => {
    const lesson = lessonOf('es', 'present', 'ie', spanish, ['ar', 'er', 'ir']);
    expect(lesson.beside.map((v) => v.entry)).toEqual(['hablar']);
    expect(shown('es', lesson)).toBe('p[ie]nso p[ie]nsas p[ie]nsa []pensamos []pensáis p[ie]nsan');
  });

  it('never shows the verb it has filled in', () => {
    const lesson = lessonOf('es', 'present', 'ir', [verbNote('es', 'vivir', { present: 'vivo vives vive vivimos vivís viven' })]);
    expect(lesson.fill.map((v) => v.entry)).toEqual(['vivir']);
    expect(lesson.shown.map((v) => v.entry)).not.toContain('vivir');
  });

  it('is none for a group the deck has no verb of', () => {
    expect(groupLesson(teachingIn('es', [verbOf(SPANISH.cantar)], []), 'present', verbGroup('es', 'present', 'ir')!)).toBeUndefined();
  });

  it('picks out the ending the rule adds', () => {
    expect(shown('es', lessonOf('es', 'present', 'ir', spanish))).toBe('viv[o] viv[es] viv[e] viv[imos] viv[ís] viv[en]');
    expect(shown('pl', lessonOf('pl', 'present', 'uje', [verbNote('pl', 'gotować', { present: 'gotuję gotujesz gotuje gotujemy gotujecie gotują' })]))).toBe('prac[uję] prac[ujesz] prac[uje] prac[ujemy] prac[ujecie] prac[ują]');
    const past = lessonOf('nb', 'past', 'te', [verbNote('nb', 'lese', { past: 'leste' }), verbNote('nb', 'reise', { past: 'reiste' })]);
    // Spise first: it ends like lese, which is filled in.
    expect(past.shown.map((_, i) => shown('nb', past, i))).toEqual(['spis[te]', 'kjøp[te]', 'begyn[te]']);
  });

  it('finds the ending of a verb of no group by what its forms share', () => {
    const verb = tableVerb(verbOf(SPANISH.cantar), 'es', 'present')!;
    expect(picked('cantamos', endingPart(verb, 'nosotros'))).toBe('cant[amos]');
    expect(picked('pienso', changedPart('pienso', 'penso'))).toBe('p[ie]nso');
    expect(changedPart('pensamos', 'pensamos')).toEqual({ start: 0, end: 0 });
    expect(changedPart('pensamos', undefined)).toEqual({ start: 0, end: 0 });
  });
});

describe('what a tense is for', () => {
  it("opens its first group's lesson only", () => {
    const use = (id: string) => tenseUse(lessonOf('es', 'present', id, spanish), 'es');
    expect(use('ar')).toMatchObject({ page: 'es.present' });
    expect(use('ar')!.text.replaceAll('**', '')).toContain('Hablo inglés');
    expect(use('er')).toBeUndefined();
  });
});

describe('the lesson opened again', () => {
  it('is the last plain group practiced', () => {
    const t = (done: string[]) => lastTaught(teachingIn('es', spanish.map(verbOf), done.map((d) => `es|present|${d}`)), 'present')?.id;
    expect([t([]), t(['ar']), t(['ar', 'er']), t(['ar', 'er', 'ir', 'ie'])]).toEqual([undefined, 'ar', 'er', 'ir']);
  });
});

describe('the practice', () => {
  it('has a verb filled in, or a few with a row each where everyone says it the same', () => {
    const page = fillPages(lessonOf('es', 'present', 'ir', spanish));
    expect(page).toHaveLength(1);
    expect(page[0].verb?.entry).toBe('subir');
    expect(page[0].rows.map((r) => r.head)).toContain('nosotros (we)');
    const [rows] = fillPages(lessonOf('nb', 'past', 'te', [verbNote('nb', 'lese', { past: 'leste' }), verbNote('nb', 'reise', { past: 'reiste' })]));
    expect(rows.verb).toBeUndefined();
    expect(rows.rows.map((r) => [r.head, r.cells.length])).toEqual([['lese', 1], ['reise', 1]]);
  });

  it("names who says a Polish past form asked by itself, not the table's row and column", () => {
    const shape = tableShape('pl', 'past')!;
    expect(shape.rows.map((r) => r.said)).toContainEqual(['he', 'she']);
    for (const row of shape.rows) expect(row.said).toHaveLength(shape.columns.length);
  });

  it('mixes the new group half and half with those known, a verb of each', () => {
    const lesson = lessonOf('es', 'present', 'ir', spanish, ['ar', 'er']);
    for (const random of [() => 0, () => 0.5, () => 0.99]) {
      const verbs = mixedPrompts('es', lesson, new Set(), random).map((p) => p.verb.entry);
      expect(verbs).toHaveLength(6);
      expect(verbs.filter((v) => v === 'subir')).toHaveLength(3);
      expect(verbs.some((v) => ['cantar', 'lavar'].includes(v)) && verbs.some((v) => ['barrer', 'correr'].includes(v))).toBe(true);
    }
    // With nothing known yet, it's all the new group's.
    expect(new Set(mixedPrompts('es', lessonOf('es', 'present', 'ar', spanish)).map((p) => p.verb.entry))).toEqual(new Set(['cantar', 'lavar']));
  });

  it('asks every form missed while filling it in, past the usual number too', () => {
    const lesson = lessonOf('es', 'present', 'ir', spanish, ['ar', 'er']);
    const missed = shapeLabels(lesson.shape).map((label) => cellKey(lesson.fill[0], label));
    const asked = mixedPrompts('es', lesson, new Set(missed), () => 0.5, 2).map((p) => cellKey(p.verb, p.label));
    expect(asked).toEqual(expect.arrayContaining(missed));
    for (const random of [() => 0, () => 0.5, () => 0.99]) {
      expect(mixedPrompts('es', lesson, new Set([missed[3]]), random, 1).map((p) => cellKey(p.verb, p.label))).toEqual([missed[3]]);
    }
  });

  it('brings a form not typed right back after the others', () => {
    expect(afterMixed(['a', 'b'], false)).toEqual(['b', 'a']);
    expect(afterMixed(['a', 'b'], true)).toEqual(['b']);
    expect(afterMixed(['a'], false)).toEqual(['a']);
  });
});

describe('a cell', () => {
  it('prints θα before the blank, and takes the verb with it or without', () => {
    const verb = tableVerb(verbOf(verbNote('el', 'μετανιώνω', {
      past: 'μετάνιωσα μετάνιωσες μετάνιωσε μετανιώσαμε μετανιώσατε μετάνιωσαν',
      future: 'θα μετανιώσω, θα μετανιώσεις, θα μετανιώσει, θα μετανιώσουμε, θα μετανιώσετε, θα μετανιώσουν',
    })), 'el', 'future')!;
    expect(verb.base).toEqual({ name: 'Simple past', form: 'μετάνιωσα' });
    const asked = cellAsk('el', 'future', verb, 'εγώ');
    for (const typed of ['μετανιώσω', 'θα μετανιώσω', 'εγώ θα μετανιώσω']) expect(checkTense(typed, asked), typed).toBe('right');
    expect(checkTense('μετανιωσω', asked)).toBe('almost');
    expect(checkTense('μετανιώσεις', asked)).toBe('wrong');
  });

  it('puts que in the row, and takes the person typed too', () => {
    const verb = tableVerb(verbOf(verbNote('es', 'cantar', { 'present subjunctive': 'cante cantes cante cantemos cantéis canten' })), 'es', 'present subjunctive')!;
    for (const typed of ['cante', 'que cante', 'él cante', 'que él cante']) expect(checkTense(typed, cellAsk('es', 'present subjunctive', verb, 'él')), typed).toBe('right');
  });
});

describe('a lesson on nouns', () => {
  const polish = Object.values(POLISH);

  it('shows every kind known in its first case, with their endings, and two of them after that', () => {
    const same = lessonOf('pl', sg('accusative'), 'same', polish, ['a', 'alive']);
    expect([same.beside.map((v) => v.entry), same.shown.map((v) => v.entry), same.cases]).toEqual([['kobieta', 'ptak'], ['telefon', 'okno', 'noc'], ['accusative']]);
    expect(same.beside.map((v, i) => picked(v.cells[sg('accusative')][0], besidePart('pl', same, i, sg('accusative'))))).toEqual(['kobiet[ę]', 'ptak[a]']);
    expect(shown('pl', same)).toBe('[]telefon');
  });

  it("says what a case is for once, with its singular's first kind", () => {
    const use = (tense: string, id: string) => tenseUse(lessonOf('pl', tense, id, polish), 'pl');
    expect(use(sg('genitive'), 'a')).toMatchObject({ page: 'pl.genitive' });
    expect([use(sg('genitive'), 'thing'), use(pl('genitive'), 'none')]).toEqual([undefined, undefined]);
  });

  it('shows the accusative card its opening examples, then the other uses under the rule', () => {
    const use = tenseUse(lessonOf('pl', sg('accusative'), 'a', polish), 'pl')!;
    expect(use.text.split('\n\n').at(-1)).toContain('> Piję kaw');
    expect(use.after).toMatch(/^## Also used after[\s\S]*przez/);
    expect(use.after).not.toContain('## After a negative');
  });

  it("calls the noun's other cases wrong, never almost", () => {
    const { fill } = lessonOf('pl', sg('instrumental'), 'ą', polish);
    const ask = cellAsk('pl', sg('instrumental'), fill[0], sg('instrumental'));
    expect([ask.answers[0], checkTense('lampą', ask), checkTense('lampa', ask), checkTense('lampę', ask)]).toEqual(['lampą', 'right', 'wrong', 'wrong']);
  });
});

describe('a lesson on articles', () => {
  const tense = phraseTense('definite');
  const german = Object.values(GERMAN);

  it('has each case known and its own, and says what the case is for', () => {
    const dative = lessonOf('de', tense, 'dative', german, ['accusative']);
    expect(dative.cases).toEqual(['nominative', 'accusative', 'dative']);
    expect(tenseUse(dative, 'de')).toMatchObject({ page: 'de.dative' });
    expect(tenseUse(lessonOf('de', phraseTense('indefinite'), 'dative', german), 'de')).toBeUndefined();
  });

  it('asks phrases of the cases known among its own, and calls another case wrong', () => {
    const prompts = mixedPrompts('de', lessonOf('de', tense, 'dative', german, ['accusative']), new Set(), () => 0.5);
    expect(new Set(prompts.map((p) => p.verb.phrase!.kase))).toEqual(new Set(['accusative', 'dative']));
    const [page] = fillPages(lessonOf('de', tense, 'dative', german));
    expect(page.rows.map((r) => r.head)).toEqual(['das Auto', 'die Autos', 'die Lampe', 'der Tisch']);
    const ask = cellAsk('de', tense, page.rows[3].cells[0].verb, page.rows[3].cells[0].label);
    expect(['dem Tisch', 'den Tisch', 'der Tisch'].map((typed) => checkTense(typed, ask))).toEqual(['right', 'wrong', 'wrong']);
  });
});

describe('a lesson on a kind of adjective', () => {
  const tense = adjectiveTense('indefinite');
  const norwegian = Object.values(NORWEGIAN);

  it('fills in every form but the word itself, and takes the noun typed with it', () => {
    const lesson = lessonOf('nb', tense, 't', norwegian);
    const [page, more] = fillPages(lesson);
    expect([page.verb?.entry, more.verb?.entry]).toEqual(['dyr', 'grønn']);
    expect(page.rows.map((r) => r.head)).toEqual(['et hus', 'to biler']);
    const ask = cellAsk('nb', tense, page.verb!, 'et hus');
    expect(['dyrt', 'et dyrt hus', 'dyr', 'dyre'].map((typed) => checkTense(typed, ask))).toEqual(['right', 'right', 'wrong', 'wrong']);
    const mixed = mixedPrompts('nb', lessonOf('nb', tense, '-', norwegian, ['t']), new Set(), () => 0.5);
    expect(new Set(mixed.map((p) => p.person))).toEqual(new Set(['et hus', 'to biler']));
    expect(mixed.some((p) => p.verb.entry === 'billig')).toBe(true);
  });

  it("asks a Japanese adjective's form by its whole name", () => {
    const asked = (rung: string) => new Set(mixedPrompts('ja', lessonOf('ja', adjectiveTense(rung), 'い', Object.values(JAPANESE)), new Set(), Math.random, 40).map((p) => p.person));
    expect(asked('negative')).toEqual(new Set(['plain negative', 'plain past', 'plain past negative']));
    expect(asked('polite')).toEqual(new Set(['polite past', 'polite negative', 'polite past negative']));
    expect(asked('linking')).toEqual(new Set(['て form', 'adverb', 'before a noun', 'if']));
  });

  it('says what the forms are for before the first Norwegian kind only', () => {
    expect(tenseUse(lessonOf('nb', tense, 't', norwegian), 'nb')).toMatchObject({ page: 'nb.adjectives' });
    expect(tenseUse(lessonOf('nb', tense, '-', norwegian), 'nb')).toBeUndefined();
    expect(tenseUse(lessonOf('ja', adjectiveTense('negative'), 'い', Object.values(JAPANESE)), 'ja')).toBeUndefined();
  });

  it('gives "a big ..." and takes "the big ..."', () => {
    const definite = phraseTense('definite');
    const notes = [NORWEGIAN.dyr, NORWEGIAN.sulten, ...Object.values(NORWEGIAN_NOUNS)];
    const t = teachingIn('nb', notes.map(verbOf), [`nb|${tense}|t`]);
    const lesson = groupLesson(t, definite, verbGroup('nb', definite, 'definite')!)!;
    expect(lesson.cases).toEqual(['indefinite', 'definite']);
    expect(tenseUse(lesson, 'nb')).toBeUndefined();
    const said = Object.fromEntries(lesson.verbs.map((v) => [v.entry, v.cells[definite]]));
    // Sulten's own forms are still to come.
    expect(said).toEqual({
      'en dyr stol': ['den dyre stolen'], 'dyre stoler': ['de dyre stolene'], 'et dyrt bord': ['det dyre bordet'], 'dyre bord': ['de dyre bordene'],
      'ei dyr flaske': ['den dyre flaska', 'den dyre flasken'], 'dyre flasker': ['de dyre flaskene'],
    });
  });
});
