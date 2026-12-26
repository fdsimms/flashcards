import { describe, expect, it } from 'vitest';
import { groupMiss } from '../../src/tools/groupMiss';
import { pl, sg } from '../../src/tools/lessonKeys';
import { nounNote, POLISH } from '../support/nouns';
import { SPANISH, verbNote, verbOf } from '../support/verbs';

const miss = (entry: keyof typeof SPANISH, label: string, answer: string, typed: string) => groupMiss('es', verbOf(SPANISH[entry]), `present · ${label}`, answer, typed);

describe("another group's ending", () => {
  it('is named, with the two endings side by side', () => {
    expect(miss('barrer', 'nosotros', 'barremos', 'barrimos')).toBe('You used the -ir ending. barrer is an -er verb: -emos, not -imos.');
    expect(miss('subir', 'nosotros', 'subimos', 'nosotros subemos')).toBe('You used the -er ending. subir is an -ir verb: -imos, not -emos.');
  });

  it('gives the whole forms where the stem changed', () => {
    expect(miss('cerrar', 'yo', 'cierro', 'cerro')).toBe('cerrar is an e to ie verb: cierro, not cerro.');
    const gotować = verbOf(verbNote('pl', 'gotować', { present: 'gotuję gotujesz gotuje gotujemy gotujecie gotują' }));
    const line = groupMiss('pl', gotować, 'present · my', 'gotujemy', 'gotowamy');
    expect(line).toContain('gotować is an -ować or -ywać verb');
  });

  it('says nothing of any other mistake', () => {
    expect(miss('barrer', 'nosotros', 'barremos', 'barren')).toBeUndefined();
    expect(miss('barrer', 'nosotros', 'barremos', 'xyz')).toBeUndefined();
    expect(miss('tener', 'yo', 'tengo', 'teno')).toBeUndefined();
  });
});

describe("a noun's ending", () => {
  const noun = (id: keyof typeof POLISH, key: string, answer: string, typed: string) => groupMiss('pl', verbOf(POLISH[id]), key, answer, typed);

  it("is told by the kind of noun it's for, or by itself", () => {
    expect(noun('bilet', sg('genitive'), 'biletu', 'bileta')).toBe('You used the ending for people and animals. bilet is a thing: -u, not -a.');
    expect(noun('kot', sg('genitive'), 'kota', 'kotu')).toBe('You used the ending for things. kot takes -a, not -u.');
    expect(noun('lampa', pl('genitive'), 'lamp', 'lampów')).toBe('You used the -ów ending. lampa takes lamp, not lampów.');
  });

  it("is told by its case where that's been taught, and in a plural lesson by its number too", () => {
    expect(noun('bilet', sg('genitive'), 'biletu', 'bilety')).toBe('bilety is the accusative plural.');
    expect(noun('kot', pl('genitive'), 'kotów', 'kota')).toBe('kota is the accusative singular and the genitive singular.');
    // Kocie is the locative, whose lessons come after the genitive's.
    expect(noun('kot', sg('genitive'), 'kota', 'kocie')).toBeUndefined();
  });

  it('says when it was left out, or when there is none', () => {
    expect(noun('lampa', sg('accusative'), 'lampę', 'lampa')).toBe('You left it as it is. lampa is an -a noun: -ę, not -a.');
    expect(noun('kot', sg('accusative'), 'kota', 'kot')).toBe('You left it as it is. kot is a noun for a person or an animal: kota, not kot.');
    expect(noun('bilet', sg('accusative'), 'bilet', 'bileta')).toBe('bilet stays the same.');
  });

  it("gives the whole forms where the word itself changed, and says nothing of a noun of no group's", () => {
    const sen = verbOf(nounNote('pl', 'm', 'sen sen snu śnie snem snowi', 'sny sny snów snach snami snom'));
    expect(groupMiss('pl', sen, sg('genitive'), 'snu', 'senu')).toBe('sen is a noun whose vowel changes: snu, not senu.');
    const rok = verbOf(nounNote('pl', 'm', 'rok rok roku roku rokiem rokowi', 'lata lata lat latach latami latom'));
    expect(groupMiss('pl', rok, pl('genitive'), 'lat', 'roków')).toBeUndefined();
  });
});
