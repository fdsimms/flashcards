import { describe, expect, it } from 'vitest';
import { ownVerb } from '../../src/tools/verbOnItsOwn';
import { teachingIn } from '../../src/tools/verbTeaching';
import { adjectiveTense } from '../../src/tools/lessonKeys';
import { JAPANESE, NORWEGIAN } from '../support/adjectives';
import { SPANISH, verbNote, verbOf } from '../support/verbs';

const verbs = Object.values(SPANISH).map(verbOf);
const groups = ['es|present|ar', 'es|present|er', 'es|present|ir', 'es|present|ie'];
const own = (entry: keyof typeof SPANISH, done = groups) => ownVerb(teachingIn('es', verbs, done), verbOf(SPANISH[entry]), 'present');

describe('a verb learned on its own', () => {
  it('says which of its forms are the usual ones, and marks the rest', () => {
    const tener = own('tener')!;
    expect(tener.lines).toEqual(["tener isn't in any group, so it's learned on its own.", 'Only nosotros and vosotros take the usual -er forms.']);
    expect([...tener.unusual]).toEqual(['yo', 'tú', 'él', 'ellos']);
    expect(tener.ending).toBe('-er');
    expect(own('ser')).toMatchObject({ lines: [expect.any(String), 'None of its forms are the usual -er forms.'], unusual: new Set() });
  });

  it('is compared only with the groups practiced', () => {
    expect(own('tener', [])!.lines).toHaveLength(1);
  });

  it('has a row for each form it has, and no other', () => {
    const rain = verbOf(verbNote('es', 'tronar', { present: 'x x truena* x x x' }));
    const some = { ...rain, forms: rain.forms.filter((f) => f.label === 'él') };
    expect(ownVerb(teachingIn('es', [...verbs, some], groups), some, 'present')?.shape.rows.map((r) => r.labels[0])).toEqual(['él']);
  });

  it('is shown once, and never for a verb of a group', () => {
    expect(own('tener', [...groups, 'es|present|=tener'])).toBeUndefined();
    expect(own('cantar')).toBeUndefined();
    expect(ownVerb(teachingIn('es', verbs, groups), verbOf(SPANISH.tener), 'preterite')).toBeUndefined();
  });
});

describe('an adjective of no kind', () => {
  const nb = Object.values(NORWEGIAN).map(verbOf);
  const ja = Object.values(JAPANESE).map(verbOf);

  it('says what there is to know of it, with its forms in the table', () => {
    const tense = adjectiveTense('indefinite');
    const t = teachingIn('nb', nb, [`nb|${tense}|t`]);
    expect(ownVerb(t, verbOf(NORWEGIAN.bra), tense)).toMatchObject({ lines: ['bra never changes.'], unusual: new Set(), verb: { cells: { 'en bil': ['bra'], 'et hus': ['bra'], 'to biler': ['bra'] } } });
    expect(ownVerb(t, verbOf(NORWEGIAN.liten), tense)?.lines).toEqual(["liten isn't in any group, so it's learned on its own."]);
    // Adjectives with no -t make its "bra", but there is still nothing to mark.
    expect(ownVerb(teachingIn('nb', nb, [`nb|${tense}|-`]), verbOf(NORWEGIAN.bra), tense)?.unusual).toEqual(new Set());
    const polite = adjectiveTense('polite');
    const lines = (id: keyof typeof JAPANESE) => ownVerb(teachingIn('ja', ja, []), verbOf(JAPANESE[id]), polite)?.lines;
    const linking = adjectiveTense('linking');
    expect(ownVerb(teachingIn('ja', ja, [`ja|${linking}|い`]), verbOf(JAPANESE.いい), linking)?.unusual).toEqual(new Set(['て form', 'adverb', 'if']));
    expect([lines('いい'), lines('かっこいい'), lines('かわいい')]).toEqual([['いい changes to よ before its endings.'], ['かっこいい changes to かっこよ before its endings.'], undefined]);
  });
});
