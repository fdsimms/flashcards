import { describe, expect, it } from 'vitest';
import type { Note } from '../../../src/core/types';
import { relationsAt, SCENE_LANGUAGES, sayName, sayWhere, wordInEnglish } from '../../../src/tools/pictureCard/sentences';

const note = (fields: Record<string, string>): Note => ({ id: 'n', deck: 'Deck', model: 'Omnilanguage', fields, tags: [] });
const th = SCENE_LANGUAGES.th!, el = SCENE_LANGUAGES.el!;
const greek = (Entry: string, Gender: string, place = false) => el.word(note({ Entry, Gender }), place);

describe('Thai', () => {
  const cat = th.word(note({ Entry: 'แมว', Transliteration: 'maaeo' }), false)!, bed = th.word(note({ Entry: 'เตียง', Transliteration: 'dtiang' }), true)!;

  it('says where something is with อยู่', () => {
    expect(sayWhere(th, 'cat', cat, 'under', 'bed', bed)).toEqual({
      everyday: { text: 'แมวอยู่ใต้เตียง', roman: 'maaeo yùu dtâi dtiang' },
      also: [{ text: 'อยู่ใต้เตียง' }, { text: 'มันอยู่ใต้เตียง' }],
      english: 'The cat is under the bed.',
    });
  });

  it('has no romanization when a word has none', () => {
    expect(th.where({ text: 'แมว' }, 'on', bed)).toEqual({ text: 'แมวอยู่บนเตียง' });
  });

  it('names a thing by its word', () => {
    expect(sayName(th, 'cat', cat)).toMatchObject({ everyday: { text: 'แมว', roman: 'maaeo' }, english: 'a cat' });
    expect(wordInEnglish(th, 'shoes')).toBe('shoes');
  });

  it("doesn't say บนบ้าน, which is upstairs, or บนรถ, which is riding in it", () => {
    expect([relationsAt(th, 'house'), relationsAt(th, 'car'), relationsAt(th, 'bed')]).toEqual([[], [], ['on', 'under']]);
  });
});

describe('Greek', () => {
  it('puts the article the Gender field gives before a noun', () => {
    expect([greek('γάτα', 'f'), greek('σκύλος', 'm'), greek('άλογο', 'n')]).toEqual([{ text: 'η γάτα' }, { text: 'ο σκύλος' }, { text: 'το άλογο' }]);
    expect(greek('η γάτα', 'f')).toEqual({ text: 'η γάτα' });
    expect(greek('γάτα', '')).toBeUndefined();
  });

  it('gives a place the form after on and under', () => {
    expect(greek('κρεβάτι', 'n', true)?.after).toBe('το κρεβάτι');
    expect(greek('καρέκλα', 'f', true)?.after).toBe('την καρέκλα');
    expect(greek('βάρκα', 'f', true)?.after).toBe('τη βάρκα');
    expect(greek('κήπος', 'm', true)?.after).toBe('τον κήπο');
    expect(greek('πίνακας', 'm', true)?.after).toBe('τον πίνακα');
    // No rule for its ending, so it isn't used as a place.
    expect(greek('οδός', 'f', true)).toBeUndefined();
  });

  it('says where something is', () => {
    const cat = greek('γάτα', 'f')!, bed = greek('κρεβάτι', 'n', true)!, chair = greek('καρέκλα', 'f', true)!;
    expect(el.where(cat, 'under', bed).text).toBe('Η γάτα είναι κάτω από το κρεβάτι.');
    expect(el.where(cat, 'on', chair).text).toBe('Η γάτα είναι πάνω στην καρέκλα.');
    expect(sayWhere(el, 'cat', cat, 'on', 'bed', bed).also).toEqual([{ text: 'Είναι πάνω στο κρεβάτι.' }]);
  });

  it('takes the word with any article, or none', () => {
    expect(sayName(el, 'dog', greek('σκύλος', 'm')!)).toMatchObject({ english: 'the dog', also: ['σκύλος', 'ένας σκύλος', 'είναι ο σκύλος', 'είναι ένας σκύλος'].map((text) => ({ text })) });
  });
});
